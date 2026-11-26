import { getStore } from "@netlify/blobs";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { branche } from "./agenten-branchen.mts";

/* KI-Agenten-Studio: Website-Assistenten für lokale Betriebe.

   Ablauf: Website-Adresse eingeben → Seite wird ausgelesen (Logo, Farbe, Inhalte) → Claude baut daraus
   Wissen, Begrüßung und Farbe → fertige Demo unter /agenten/demo.html?id=… → Link an den Betrieb.
   Probiert der Betrieb die Demo aus oder stellt jemand eine Anfrage, geht ein Ereignis an AGENTEN_WEBHOOK_URL
   (z. B. Make: Mail, WhatsApp, Google Kalender).

   Gespeichert in Netlify Blobs (Store "agenten"):
     agent/<id>         Einstellungen und Wissen des Assistenten
     statistik/<id>     Zähler (Aufrufe, Gespräche, Nachrichten, Anfragen, Tageskontingent)
     anfrage/<id>/<ts>  Anfragen, die der Assistent aufgenommen hat
     job/<jobId>        Antwort, bis das Chatfenster sie abholt (wird danach gelöscht) */

export const AGENTEN_STORE = "agenten";
export const AGENT_ID = /^[A-Za-z0-9_-]{10,16}$/;
export const JOB_ID = /^[0-9a-f-]{36}$/;
const DEFAULT_TAGESLIMIT = 300;
const TIME_ZONE = "Europe/Zurich";

export type Modus = "demo" | "live";
export type Anrede = "sie" | "du";
export type Quelle = "manuell" | "recherche";
/** Wo der Betrieb im Verkauf steht. */
export const KONTAKT_STATUS = ["offen", "versendet", "geantwortet", "interessiert", "kunde", "kein_interesse"] as const;
export type KontaktStatus = (typeof KONTAKT_STATUS)[number];

export interface Agent {
  id: string;
  status: "baut" | "fertig" | "fehler";
  fehler?: string;
  /** Einmal-Schlüssel, damit nur das Studio selbst einen Bau startet. */
  bauToken?: string;
  createdAt: number;
  updatedAt: number;

  website: string;
  modus: Modus;
  /** Aus der Massen-Anlage: wer den Demo-Link bekommen soll (nur zur Übersicht und für den Export). */
  kontaktName: string;
  kontaktEmail: string;

  betrieb: string;
  branche: string;
  ort: string;
  kurzbeschreibung: string;
  assistentName: string;
  anrede: Anrede;
  begruessung: string;
  vorschlaege: string[];
  farbe: string;
  logo: string;
  icon: string;
  telefon: string;
  email: string;
  adresse: string;
  oeffnungszeiten: string;
  wissen: string;
  /** Was auf der Website fehlt (z. B. Preise) – Gesprächsstoff fürs Verkaufsgespräch. */
  luecken: string[];
  buchungslink: string;
  /** Website lässt sich in der Demo als Vorschau (iframe) zeigen. */
  einbettbar: boolean;
  /** Wohin Anfragen bei einem Live-Assistenten gehen sollen (wird im Webhook mitgeschickt). */
  benachrichtigungEmail: string;
  tageslimit: number;

  /* ---- Akquise ---- */
  quelle: Quelle;
  /** Google-Places-ID, wenn der Betrieb über die Recherche kam. */
  placeId: string;
  /** Postadresse für Brief (aus Google oder dem Impressum). */
  postadresse: string;
  bewertung: number | null;
  bewertungen: number | null;
  /** CH, DE, AT oder leer – steuert Schreibweise (ss statt ß) und Anrede in Mails. */
  land: string;
  /** Inhaber oder Geschäftsführer laut Impressum. */
  inhaber: string;
  /** Herr / Frau / leer – für „Grüezi Herr Muster“. */
  personAnrede: string;
  mailBetreff: string;
  /** Persönlicher Einstieg für die Mail (1–2 Sätze, bezogen auf die Website). */
  mailEinstieg: string;
  /** Screenshot der Website liegt unter bild/<id>. */
  screenshot: boolean;
  kontaktStatus: KontaktStatus;
  versendetAm: number | null;
  notiz: string;

