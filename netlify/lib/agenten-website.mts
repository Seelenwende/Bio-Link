import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

/* Liest die Website eines Betriebs aus: Texte der wichtigsten Seiten, Logo, Markenfarben, strukturierte Daten.
   Ohne zusätzliche Bibliotheken, bewusst vorsichtig: nur öffentliche Adressen (kein Zugriff auf interne Netze),
   Zeit- und Größenlimits, höchstens wenige Unterseiten. */

const USER_AGENT = "Mozilla/5.0 (compatible; KI-Assistent-Demo/1.0; +https://www.netlify.com)";
const MAX_HTML_BYTES = 1_500_000;
const MAX_CSS_BYTES = 400_000;
const MAX_LOGO_BYTES = 1_000_000;
const MAX_UNTERSEITEN = 8;
const MAX_TEXT_GESAMT = 70_000;
const MAX_TEXT_SEITE = 16_000;

const WICHTIGE_SEITEN = /(leistung|service|angebot|produkt|preis|kosten|tarif|kontakt|anfahrt|oeffnung|öffnung|zeiten|ueber|über|about|team|wir|unternehmen|faq|fragen|termin|buchen|referenz|impressum)/i;

export class WebsiteError extends Error {}

export interface WebsiteDaten {
  url: string;
  titel: string;
  beschreibung: string;
  seitenname: string;
  logo: string;
  icon: string;
  themeColor: string;
  farbKandidaten: { farbe: string; anzahl: number }[];
  jsonLd: string;
  seiten: { url: string; titel: string; text: string }[];
  /** Darf die Seite in einem iframe gezeigt werden? (für die Vorschau auf der Demo-Seite) */
  einbettbar: boolean;
  logoBild: { mediaType: "image/png" | "image/jpeg" | "image/webp" | "image/gif"; data: string } | null;
}

/* ---------- Adressen prüfen ---------- */

export function normalisiereUrl(raw: string): string {
  let s = raw.trim();
  if (!s) throw new WebsiteError("Bitte eine Website-Adresse eingeben.");
  if (!/^https?:\/\//i.test(s)) s = "https://" + s;
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    throw new WebsiteError("Das sieht nicht nach einer Website-Adresse aus.");
  }
  if (!u.hostname.includes(".")) throw new WebsiteError("Das sieht nicht nach einer Website-Adresse aus.");
  u.hash = "";
  return u.toString();
}

function privateAdresse(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224;
  }
  const v6 = ip.toLowerCase();
  if (v6.startsWith("::ffff:")) return privateAdresse(v6.slice(7));
  return v6 === "::" || v6 === "::1" || v6.startsWith("fc") || v6.startsWith("fd") || v6.startsWith("fe80");
}

async function pruefeZiel(u: URL): Promise<void> {
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new WebsiteError("Nur http- und https-Adressen.");
  if (u.username || u.password) throw new WebsiteError("Adressen mit Zugangsdaten werden nicht geladen.");
  if (u.port && u.port !== "80" && u.port !== "443") throw new WebsiteError("Diese Adresse wird nicht geladen.");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) throw new WebsiteError("Diese Adresse wird nicht geladen.");
  const adressen = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (adressen.length === 0) throw new WebsiteError(`Die Website ${host} wurde nicht gefunden.`);
  if (adressen.some((a) => privateAdresse(a.address))) throw new WebsiteError("Diese Adresse wird nicht geladen.");
}

/** Lädt eine Adresse, folgt Weiterleitungen selbst (jede wird geprüft) und begrenzt die Größe. */
async function lade(raw: string, maxBytes: number, timeoutMs = 10_000): Promise<{ url: string; type: string; body: Uint8Array; headers: Headers }> {
  let url = new URL(raw);
  for (let i = 0; i < 5; i++) {
    await pruefeZiel(url);
    const res = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
      headers: { "user-agent": USER_AGENT, accept: "text/html,application/xhtml+xml,text/css,image/*;q=0.8,*/*;q=0.5", "accept-language": "de-DE,de;q=0.9" },
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      url = new URL(res.headers.get("location")!, url);
      await res.body?.cancel();
      continue;
    }
    if (!res.ok) {
      await res.body?.cancel();
      throw new WebsiteError(`Die Seite antwortet mit Fehler ${res.status}.`);
    }
    const reader = res.body?.getReader();
    const teile: Uint8Array[] = [];
    let groesse = 0;
    if (reader) {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        groesse += value.length;
        teile.push(value);
        if (groesse >= maxBytes) {
          await reader.cancel();
          break;
        }
      }
    }
    const body = new Uint8Array(groesse);
    let pos = 0;
    for (const t of teile) {
      body.set(t.subarray(0, Math.min(t.length, groesse - pos)), pos);
      pos += t.length;
    }
    return { url: url.toString(), type: (res.headers.get("content-type") ?? "").toLowerCase(), body, headers: res.headers };
  }
  throw new WebsiteError("Zu viele Weiterleitungen.");
}

