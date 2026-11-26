import type { Agent, Anfrage } from "./agenten.mts";

/* Benachrichtigungen per Mail über Resend (resend.com), ohne Make.

   RESEND_API_KEY        API-Schlüssel von Resend
   AGENTEN_MAIL_VON      Absender, z. B. "Uhrwerk AI <anfragen@uhrwerk-ai.ch>" (Domain muss bei Resend bestätigt sein)
   AGENTEN_MEINE_EMAIL   deine Adresse: Demo geöffnet, Testanfragen aus Demos, Änderungswünsche aus dem Kundenportal

   Bei Live-Assistenten geht jede Anfrage an „Anfragen schicken an“ (benachrichtigungEmail) des Betriebs.
   Antwort-an ist die Mail-Adresse des Kunden, falls er eine angegeben hat: Der Betrieb kann direkt antworten. */

export function isMailConfigured(): boolean {
  return Boolean(Netlify.env.get("RESEND_API_KEY") && Netlify.env.get("AGENTEN_MAIL_VON"));
}

export function meineEmail(): string {
  return (Netlify.env.get("AGENTEN_MEINE_EMAIL") ?? "").trim();
}

const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

export function istEmail(s: string): boolean {
  return EMAIL.test(s.trim());
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

interface Mail {
  an: string;
  betreff: string;
  zeilen: { titel?: string; text: string }[];
  antwortAn?: string;
  knopf?: { text: string; url: string };
  farbe?: string;
  fuss?: string;
}

function html(m: Mail): string {
  const farbe = /^#[0-9a-f]{6}$/i.test(m.farbe ?? "") ? m.farbe! : "#4f46e5";
  const bloecke = m.zeilen
    .map((z) =>
      `<tr><td style="padding:0 0 14px">${z.titel ? `<div style="font-size:12px;color:#6b7280;text-transform:uppercase;letter-spacing:.04em;margin-bottom:2px">${esc(z.titel)}</div>` : ""}<div style="font-size:15px;line-height:1.5;color:#111827;white-space:pre-wrap">${esc(z.text)}</div></td></tr>`)
    .join("");
  const knopf = m.knopf
    ? `<tr><td style="padding:6px 0 4px"><a href="${esc(m.knopf.url)}" style="display:inline-block;background:${farbe};color:#fff;text-decoration:none;font-weight:600;padding:11px 18px;border-radius:10px">${esc(m.knopf.text)}</a></td></tr>`
    : "";
  return `<!doctype html><html><body style="margin:0;background:#f4f5f7;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f5f7;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:14px;border-top:5px solid ${farbe};padding:24px">
<tr><td style="padding:0 0 18px;font-size:19px;font-weight:700;color:#111827">${esc(m.betreff)}</td></tr>
${bloecke}${knopf}
${m.fuss ? `<tr><td style="padding:18px 0 0;font-size:12px;color:#6b7280;border-top:1px solid #e5e7eb">${esc(m.fuss)}</td></tr>` : ""}
</table></td></tr></table></body></html>`;
}

function text(m: Mail): string {
  return [m.betreff, "", ...m.zeilen.map((z) => (z.titel ? `${z.titel}:\n${z.text}` : z.text) + "\n"), m.knopf ? `${m.knopf.text}: ${m.knopf.url}` : "", m.fuss ? `\n–\n${m.fuss}` : ""].join("\n");
}

/** Schickt eine Mail; Fehler werden geloggt, nicht geworfen (eine Benachrichtigung darf den Chat nie blockieren). */
export async function sende(m: Mail): Promise<boolean> {
  const key = Netlify.env.get("RESEND_API_KEY");
  const von = Netlify.env.get("AGENTEN_MAIL_VON");
  if (!key || !von || !istEmail(m.an)) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(10000),
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        from: von,
        to: [m.an.trim()],
        subject: m.betreff,
        html: html(m),
        text: text(m),
        ...(m.antwortAn && istEmail(m.antwortAn) ? { reply_to: m.antwortAn.trim() } : {}),
      }),
    });
    if (!res.ok) console.error("resend", res.status, await res.text().catch(() => ""));
    return res.ok;
  } catch (err) {
    console.error("resend failed", err);
    return false;
  }
}

function datum(ms: number): string {
  return new Intl.DateTimeFormat("de-CH", { timeZone: "Europe/Zurich", dateStyle: "medium", timeStyle: "short" }).format(new Date(ms));
}

function anfrageZeilen(q: Anfrage): Mail["zeilen"] {
  const kontakt = [q.telefon && `Telefon: ${q.telefon}`, q.email && `E-Mail: ${q.email}`].filter(Boolean).join("\n");
  return [
    { titel: "Name", text: q.name },
    { titel: "Kontakt", text: kontakt || "–" },
    { titel: "Anliegen", text: q.anliegen },
    ...(q.wunschtermin ? [{ titel: "Wunschtermin / Rückruf", text: q.wunschtermin }] : []),
    ...(q.notiz ? [{ titel: "Notiz", text: q.notiz }] : []),
    { titel: "Eingegangen", text: datum(q.zeit) },
    ...(q.gespraech ? [{ titel: "Gesprächsverlauf", text: q.gespraech }] : []),
  ];
}