  /** Branchenvorlage (siehe agenten-branchen.mts). */
  branchenId: string;
  /** Beispielgespräch für die Demo-Seite, von Claude passend zum Betrieb geschrieben. */
  beispiel: { rolle: "kunde" | "assistent"; text: string }[];

  /** Kundenportal: Hash des Zugangsschlüssels (der Schlüssel selbst wird nie gespeichert). */
  portalHash?: string;
  portalAktiv: boolean;
}

export interface Statistik {
  aufrufe: number;
  gespraeche: number;
  nachrichten: number;
  anfragen: number;
  letzterAufruf: number | null;
  letzteAktivitaet: number | null;
  tag: string;
  tagNachrichten: number;
  /** Pro Monat ("2026-11"): Gespräche und Nachrichten – fürs Kundenportal. */
  monate?: Record<string, { gespraeche: number; nachrichten: number }>;
}

export interface Anfrage {
  zeit: number;
  modus: Modus;
  name: string;
  telefon: string;
  email: string;
  anliegen: string;
  wunschtermin: string;
  notiz: string;
  gespraech: string;
  /** Vom Betrieb im Kundenportal als erledigt markiert. */
  erledigt?: boolean;
}

/** Textfelder, die das Studio direkt bearbeiten darf, mit Höchstlänge (Website, Farbe, Anrede, Modus … prüft agenten-admin eigens). */
export const BEARBEITBAR: Record<string, number> = {
  kontaktName: 120, kontaktEmail: 200,
  betrieb: 120, branche: 120, ort: 120, kurzbeschreibung: 600, assistentName: 60, begruessung: 600,
  logo: 600, icon: 600, telefon: 60, email: 200, adresse: 300, oeffnungszeiten: 600,
  wissen: 30000, buchungslink: 600, benachrichtigungEmail: 200,
  postadresse: 300, inhaber: 120, personAnrede: 10, mailBetreff: 200, mailEinstieg: 800, notiz: 2000,
};

export function store() {
  return getStore(AGENTEN_STORE);
}

export function neueId(): string {
  return randomBytes(9).toString("base64url"); // 12 Zeichen
}

export function heute(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(new Date());
}