function alsText(body: Uint8Array, type: string): string {
  const charset = type.match(/charset=([\w-]+)/)?.[1]?.toLowerCase();
  try {
    return new TextDecoder(charset === "iso-8859-1" || charset === "windows-1252" ? "windows-1252" : "utf-8").decode(body);
  } catch {
    return new TextDecoder().decode(body);
  }
}

/* ---------- HTML auswerten ---------- */

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", auml: "ä", ouml: "ö", uuml: "ü", Auml: "Ä", Ouml: "Ö", Uuml: "Ü",
  szlig: "ß", euro: "€", ndash: "–", mdash: "—", bdquo: "„", ldquo: "“", rdquo: "”", lsquo: "‘", rsquo: "’", hellip: "…", copy: "©", reg: "®", middot: "·", bull: "•",
};

function dekodiere(s: string): string {
  return s.replace(/&nbsp(?![;a-z])/gi, " ").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e] ?? m;
  });
}

function attr(tag: string, name: string): string {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return m ? dekodiere(m[2] ?? m[3] ?? m[4] ?? "").trim() : "";
}

function tags(html: string, name: string): string[] {
  return html.match(new RegExp(`<${name}\\b[^>]*>`, "gi")) ?? [];
}

function meta(html: string, key: string): string {
  for (const t of tags(html, "meta")) {
    if ((attr(t, "name") || attr(t, "property")).toLowerCase() === key) return attr(t, "content");
  }
  return "";
}

function absolut(href: string, basis: string): string {
  if (!href || href.startsWith("data:") || href.startsWith("javascript:")) return "";
  try {
    const u = new URL(href, basis);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : "";
  } catch {
    return "";
  }
}

function seitenText(html: string): string {
  let s = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|template|iframe|canvas|select)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(br|hr)\b[^>]*>/gi, "\n")
    .replace(/<li\b[^>]*>/gi, "\n- ")
    .replace(/<\/(p|div|section|article|header|footer|li|ul|ol|h[1-6]|tr|table|dd|dt|address|blockquote|form|label|button|a)>/gi, "\n")
    .replace(/<(td|th)\b[^>]*>/gi, " | ")
    .replace(/<[^>]+>/g, " ");
  s = dekodiere(s);
  return s
    .split("\n")
    .map((l) => l.replace(/[ \t ]+/g, " ").trim())
    .filter((l) => l && l !== "-" && l !== "|")
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");
}

