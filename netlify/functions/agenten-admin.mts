import type { Config, Context } from "@netlify/functions";
import { json } from "../lib/common.mts";
import {
  type Agent, BEARBEITBAR, KONTAKT_STATUS, aufbewahrungTage, type KontaktStatus, alleAgenten, checkStudioKey, demoLink, domainVon, entsperre,
  hexFarbe, isKiConfigured, ladeAgent, ladeAnfragen, ladeSperrliste, ladeStatistik, leererAgent, loescheAgent, nachrichtenHeute,
  neueId, neuerPortalZugang, portalLink, sichererLink, speichereAgent, sperre, sperrePortal,
} from "../lib/agenten.mts";
import { WebsiteError, normalisiereUrl } from "../lib/agenten-website.mts";
import { RechercheError, isRechercheConfigured, sucheBetriebe } from "../lib/agenten-recherche.mts";
import { branchenFuersStudio, istBranche } from "../lib/agenten-branchen.mts";
import { isMailConfigured, istEmail, meineEmail, sendeTestmail } from "../lib/agenten-mail.mts";

/* Das Studio (agenten/index.html) und Automationen (z. B. Make) sprechen hierüber.
   Header: Authorization: Bearer <AGENTEN_ADMIN_KEY>

   { "aktion": "liste" }
   { "aktion": "erstellen", "website": "mueller-dach.de", "kontaktName": "…", "kontaktEmail": "…" }
   { "aktion": "massen", "eintraege": [{ "website": "…", "kontaktName": "…", "kontaktEmail": "…" }, …] }   (höchstens 25)
   { "aktion": "holen", "id": "…" }
   { "aktion": "speichern", "id": "…", "felder": { "betrieb": "…", "wissen": "…", "modus": "live", … } }
   { "aktion": "neu_bauen", "id": "…" }
   { "aktion": "loeschen", "id": "…" }

   Akquise:
   { "aktion": "suche", "begriff": "Coiffeur", "region": "Winterthur", "land": "CH", "seite": "<nextPageToken>" }
   { "aktion": "uebernehmen", "funde": [ … Treffer aus "suche", optional mit "branchenId" … ] }   (höchstens 25)
   { "aktion": "status", "id": "…", "kontaktStatus": "versendet" | "geantwortet" | "interessiert" | "kunde" | "kein_interesse" | "offen" }
   { "aktion": "sperrliste" } · { "aktion": "sperren", "domain": "…", "grund": "…" } · { "aktion": "entsperren", "domain": "…" }

   Kunden:
   { "aktion": "portal_erstellen", "id": "…" } → { link }  (neuer Link, der alte wird ungültig)
   { "aktion": "portal_sperren", "id": "…" }
   { "aktion": "testmail", "id": "…" }                      (an „Anfragen schicken an“) */

const MAX_MASSEN = 25;

async function starteBau(req: Request, agent: Agent): Promise<boolean> {
  const res = await fetch(new URL("/.netlify/functions/agenten-bauen-background", req.url), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id: agent.id, token: agent.bauToken }),
  }).catch(() => null);
  return res?.status === 202;
}

