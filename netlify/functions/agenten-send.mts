import type { Config, Context } from "@netlify/functions";
import { AGENT_ID, cors, isKiConfigured, ladeAgent, ladeStatistik, melde, monat, nachrichtenHeute, preflight, store, zaehle } from "../lib/agenten.mts";
import { parseTurns } from "../lib/agenten-ki.mts";

/* Nimmt eine Kundennachricht an, prüft das Tageskontingent und startet die Antwort im Hintergrund.
   POST /api/agenten/send { id, turns: [{ role, content }, …] } → { job } */
export default async (req: Request, _context: Context) => {
  if (req.method === "OPTIONS") return preflight();
  if (req.method !== "POST") return cors({ error: "Nur POST erlaubt." }, 405);
  if (!isKiConfigured()) return cors({ error: "Der Assistent ist gerade nicht erreichbar." }, 503);

  const body = await req.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id : "";
  if (!AGENT_ID.test(id)) return cors({ error: "Ungültige Anfrage." }, 400);
  const agent = await ladeAgent(id);
  if (!agent || agent.status !== "fertig") return cors({ error: "Dieser Assistent ist gerade nicht verfügbar." }, 404);

  const turns = parseTurns(body.turns);
  if (!turns) return cors({ error: "Das Gespräch ist zu lang geworden. Bitte oben auf „Neu starten“ tippen." }, 400);

  const statistik = await ladeStatistik(id);
  if (nachrichtenHeute(statistik) >= agent.tageslimit) {
    const kontakt = agent.telefon ? ` Sie erreichen uns unter ${agent.telefon}.` : "";
    return cors({ error: `Der Assistent ist heute ausgelastet.${kontakt}` }, 429);
  }

  const job = crypto.randomUUID();
  await store().setJSON(`job/${job}`, { status: "pending", agent: id, createdAt: Date.now() });

  const res = await fetch(new URL("/.netlify/functions/agenten-background", req.url), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ job, id, turns }),
  }).catch(() => null);
  if (res?.status !== 202) return cors({ error: "Die Nachricht konnte nicht gesendet werden. Bitte gleich noch einmal versuchen." }, 502);

  const neuesGespraech = turns.filter((t) => t.role === "user").length === 1;
  await zaehle(id, (s) => {
    s.nachrichten += 1;
    s.tagNachrichten += 1;
    s.letzteAktivitaet = Date.now();
    if (neuesGespraech) s.gespraeche += 1;
    const m = monat();
    s.monate = s.monate ?? {};
    s.monate[m] = s.monate[m] ?? { gespraeche: 0, nachrichten: 0 };
    s.monate[m].nachrichten += 1;
    if (neuesGespraech) s.monate[m].gespraeche += 1;
  });
  if (neuesGespraech) {
    const erste = typeof turns[0].content === "string" ? turns[0].content : "";
    await melde(req, "gespraech_gestartet", agent, { ersteNachricht: erste.slice(0, 300) });
  }
  return cors({ job }, 202);
};

export const config: Config = {
  path: "/api/agenten/send",
};
