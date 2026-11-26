import type { Config, Context } from "@netlify/functions";
import { JOB_ID, cors, preflight, store } from "../lib/agenten.mts";

const STALE_MS = 3 * 60 * 1000;

// GET /api/agenten/status?job=… → { status: "pending" } oder die Antwort (danach sofort gelöscht).
export default async (req: Request, _context: Context) => {
  if (req.method === "OPTIONS") return preflight();
  const job = new URL(req.url).searchParams.get("job") ?? "";
  if (!JOB_ID.test(job)) return cors({ error: "Ungültige Anfrage." }, 400);

  const s = store();
  const eintrag = (await s.get(`job/${job}`, { type: "json" })) as
    | { status: "pending" | "running"; createdAt: number }
    | { status: "done"; reply: string; anfrage: boolean }
    | { status: "error"; error: string }
    | null;
  if (!eintrag) return cors({ status: "error", error: "Diese Antwort ist nicht mehr da. Bitte die Nachricht noch einmal senden." }, 404);

  if (eintrag.status === "pending" || eintrag.status === "running") {
    if (Date.now() - eintrag.createdAt > STALE_MS) {
      await s.delete(`job/${job}`);
      return cors({ status: "error", error: "Die Antwort hat zu lange gedauert. Bitte die Nachricht noch einmal senden." });
    }
    return cors({ status: "pending" });
  }

  await s.delete(`job/${job}`);
  return cors(eintrag);
};

export const config: Config = {
  path: "/api/agenten/status",
};
