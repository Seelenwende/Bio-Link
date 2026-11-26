import type { Context } from "@netlify/functions";
import { errorMessage } from "../lib/common.mts";
import { JOB_ID, demoLink, ladeAgent, melde, portalLink, speichereAnfrage, store, zaehle } from "../lib/agenten.mts";
import { meldeAnfrage } from "../lib/agenten-mail.mts";
import { chatte, parseTurns } from "../lib/agenten-ki.mts";

// Hintergrund-Funktion: fragt Claude, speichert ggf. eine Anfrage und legt die Antwort ab, bis das Chatfenster sie abholt.
export default async (req: Request, _context: Context) => {
  const body = await req.json().catch(() => null);
  if (!body || typeof body.job !== "string" || !JOB_ID.test(body.job) || typeof body.id !== "string") return;
  const turns = parseTurns(body.turns);
  if (!turns) return;

  // Nur Aufträge bearbeiten, die agenten-send angelegt (und gezählt) hat.
  const s = store();
  const job = (await s.get(`job/${body.job}`, { type: "json" })) as { status?: string; agent?: string; createdAt?: number } | null;
  if (job?.status !== "pending" || job.agent !== body.id) return;
  await s.setJSON(`job/${body.job}`, { ...job, status: "running" });

  const agent = await ladeAgent(body.id);
  if (!agent) {
    await s.setJSON(`job/${body.job}`, { status: "error", error: "Dieser Assistent ist nicht mehr verfügbar." });
    return;
  }

  try {
    const verlauf = turns
      .map((t) => `${t.role === "user" ? "Kunde" : "Assistent"}: ${typeof t.content === "string" ? t.content : ""}`)
      .join("\n")
      .slice(-6000);
    const { reply, anfrage } = await chatte(agent, turns, async (daten) => {
      const eintrag = { ...daten, zeit: Date.now(), modus: agent.modus, gespraech: verlauf };
      await speichereAnfrage(agent.id, eintrag);
      await zaehle(agent.id, (st) => {
        st.anfragen += 1;
      });
      await Promise.all([
        melde(req, "anfrage", agent, { anfrage: eintrag }),
        meldeAnfrage(agent, eintrag, portalLink(req), demoLink(req, agent.id)),
      ]);
    });
    await s.setJSON(`job/${body.job}`, { status: "done", reply, anfrage: Boolean(anfrage) });
  } catch (err) {
    console.error("agenten-chat failed", err);
    await s.setJSON(`job/${body.job}`, { status: "error", error: errorMessage(err) });
  }
};