export function heuteLang(): string {
  return new Intl.DateTimeFormat("de-CH", { timeZone: TIME_ZONE, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date());
}

export function leererAgent(id: string, website: string): Agent {
  const now = Date.now();
  return {
    id, status: "baut", bauToken: randomBytes(16).toString("hex"), createdAt: now, updatedAt: now,
    website, modus: "demo", kontaktName: "", kontaktEmail: "",
    betrieb: "", branche: "", ort: "", kurzbeschreibung: "", assistentName: "", anrede: "sie", begruessung: "",
    vorschlaege: [], farbe: "#2563eb", logo: "", icon: "", telefon: "", email: "", adresse: "", oeffnungszeiten: "",
    wissen: "", luecken: [], buchungslink: "", einbettbar: false, benachrichtigungEmail: "", tageslimit: tageslimitStandard(),
    quelle: "manuell", placeId: "", postadresse: "", bewertung: null, bewertungen: null, land: "", inhaber: "", personAnrede: "",
    mailBetreff: "", mailEinstieg: "", screenshot: false, kontaktStatus: "offen", versendetAm: null, notiz: "",
    branchenId: "", beispiel: [], portalAktiv: false,
  };
}

/** Ältere Einträge (vor der Akquise-Erweiterung) mit Standardwerten auffüllen. */
export function vervollstaendige(a: Agent): Agent {
  const leer = leererAgent(a.id, a.website);
  delete leer.bauToken;
  return { ...leer, ...a };
}

export function tageslimitStandard(): number {
  const n = Number(Netlify.env.get("AGENTEN_TAGESLIMIT"));
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : DEFAULT_TAGESLIMIT;
}

export async function ladeAgent(id: string): Promise<Agent | null> {
  if (!AGENT_ID.test(id)) return null;
  const a = (await store().get(`agent/${id}`, { type: "json" })) as Agent | null;
  return a ? vervollstaendige(a) : null;
}

export async function speichereAgent(agent: Agent): Promise<void> {
  agent.updatedAt = Date.now();
  await store().setJSON(`agent/${agent.id}`, agent);
}

export async function alleAgenten(): Promise<Agent[]> {
  const s = store();
  const { blobs } = await s.list({ prefix: "agent/" });
  const agenten = await Promise.all(blobs.map((b) => s.get(b.key, { type: "json" }) as Promise<Agent | null>));
  return agenten.filter((a): a is Agent => Boolean(a)).map(vervollstaendige).sort((a, b) => b.createdAt - a.createdAt);
}

export async function loescheAgent(id: string): Promise<void> {
  const s = store();
  const agent = (await s.get(`agent/${id}`, { type: "json" })) as Agent | null;
  if (agent?.portalHash) await s.delete(`portal/${agent.portalHash}`);
  const { blobs } = await s.list({ prefix: `anfrage/${id}/` });
  await Promise.all([...blobs.map((b) => s.delete(b.key)), s.delete(`agent/${id}`), s.delete(`statistik/${id}`), s.delete(`bild/${id}`)]);
}

/* ---------- Statistik ---------- */

export async function ladeStatistik(id: string): Promise<Statistik> {
  const s = (await store().get(`statistik/${id}`, { type: "json" })) as Statistik | null;
  return s ?? { aufrufe: 0, gespraeche: 0, nachrichten: 0, anfragen: 0, letzterAufruf: null, letzteAktivitaet: null, tag: heute(), tagNachrichten: 0 };
}

export async function zaehle(id: string, aenderung: (s: Statistik) => void): Promise<Statistik> {
  const s = await ladeStatistik(id);
  const tag = heute();
  if (s.tag !== tag) {
    s.tag = tag;
    s.tagNachrichten = 0;
  }
  aenderung(s);
  await store().setJSON(`statistik/${id}`, s);
  return s;
}

export function nachrichtenHeute(s: Statistik): number {
  return s.tag === heute() ? s.tagNachrichten : 0;
}

/* ---------- Anfragen ---------- */

export async function speichereAnfrage(id: string, anfrage: Anfrage): Promise<void> {
  const key = `anfrage/${id}/${String(anfrage.zeit).padStart(14, "0")}-${randomBytes(3).toString("hex")}`;
  await store().setJSON(key, anfrage);
}

export function aufbewahrungTage(): number {
  const n = Number(Netlify.env.get("AGENTEN_AUFBEWAHRUNG_TAGE"));
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 365;
}

/** Neueste Anfragen zuerst, mit ihrem Schlüssel. Anfragen älter als die Aufbewahrungsfrist werden dabei gelöscht. */
export async function ladeAnfragen(id: string, max = 50): Promise<(Anfrage & { schluessel: string })[]> {
  const s = store();
  const { blobs } = await s.list({ prefix: `anfrage/${id}/` });
  const grenze = Date.now() - aufbewahrungTage() * 864e5;
  const keys = blobs.map((b) => b.key).sort().reverse();
  const alt = keys.filter((k) => Number(k.split("/")[2]?.split("-")[0]) < grenze);
  if (alt.length) await Promise.all(alt.map((k) => s.delete(k)));
  const neueste = keys.filter((k) => !alt.includes(k)).slice(0, max);
  const liste = await Promise.all(neueste.map(async (k) => {
    const a = (await s.get(k, { type: "json" })) as Anfrage | null;
    return a ? { ...a, schluessel: k.split("/").slice(2).join("/") } : null;
  }));
  return liste.filter((a): a is Anfrage & { schluessel: string } => Boolean(a));
}

const ANFRAGE_SCHLUESSEL = /^\d{14}-[0-9a-f]{6}$/;

export async function setzeErledigt(id: string, schluessel: string, erledigt: boolean): Promise<boolean> {
  if (!ANFRAGE_SCHLUESSEL.test(schluessel)) return false;
  const s = store();
  const key = `anfrage/${id}/${schluessel}`;
  const a = (await s.get(key, { type: "json" })) as Anfrage | null;
  if (!a) return false;
  await s.setJSON(key, { ...a, erledigt });
  return true;
}

export async function loescheAnfrage(id: string, schluessel: string): Promise<boolean> {
  if (!ANFRAGE_SCHLUESSEL.test(schluessel)) return false;
  await store().delete(`anfrage/${id}/${schluessel}`);
  return true;
}

/* ---------- Kundenportal ---------- */

function portalSha(token: string): string {
  return createHash("sha256").update(token.trim()).digest("hex");
}

/** Erstellt einen neuen Zugang (der alte wird ungültig) und gibt den Schlüssel einmalig zurück. */
export async function neuerPortalZugang(agent: Agent): Promise<string> {
  const s = store();
  if (agent.portalHash) await s.delete(`portal/${agent.portalHash}`);
  const token = randomBytes(24).toString("base64url");
  agent.portalHash = portalSha(token);
  agent.portalAktiv = true;
  await s.setJSON(`portal/${agent.portalHash}`, { id: agent.id });
  await speichereAgent(agent);
  return token;
}

export async function sperrePortal(agent: Agent): Promise<void> {
  if (agent.portalHash) await store().delete(`portal/${agent.portalHash}`);
  delete agent.portalHash;
  agent.portalAktiv = false;
  await speichereAgent(agent);
}

export async function agentFuerPortal(token: unknown): Promise<Agent | null> {
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{32}$/.test(token)) return null;
  const eintrag = (await store().get(`portal/${portalSha(token)}`, { type: "json" })) as { id?: string } | null;
  if (!eintrag?.id) return null;
  const agent = await ladeAgent(eintrag.id);
  return agent?.portalAktiv && agent.portalHash === portalSha(token) ? agent : null;
}