function titelVon(html: string): string {
  return dekodiere(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").replace(/\s+/g, " ").trim();
}

function findeLogo(html: string, basis: string): { logo: string; icon: string } {
  let logo = "";
  for (const t of tags(html, "img")) {
    const merkmale = [attr(t, "class"), attr(t, "id"), attr(t, "alt"), attr(t, "src")].join(" ").toLowerCase();
    if (!merkmale.includes("logo")) continue;
    const src = attr(t, "src") || attr(t, "data-src") || attr(t, "srcset").split(/[\s,]+/)[0];
    const u = absolut(src, basis);
    if (u) {
      logo = u;
      break;
    }
  }
  let icon = "";
  let iconGroesse = -1;
  for (const t of tags(html, "link")) {
    const rel = attr(t, "rel").toLowerCase();
    if (!/(^|\s)(icon|apple-touch-icon|shortcut icon)(\s|$)/.test(rel) && rel !== "shortcut icon") continue;
    const u = absolut(attr(t, "href"), basis);
    if (!u) continue;
    const groesse = rel.includes("apple") ? 180 : parseInt(attr(t, "sizes"), 10) || 32;
    if (groesse > iconGroesse) {
      icon = u;
      iconGroesse = groesse;
    }
  }
  if (!icon) icon = absolut("/favicon.ico", basis);
  if (!logo) logo = absolut(meta(html, "og:image"), basis) || icon;
  return { logo, icon };
}

/* ---------- Farben ---------- */

function zuHex(r: number, g: number, b: number): string {
  return "#" + [r, g, b].map((n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0")).join("");
}

function hexZuRgb(hex: string): [number, number, number] {
  const h = hex.length === 4 ? hex.slice(1).split("").map((c) => c + c).join("") : hex.slice(1, 7);
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/** Bunt genug für eine Markenfarbe? (kein Weiß, Schwarz oder Grau) */
function istBunt([r, g, b]: [number, number, number]): boolean {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const l = (max + min) / 2;
  const s = max === min ? 0 : l > 0.5 ? (max - min) / (2 - max - min) : (max - min) / (max + min);
  return s > 0.28 && l > 0.12 && l < 0.88;
}

function zaehleFarben(css: string, zaehler: Map<string, number>, gewicht = 1): void {
  for (const m of css.matchAll(/#([0-9a-f]{6}|[0-9a-f]{3})(?![0-9a-z])/gi)) {
    const hex = zuHex(...hexZuRgb("#" + m[1].toLowerCase()));
    if (istBunt(hexZuRgb(hex))) zaehler.set(hex, (zaehler.get(hex) ?? 0) + gewicht);
  }
  for (const m of css.matchAll(/rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})/gi)) {
    const rgb: [number, number, number] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (istBunt(rgb)) zaehler.set(zuHex(...rgb), (zaehler.get(zuHex(...rgb)) ?? 0) + gewicht);
  }
  // Benannte Markenvariablen zählen mehr: --primary, --brand, --accent, --main …
  for (const m of css.matchAll(/--[\w-]*(primary|brand|accent|main|theme|haupt)[\w-]*\s*:\s*(#[0-9a-f]{3,6}\b)/gi)) {
    const hex = zuHex(...hexZuRgb(m[2].toLowerCase()));
    if (istBunt(hexZuRgb(hex))) zaehler.set(hex, (zaehler.get(hex) ?? 0) + 25);
  }
}

/** Ähnliche Farben zusammenfassen, damit #1e40af und #1d40ae nicht als zwei Kandidaten zählen. */
function buendele(zaehler: Map<string, number>): { farbe: string; anzahl: number }[] {
  const sortiert = [...zaehler.entries()].sort((a, b) => b[1] - a[1]);
  const ergebnis: { farbe: string; anzahl: number; rgb: [number, number, number] }[] = [];
  for (const [farbe, anzahl] of sortiert) {
    const rgb = hexZuRgb(farbe);
    const nah = ergebnis.find((e) => Math.hypot(e.rgb[0] - rgb[0], e.rgb[1] - rgb[1], e.rgb[2] - rgb[2]) < 28);
    if (nah) nah.anzahl += anzahl;
    else ergebnis.push({ farbe, anzahl, rgb });
  }
  return ergebnis.sort((a, b) => b.anzahl - a.anzahl).slice(0, 8).map(({ farbe, anzahl }) => ({ farbe, anzahl }));
}

/* ---------- Gesamtablauf ---------- */

function einbettbar(url: string, headers: Headers): boolean {
  if (!url.startsWith("https:")) return false; // http-Seiten blockiert der Browser in einer https-Seite
  if (headers.get("x-frame-options")) return false;
  const csp = headers.get("content-security-policy") ?? "";
  return !/frame-ancestors/i.test(csp);
}

async function ladeLogoBild(url: string): Promise<WebsiteDaten["logoBild"]> {
  if (!url) return null;
  try {
    const { type, body } = await lade(url, MAX_LOGO_BYTES, 6000);
    const mediaType = (["image/png", "image/jpeg", "image/webp", "image/gif"] as const).find((t) => type.startsWith(t));
    if (!mediaType || body.length < 200 || body.length >= MAX_LOGO_BYTES) return null;
    return { mediaType, data: Buffer.from(body).toString("base64") };
  } catch {
    return null;
  }
}

export async function leseWebsite(rawUrl: string): Promise<WebsiteDaten> {
  const start = normalisiereUrl(rawUrl);
  let erste;
  try {
    erste = await lade(start, MAX_HTML_BYTES);
  } catch (err) {
    if (err instanceof WebsiteError) throw err;
    throw new WebsiteError("Die Website konnte nicht geladen werden (keine Antwort oder blockiert).");
  }
  if (!erste.type.includes("html")) throw new WebsiteError("Unter dieser Adresse liegt keine Website.");
  const html = alsText(erste.body, erste.type);
  const basis = erste.url;
  const host = new URL(basis).hostname.replace(/^www\./, "");

  const { logo, icon } = findeLogo(html, basis);
  const themeColor = meta(html, "theme-color");

  // Farben: Theme-Farbe, Inline-Stile und die ersten Stylesheets.
  const farben = new Map<string, number>();
  if (themeColor) zaehleFarben(themeColor, farben, 40);
  for (const m of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) zaehleFarben(m[1], farben);
  for (const t of tags(html, "[a-z]+")) {
    const style = attr(t, "style");
    if (style) zaehleFarben(style, farben, 2);
  }
  const stylesheets = tags(html, "link")
    .filter((t) => attr(t, "rel").toLowerCase().includes("stylesheet"))
    .map((t) => absolut(attr(t, "href"), basis))
    .filter((u) => u && !/fonts\.googleapis|font-awesome|fontawesome|bootstrap(\.min)?\.css|cookie|consent/i.test(u))
    .slice(0, 3);
  await Promise.all(stylesheets.map(async (u) => {
    try {
      const css = await lade(u, MAX_CSS_BYTES, 6000);
      zaehleFarben(alsText(css.body, css.type), farben);
    } catch { /* Stylesheet ist optional */ }
  }));

  // Strukturierte Daten (Öffnungszeiten, Telefon, Adresse stehen dort oft sauber drin).
  const jsonLd = [...html.matchAll(/<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)]
    .map((m) => m[1].trim())
    .join("\n")
    .slice(0, 8000);

  // Unterseiten: gleiche Domain, Namen wie Leistungen, Kontakt, Über uns …
  const links = new Map<string, number>();
  for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const href = absolut(attr("<a" + m[1] + ">", "href"), basis);
    if (!href) continue;
    const u = new URL(href);
    u.hash = "";
    u.search = "";
    u.pathname = u.pathname.replace(/\/index\.(html?|php)$/i, "/");
    if (u.hostname.replace(/^www\./, "") !== host) continue;
    if (/\.(pdf|jpe?g|png|gif|webp|svg|zip|docx?|xlsx?|mp4|mp3)$/i.test(u.pathname)) continue;
    const ziel = u.toString();
    if (ziel === basis || ziel === start || ziel.replace(/^https?:\/\/(www\.)?/, "") === basis.replace(/^https?:\/\/(www\.)?/, "") || links.has(ziel)) continue;
    const linkText = seitenText(m[2]).toLowerCase();
    if (/(datenschutz|privacy|cookie|agb|login|warenkorb|cart|account)/i.test(ziel + " " + linkText)) continue;
    // Wichtige Seiten zuerst, dann das Impressum, dann übrige Menüpunkte in ihrer Reihenfolge.
    const prio = WICHTIGE_SEITEN.test(u.pathname) || WICHTIGE_SEITEN.test(linkText) ? (/impressum/i.test(ziel + linkText) ? 1 : 2) : 0;
    links.set(ziel, prio);
  }
  const unterseiten = [...links.entries()]
    .map(([u, prio], i) => ({ u, prio, i }))
    .sort((a, b) => b.prio - a.prio || a.i - b.i)
    .slice(0, MAX_UNTERSEITEN)
    .map((e) => e.u);

  const seiten: WebsiteDaten["seiten"] = [{ url: basis, titel: titelVon(html), text: seitenText(html).slice(0, MAX_TEXT_SEITE) }];
  const geladen = await Promise.all(unterseiten.map(async (u) => {
    try {
      const r = await lade(u, MAX_HTML_BYTES, 8000);
      if (!r.type.includes("html")) return null;
      const h = alsText(r.body, r.type);
      return { url: r.url, titel: titelVon(h), text: seitenText(h).slice(0, MAX_TEXT_SEITE) };
    } catch {
      return null;
    }
  }));
  for (const s of geladen) if (s) seiten.push(s);

  // Zeilen, die auf jeder Seite stehen (Menü, Fuß), nur einmal behalten.
  const gesehen = new Set<string>();
  let gesamt = 0;
  for (const s of seiten) {
    s.text = s.text
      .split("\n")
      .filter((l) => {
        if (l.length > 3 && gesehen.has(l)) return false;
        gesehen.add(l);
        return true;
      })
      .join("\n");
    const rest = Math.max(0, MAX_TEXT_GESAMT - gesamt);
    s.text = s.text.slice(0, rest);
    gesamt += s.text.length;
  }

  if (seiten.reduce((n, s) => n + s.text.length, 0) < 200) {
    throw new WebsiteError("Auf der Website steht kaum lesbarer Text (vermutlich lädt sie ihre Inhalte erst per JavaScript). Das Wissen bitte von Hand eintragen.");
  }

  return {
    url: basis,
    titel: titelVon(html),
    beschreibung: meta(html, "description") || meta(html, "og:description"),
    seitenname: meta(html, "og:site_name"),
    logo,
    icon,
    themeColor,
    farbKandidaten: buendele(farben),
    einbettbar: einbettbar(basis, erste.headers),
    jsonLd,
    seiten,
    logoBild: await ladeLogoBild(logo),
  };
}
