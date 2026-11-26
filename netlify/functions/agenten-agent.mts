import type { Config, Context } from "@netlify/functions";
import { AGENT_ID, anbieter, cors, demoLink, ladeAgent, melde, oeffentlich, preflight, zaehle } from "../lib/agenten.mts";
import { meldeDemoGeoeffnet } from "../lib/agenten-mail.mts";

/* Öffentlich (auch von fremden Websites aus):
   GET  /api/agenten/agent?id=…                              → Aussehen und Begrüßung fürs Chatfenster
   POST /api/agenten/agent { id, ereignis: "demo_geoeffnet" } → zählt den Aufruf der Demo-Seite und meldet ihn */
export default async (req: Request, _context: Context) => {
  if (req.method === "OPTIONS") return preflight();

  if (req.method === "GET") {
    const id = new URL(req.url).searchParams.get("id") ?? "";
    if (!AGENT_ID.test(id)) return cors({ error: "Ungültige Anfrage." }, 400);
    const agent = await ladeAgent(id);
    if (!agent) return cors({ error: "Diesen Assistenten gibt es nicht (mehr)." }, 404);
    return cors({ agent: oeffentlich(agent), anbieter: anbieter() });
  }

  if (req.method === "POST") {
    const body = await req.json().catch(() => null);
    const id = typeof body?.id === "string" ? body.id : "";
    if (body?.ereignis !== "demo_geoeffnet" || !AGENT_ID.test(id)) return cors({ error: "Ungültige Anfrage." }, 400);
    const agent = await ladeAgent(id);
    if (!agent || agent.status !== "fertig") return cors({ ok: false });
    const vorher = await zaehle(id, (s) => {
      s.aufrufe += 1;
      s.letzterAufruf = Date.now();
    });
    await Promise.all([
      melde(req, "demo_geoeffnet", agent, { aufrufe: vorher.aufrufe, ersterAufruf: vorher.aufrufe === 1 }),
      meldeDemoGeoeffnet(agent, vorher.aufrufe, demoLink(req, id)),
    ]);
    return cors({ ok: true });
  }

  return cors({ error: "Nicht erlaubt." }, 405);
};

export const config: Config = {
  path: "/api/agenten/agent",
};