export function portalLink(req: Request, token = ""): string {
  const basis = Netlify.env.get("AGENTEN_BASIS_URL") || new URL(req.url).origin;
  return `${basis.replace(/\/$/, "")}/agenten/portal.html${token ? `#t=${token}` : ""}`;
}

export function monat(): string {
  return heute().slice(0, 7);
}

/* ---------- Öffentliche Sicht (Chatfenster, Demo-Seite) ---------- */

export function oeffentlich(a: Agent) {
  return {
    id: a.id, status: a.status, modus: a.modus, website: a.website,
    betrieb: a.betrieb, branche: a.branche, ort: a.ort, kurzbeschreibung: a.kurzbeschreibung,
    assistentName: a.assistentName, anrede: a.anrede, begruessung: a.begruessung, vorschlaege: a.vorschlaege,
    farbe: a.farbe, logo: a.logo, icon: a.icon, telefon: a.telefon, buchungslink: a.buchungslink, einbettbar: a.einbettbar,
    screenshot: a.screenshot, land: a.land,
    beispiel: a.beispiel, nutzen: branche(a.branchenId).nutzen,
  };
}

/** Wer die Demo gebaut hat (du als Agentur) – erscheint auf der Demo-Seite mit Terminlink. */
export function anbieter() {
  const e = (k: string) => (Netlify.env.get(k) ?? "").trim();
  return {
    name: e("AGENTEN_ANBIETER_NAME"),
    terminLink: sichererLink(e("AGENTEN_ANBIETER_TERMINLINK")),
    email: e("AGENTEN_ANBIETER_EMAIL"),
    telefon: e("AGENTEN_ANBIETER_TELEFON"),
    impressum: sichererLink(e("AGENTEN_ANBIETER_IMPRESSUM")),
    datenschutz: sichererLink(e("AGENTEN_ANBIETER_DATENSCHUTZ")),
  };
}

/* ---------- Benachrichtigung (Make, Zapier, n8n …) ---------- */