function text(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

async function gesperrteDomains(): Promise<Set<string>> {
  return new Set((await ladeSperrliste()).map((x) => x.domain));
}

/** Postadresse aus Google („Bahnhofstrasse 1, 8001 Zürich, Schweiz“) als Briefanschrift. */
function anschrift(name: string, adresse: string): string {
  const teile = adresse.split(",").map((t) => t.trim()).filter((t) => t && !/^(schweiz|switzerland|suisse|svizzera|deutschland|germany|österreich|austria)$/i.test(t));
  return [name, ...teile].filter(Boolean).join("\n");
}

async function neuerAgent(req: Request, eintrag: Record<string, unknown>, gesperrt?: Set<string>): Promise<Agent> {
  const agent = leererAgent(neueId(), normalisiereUrl(text(eintrag.website, 300)));
  if ((gesperrt ?? (await gesperrteDomains())).has(domainVon(agent.website))) {
    throw new WebsiteError(`${domainVon(agent.website)} steht auf der Sperrliste (kein Interesse). Erst im Studio entsperren.`);
  }
  agent.kontaktName = text(eintrag.kontaktName, 120);
  agent.kontaktEmail = text(eintrag.kontaktEmail, 200);
  if (istBranche(eintrag.branchenId)) agent.branchenId = eintrag.branchenId;
  if (eintrag.placeId) {
    agent.quelle = "recherche";
    agent.placeId = text(eintrag.placeId, 200);
    agent.betrieb = text(eintrag.name, 120);
    agent.telefon = text(eintrag.telefon, 60);
    agent.adresse = text(eintrag.adresse, 300);
    agent.postadresse = anschrift(agent.betrieb, agent.adresse);
    agent.bewertung = typeof eintrag.bewertung === "number" ? eintrag.bewertung : null;
    agent.bewertungen = typeof eintrag.bewertungen === "number" ? eintrag.bewertungen : null;
    if (/,\s*(Schweiz|Switzerland)\s*$/i.test(agent.adresse) || domainVon(agent.website).endsWith(".ch")) agent.land = "CH";
  }
  await speichereAgent(agent);
  if (!(await starteBau(req, agent))) {
    agent.status = "fehler";
    agent.fehler = "Der Bau konnte nicht gestartet werden. Bitte „Neu auslesen“ tippen.";
    await speichereAgent(agent);
  }
  return agent;
}

function zusammenfassung(req: Request, a: Agent) {
  return {
    id: a.id, status: a.status, fehler: a.fehler ?? null, modus: a.modus, website: a.website, betrieb: a.betrieb,
    branche: a.branche, ort: a.ort, farbe: a.farbe, logo: a.logo, kontaktName: a.kontaktName, kontaktEmail: a.kontaktEmail,
    createdAt: a.createdAt, demoLink: demoLink(req, a.id),
    quelle: a.quelle, land: a.land, inhaber: a.inhaber, personAnrede: a.personAnrede, telefon: a.telefon, email: a.email,
    postadresse: a.postadresse, bewertung: a.bewertung, bewertungen: a.bewertungen, screenshot: a.screenshot,
    mailBetreff: a.mailBetreff, mailEinstieg: a.mailEinstieg, kontaktStatus: a.kontaktStatus, versendetAm: a.versendetAm,
    branchenId: a.branchenId, portalAktiv: a.portalAktiv, benachrichtigungEmail: a.benachrichtigungEmail,
  };
}

function screenshotDienst(): string {
  if (Netlify.env.get("SCREENSHOTONE_KEY")) return "screenshotone";
  if (Netlify.env.get("MICROLINK_API_KEY")) return "microlink";
  return "";
}

function ohneToken(a: Agent) {
  const { bauToken: _t, portalHash: _p, ...rest } = a;
  return rest;
}

export default async (req: Request, _context: Context) => {
  if (req.method !== "POST") return json({ error: "Nur POST erlaubt." }, 405);
  if (!Netlify.env.get("AGENTEN_ADMIN_KEY")) return json({ error: "Das Studio ist noch nicht eingerichtet: AGENTEN_ADMIN_KEY fehlt in Netlify." }, 503);
  if (!checkStudioKey(req.headers.get("authorization"))) return json({ error: "Der Schlüssel stimmt nicht." }, 401);

  const body = await req.json().catch(() => null);
  const id = text(body?.id, 32);

  try {
    switch (body?.aktion) {
      case "liste": {
        const agenten = await alleAgenten();
        const mitZahlen = await Promise.all(agenten.map(async (a) => ({ ...zusammenfassung(req, a), statistik: await ladeStatistik(a.id) })));
        return json({
          agenten: mitZahlen, kiBereit: isKiConfigured(), webhook: Boolean(Netlify.env.get("AGENTEN_WEBHOOK_URL")),
          recherche: isRechercheConfigured(), screenshot: screenshotDienst(), branchen: branchenFuersStudio(),
          mail: isMailConfigured(), meineEmail: Boolean(meineEmail()),
        });
      }

      case "erstellen": {
        if (!isKiConfigured()) return json({ error: "ANTHROPIC_API_KEY fehlt in Netlify." }, 503);
        const agent = await neuerAgent(req, body);
        return json({ agent: zusammenfassung(req, agent) }, 201);
      }

      case "massen": {
        if (!isKiConfigured()) return json({ error: "ANTHROPIC_API_KEY fehlt in Netlify." }, 503);
        const eintraege = Array.isArray(body.eintraege) ? body.eintraege.slice(0, MAX_MASSEN) : [];
        if (!eintraege.length) return json({ error: "Keine Einträge." }, 400);
        const gesperrt = await gesperrteDomains();
        const ergebnisse = await Promise.all(eintraege.map(async (e: Record<string, unknown>) => {
          try {
            return { ok: true, agent: zusammenfassung(req, await neuerAgent(req, e ?? {}, gesperrt)) };
          } catch (err) {
            return { ok: false, website: text(e?.website, 300), error: err instanceof Error ? err.message : "Fehler" };
          }
        }));
        return json({ ergebnisse, gekuerzt: body.eintraege.length > MAX_MASSEN }, 201);
      }

      case "holen": {
        const agent = await ladeAgent(id);
        if (!agent) return json({ error: "Diesen Assistenten gibt es nicht." }, 404);
        const statistik = await ladeStatistik(id);
        return json({
          agent: ohneToken(agent), demoLink: demoLink(req, id), portalLink: portalLink(req), mail: isMailConfigured(),
          aufbewahrungTage: aufbewahrungTage(),
          statistik: { ...statistik, heute: nachrichtenHeute(statistik) }, anfragen: await ladeAnfragen(id),
        });
      }

      case "speichern": {
        const agent = await ladeAgent(id);
        if (!agent) return json({ error: "Diesen Assistenten gibt es nicht." }, 404);
        const f = body.felder ?? {};
        for (const [feld, max] of Object.entries(BEARBEITBAR)) {
          if (typeof f[feld] === "string") (agent as unknown as Record<string, unknown>)[feld] = f[feld].trim().slice(0, max);
        }
        if (typeof f.website === "string" && f.website.trim()) agent.website = normalisiereUrl(f.website);
        if (typeof f.farbe === "string") agent.farbe = hexFarbe(f.farbe) ?? agent.farbe;
        agent.logo = sichererLink(agent.logo);
        agent.icon = sichererLink(agent.icon);
        agent.buchungslink = sichererLink(agent.buchungslink);
        if (f.anrede === "sie" || f.anrede === "du") agent.anrede = f.anrede;
        if (f.modus === "demo" || f.modus === "live") agent.modus = f.modus;
        if (istBranche(f.branchenId)) agent.branchenId = f.branchenId;
        if (Array.isArray(f.vorschlaege)) agent.vorschlaege = f.vorschlaege.filter((v: unknown) => typeof v === "string" && v.trim()).map((v: string) => v.trim().slice(0, 80)).slice(0, 4);
        const limit = Number(f.tageslimit);
        if (Number.isFinite(limit) && limit >= 0) agent.tageslimit = Math.min(5000, Math.floor(limit));
        if (agent.status === "fehler" && agent.wissen) {
          agent.status = "fertig";
          delete agent.fehler;
        }
        await speichereAgent(agent);
        return json({ agent: ohneToken(agent) });
      }

      case "neu_bauen": {
        const agent = await ladeAgent(id);
        if (!agent) return json({ error: "Diesen Assistenten gibt es nicht." }, 404);
        if (!isKiConfigured()) return json({ error: "ANTHROPIC_API_KEY fehlt in Netlify." }, 503);
        const neu = leererAgent(agent.id, agent.website);
        agent.status = "baut";
        agent.bauToken = neu.bauToken;
        delete agent.fehler;
        await speichereAgent(agent);
        if (!(await starteBau(req, agent))) return json({ error: "Der Bau konnte nicht gestartet werden." }, 502);
        return json({ agent: zusammenfassung(req, agent) }, 202);
      }

      case "suche": {
        const land = text(body.land, 2).toUpperCase() || "CH";
        const { funde, weiter } = await sucheBetriebe(text(body.begriff, 120), text(body.region, 120), land, text(body.seite, 2000) || undefined);
        const [agenten, gesperrt] = await Promise.all([alleAgenten(), gesperrteDomains()]);
        const vorhanden = new Map(agenten.map((a) => [domainVon(a.website), a.id]));
        return json({
          weiter,
          funde: funde.map((f) => {
            const domain = f.website ? domainVon(f.website) : "";
            return { ...f, domain, vorhanden: (domain && vorhanden.get(domain)) || null, gesperrt: Boolean(domain && gesperrt.has(domain)) };
          }),
        });
      }

      case "uebernehmen": {
        if (!isKiConfigured()) return json({ error: "ANTHROPIC_API_KEY fehlt in Netlify." }, 503);
        const funde = Array.isArray(body.funde) ? body.funde.slice(0, MAX_MASSEN) : [];
        if (!funde.length) return json({ error: "Keine Betriebe ausgewählt." }, 400);
        const [agenten, gesperrt] = await Promise.all([alleAgenten(), gesperrteDomains()]);
        const vorhanden = new Set(agenten.map((a) => domainVon(a.website)));
        const ergebnisse = await Promise.all(funde.map(async (f: Record<string, unknown>) => {
          const website = text(f?.website, 300);
          if (!website) return { ok: false, website: text(f?.name, 120), error: "keine Website" };
          if (vorhanden.has(domainVon(website))) return { ok: false, website, error: "schon im Studio" };
          if (typeof f.placeId !== "string" || !f.placeId) return { ok: false, website, error: "ungültiger Treffer" };
          try {
            return { ok: true, agent: zusammenfassung(req, await neuerAgent(req, f, gesperrt)) };
          } catch (err) {
            return { ok: false, website, error: err instanceof Error ? err.message : "Fehler" };
          }
        }));
        return json({ ergebnisse }, 201);
      }

      case "status": {
        const agent = await ladeAgent(id);
        if (!agent) return json({ error: "Diesen Assistenten gibt es nicht." }, 404);
        const neu = body.kontaktStatus as KontaktStatus;
        if (!KONTAKT_STATUS.includes(neu)) return json({ error: "Unbekannter Status." }, 400);
        agent.kontaktStatus = neu;
        if (neu === "versendet" && !agent.versendetAm) agent.versendetAm = Date.now();
        if (neu === "offen") agent.versendetAm = null;
        if (neu === "kein_interesse") await sperre(agent.website, `kein Interesse (${agent.betrieb || domainVon(agent.website)})`);
        await speichereAgent(agent);
        return json({ agent: zusammenfassung(req, agent) });
      }

      case "sperrliste":
        return json({ sperrliste: await ladeSperrliste() });

      case "sperren": {
        const domain = domainVon(text(body.domain, 300));
        if (!domain) return json({ error: "Bitte eine Domain oder Mail-Adresse eingeben." }, 400);
        await sperre(domain, text(body.grund, 200) || "von Hand gesperrt");
        return json({ ok: true, domain });
      }

      case "entsperren": {
        await entsperre(text(body.domain, 300));
        return json({ ok: true });
      }

      case "portal_erstellen": {
        const agent = await ladeAgent(id);
        if (!agent) return json({ error: "Diesen Assistenten gibt es nicht." }, 404);
        const token = await neuerPortalZugang(agent);
        return json({ link: portalLink(req, token) });
      }

      case "portal_sperren": {
        const agent = await ladeAgent(id);
        if (!agent) return json({ error: "Diesen Assistenten gibt es nicht." }, 404);
        await sperrePortal(agent);
        return json({ ok: true });
      }

      case "testmail": {
        const agent = await ladeAgent(id);
        if (!agent) return json({ error: "Diesen Assistenten gibt es nicht." }, 404);
        if (!isMailConfigured()) return json({ error: "Mailversand ist nicht eingerichtet: RESEND_API_KEY und AGENTEN_MAIL_VON in Netlify eintragen." }, 503);
        const an = text(body.an, 200) || agent.benachrichtigungEmail;
        if (!istEmail(an)) return json({ error: "Bitte zuerst „Anfragen schicken an“ mit einer gültigen Mail-Adresse ausfüllen und speichern." }, 400);
        if (!(await sendeTestmail(agent, an))) return json({ error: "Die Testmail konnte nicht verschickt werden. Absender-Domain bei Resend bestätigt?" }, 502);
        return json({ ok: true, an });
      }

      case "loeschen": {
        if (!(await ladeAgent(id))) return json({ error: "Diesen Assistenten gibt es nicht." }, 404);
        await loescheAgent(id);
        return json({ ok: true });
      }

      default:
        return json({ error: "Unbekannte aktion." }, 400);
    }
  } catch (err) {
    if (err instanceof WebsiteError || err instanceof RechercheError) return json({ error: err.message }, 400);
    console.error("agenten-admin", err);
    return json({ error: err instanceof Error ? err.message : "Unbekannter Fehler." }, 500);
  }
};

export const config: Config = {
  path: "/api/agenten/admin",
};
