import type { Config, Context } from "@netlify/functions";
import { json } from "../lib/common.mts";
import {
  type Agent, BEARBEITBAR, alleAgenten, checkStudioKey, demoLink, hexFarbe, isKiConfigured, ladeAgent, ladeAnfragen,
  ladeStatistik, leererAgent, loescheAgent, nachrichtenHeute, neueId, sichererLink, speichereAgent,
} from "../lib/agenten.mts";
import { WebsiteError, normalisiereUrl } from "../lib/agenten-website.mts";

/* Das Studio (agenten/index.html) und Automationen (z. B. Make) sprechen hierüber.
   Header: Authorization: Bearer <AGENTEN_ADMIN_KEY>

   { "aktion": "liste" }
   { "aktion": "erstellen", "website": "mueller-dach.de", "kontaktName": "…", "kontaktEmail": "…" }
   { "aktion": "massen", "eintraege": [{ "website": "…", "kontaktName": "…", "kontaktEmail": "…" }, …] }   (höchstens 25)
   { "aktion": "holen", "id": "…" }
   { "aktion": "speichern", "id": "…", "felder": { "betrieb": "…", "wissen": "…", "modus": "live", … } }
   { "aktion": "neu_bauen", "id": "…" }
   { "aktion": "loeschen", "id": "…" } */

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

async function neuerAgent(req: Request, eintrag: Record<string, unknown>): Promise<Agent> {
  const agent = leererAgent(neueId(), normalisiereUrl(text(eintrag.website, 300)));
  agent.kontaktName = text(eintrag.kontaktName, 120);
  agent.kontaktEmail = text(eintrag.kontaktEmail, 200);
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
  };
}

function ohneToken(a: Agent) {
  const { bauToken: _t, ...rest } = a;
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
        return json({ agenten: mitZahlen, kiBereit: isKiConfigured(), webhook: Boolean(Netlify.env.get("AGENTEN_WEBHOOK_URL")) });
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
        const ergebnisse = await Promise.all(eintraege.map(async (e: Record<string, unknown>) => {
          try {
            return { ok: true, agent: zusammenfassung(req, await neuerAgent(req, e ?? {})) };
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
        return json({ agent: ohneToken(agent), demoLink: demoLink(req, id), statistik: { ...statistik, heute: nachrichtenHeute(statistik) }, anfragen: await ladeAnfragen(id) });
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

      case "loeschen": {
        if (!(await ladeAgent(id))) return json({ error: "Diesen Assistenten gibt es nicht." }, 404);
        await loescheAgent(id);
        return json({ ok: true });
      }

      default:
        return json({ error: "Unbekannte aktion." }, 400);
    }
  } catch (err) {
    if (err instanceof WebsiteError) return json({ error: err.message }, 400);
    console.error("agenten-admin", err);
    return json({ error: err instanceof Error ? err.message : "Unbekannter Fehler." }, 500);
  }
};

export const config: Config = {
  path: "/api/agenten/admin",
};