export function demoLink(req: Request, id: string): string {
  const basis = Netlify.env.get("AGENTEN_BASIS_URL") || new URL(req.url).origin;
  return `${basis.replace(/\/$/, "")}/agenten/demo.html?id=${id}`;
}

export async function melde(req: Request, ereignis: string, agent: Agent, extra: Record<string, unknown> = {}): Promise<void> {
  const url = Netlify.env.get("AGENTEN_WEBHOOK_URL");
  if (!url) return;
  try {
    await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      signal: AbortSignal.timeout(5000),
      body: JSON.stringify({
        ereignis,
        zeit: new Date().toISOString(),
        agent: {
          id: agent.id, betrieb: agent.betrieb, website: agent.website, modus: agent.modus,
          demoLink: demoLink(req, agent.id), kontaktName: agent.kontaktName, kontaktEmail: agent.kontaktEmail,
          benachrichtigungEmail: agent.benachrichtigungEmail,
        },
        ...extra,
      }),
    });
  } catch (err) {
    console.error("webhook failed", err);
  }
}

/* ---------- Zugang zum Studio ---------- */

export function checkStudioKey(header: string | null): boolean {
  const expected = Netlify.env.get("AGENTEN_ADMIN_KEY");
  if (!expected || expected.length < 16 || !header?.startsWith("Bearer ")) return false;
  const a = createHash("sha256").update(header.slice(7).trim()).digest();
  const b = createHash("sha256").update(expected.trim()).digest();
  return timingSafeEqual(a, b);
}

export function isKiConfigured(): boolean {
  return Boolean(Netlify.env.get("ANTHROPIC_API_KEY"));
}

/* ---------- Antworten mit CORS (das Chatfenster läuft später auf fremden Websites) ---------- */

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type",
  "access-control-max-age": "86400",
};

export function cors(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { "cache-control": "no-store", ...CORS } });
}

export function preflight(): Response {
  return new Response(null, { status: 204, headers: CORS });
}

/** Farbe als #rrggbb oder null. */
export function hexFarbe(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const m = raw.trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return null;
  const h = m[1].length === 3 ? m[1].split("").map((c) => c + c).join("") : m[1];
  return "#" + h.toLowerCase();
}

/** Nur http(s)-Links durchlassen (für Logo, Buchungslink …). */
export function sichererLink(raw: string): string {
  const s = raw.trim();
  if (!s) return "";
  try {
    const u = new URL(s);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : "";
  } catch {
    return "";
  }
}

/* ---------- Domains und Sperrliste ----------
   Wer „kein Interesse“ sagt oder sich abmeldet, kommt auf die Sperrliste und taucht in keiner Recherche mehr auf. */

export function domainVon(url: string): string {
  try {
    return new URL(/^https?:\/\//i.test(url) ? url : "https://" + url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

export interface Sperre {
  domain: string;
  grund: string;
  zeit: number;
}

export async function sperre(domain: string, grund: string): Promise<void> {
  const d = domainVon(domain);
  if (!d) return;
  await store().setJSON(`sperre/${d}`, { domain: d, grund: grund.slice(0, 200), zeit: Date.now() } satisfies Sperre);
}

export async function entsperre(domain: string): Promise<void> {
  const d = domainVon(domain);
  if (d) await store().delete(`sperre/${d}`);
}

export async function ladeSperrliste(): Promise<Sperre[]> {
  const s = store();
  const { blobs } = await s.list({ prefix: "sperre/" });
  const liste = await Promise.all(blobs.map((b) => s.get(b.key, { type: "json" }) as Promise<Sperre | null>));
  return liste.filter((x): x is Sperre => Boolean(x)).sort((a, b) => b.zeit - a.zeit);
}

/* ---------- Screenshot ---------- */

export async function speichereBild(id: string, bild: ArrayBuffer): Promise<void> {
  await store().set(`bild/${id}`, bild);
}

export async function ladeBild(id: string): Promise<ArrayBuffer | null> {
  if (!AGENT_ID.test(id)) return null;
  return (await store().get(`bild/${id}`, { type: "arrayBuffer" })) as ArrayBuffer | null;
}
