import type { Config, Context } from "@netlify/functions";
import { AGENT_ID, ladeBild } from "../lib/agenten.mts";

// GET /api/agenten/bild?id=… → Screenshot der Website des Betriebs (für Demo-Seite und Brief).
export default async (req: Request, _context: Context) => {
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!AGENT_ID.test(id)) return new Response("Ungültige Anfrage.", { status: 400 });
  const bild = await ladeBild(id);
  if (!bild) return new Response("Kein Bild.", { status: 404 });
  return new Response(bild, {
    headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=3600", "access-control-allow-origin": "*" },
  });
};

export const config: Config = {
  path: "/api/agenten/bild",
};