/** Neue Anfrage: live an den Betrieb, aus einer Demo an dich (dann ist es ein starkes Kaufsignal). */
export async function meldeAnfrage(agent: Agent, q: Anfrage, portalUrl: string, demoUrl: string): Promise<void> {
  if (agent.modus === "live" && istEmail(agent.benachrichtigungEmail)) {
    await sende({
      an: agent.benachrichtigungEmail,
      betreff: `Neue Anfrage: ${q.name}${q.anliegen ? ` – ${q.anliegen.slice(0, 60)}` : ""}`,
      zeilen: [{ text: `Ihr Website-Assistent hat eine neue Anfrage aufgenommen.${q.email ? " Sie können direkt auf diese Mail antworten, die Antwort geht an die Kundin bzw. den Kunden." : ""}` }, ...anfrageZeilen(q)],
      antwortAn: q.email,
      knopf: agent.portalAktiv ? { text: "Alle Anfragen ansehen", url: portalUrl } : undefined,
      farbe: agent.farbe,
      fuss: `Diese Mail kommt von Ihrem KI-Assistenten auf ${agent.website}. Bitte melden Sie sich bei der Kundin bzw. dem Kunden; der Assistent hat keinen Termin fest zugesagt.`,
    });
    return;
  }
  const ich = meineEmail();
  if (agent.modus === "demo" && ich) {
    await sende({
      an: ich,
      betreff: `Testanfrage in der Demo: ${agent.betrieb || agent.website}`,
      zeilen: [{ text: `Jemand hat in der Demo von ${agent.betrieb || agent.website} eine Anfrage gestellt, vermutlich der Betrieb selbst beim Ausprobieren. Guter Moment, um nachzufassen.` }, ...anfrageZeilen(q)],
      knopf: { text: "Demo öffnen", url: demoUrl + "&vorschau" },
      farbe: agent.farbe,
    });
  }
}

/** Demo-Seite geöffnet: an dich. */
export async function meldeDemoGeoeffnet(agent: Agent, aufrufe: number, demoUrl: string): Promise<void> {
  const ich = meineEmail();
  if (!ich || agent.modus !== "demo") return;
  await sende({
    an: ich,
    betreff: `${agent.betrieb || agent.website} schaut die Demo an${aufrufe > 1 ? ` (${aufrufe}. Aufruf)` : ""}`,
    zeilen: [
      { text: aufrufe === 1 ? "Die Demo wurde zum ersten Mal geöffnet. Jetzt ist ein guter Moment für einen kurzen Anruf." : "Die Demo wurde erneut geöffnet." },
      { titel: "Betrieb", text: [agent.betrieb, agent.website, agent.telefon && `Tel. ${agent.telefon}`, agent.kontaktName && `Ansprechpartner: ${agent.kontaktName}`].filter(Boolean).join("\n") },
    ],
    knopf: { text: "Demo ansehen", url: demoUrl + "&vorschau" },
    farbe: agent.farbe,
  });
}

/** Testmail an die Benachrichtigungsadresse (aus dem Studio). */
export async function sendeTestmail(agent: Agent, an: string): Promise<boolean> {
  return sende({
    an,
    betreff: `Test: So sehen Anfragen von Ihrem Website-Assistenten aus`,
    zeilen: [
      { text: `Dies ist eine Testnachricht. Echte Anfragen von ${agent.website} kommen genau so bei Ihnen an.` },
      ...anfrageZeilen({ zeit: Date.now(), modus: agent.modus, name: "Laura Meier (Beispiel)", telefon: "079 000 00 00", email: "", anliegen: "Beispielanfrage", wunschtermin: "Nächste Woche vormittags", notiz: "", gespraech: "" }),
    ],
    farbe: agent.farbe,
  });
}

/** Änderungswunsch aus dem Kundenportal: an dich. */
export async function meldeAenderungswunsch(agent: Agent, nachricht: string): Promise<boolean> {
  const ich = meineEmail();
  if (!ich) return false;
  return sende({
    an: ich,
    betreff: `Änderungswunsch von ${agent.betrieb || agent.website}`,
    zeilen: [{ titel: "Nachricht aus dem Kundenportal", text: nachricht }, { titel: "Betrieb", text: `${agent.betrieb}\n${agent.website}` }],
    antwortAn: istEmail(agent.benachrichtigungEmail) ? agent.benachrichtigungEmail : undefined,
    farbe: agent.farbe,
  });
}
