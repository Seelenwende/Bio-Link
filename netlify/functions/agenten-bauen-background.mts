import type { Context } from "@netlify/functions";
import { errorMessage } from "../lib/common.mts";
import { ladeAgent, speichereAgent, speichereBild } from "../lib/agenten.mts";
import { machScreenshot } from "../lib/agenten-recherche.mts";
import { WebsiteError, leseWebsite } from "../lib/agenten-website.mts";
import { bauAssistent, uebernimm } from "../lib/agenten-ki.mts";

// Hintergrund-Funktion (bis 15 Min.): Website auslesen und fotografieren, Claude baut Wissen, Begrüssung, Farbe und Mail-Einstieg.
export default async (req: Request, _context: Context) => {
  const body = await req.json().catch(() => null);
  if (!body || typeof body.id !== "string" || typeof body.token !== "string") return;
  const agent = await ladeAgent(body.id);
  // Nur Aufträge, die das Studio angelegt hat (Einmal-Schlüssel stimmt), und nur einmal.
  if (!agent || agent.status !== "baut" || !agent.bauToken || agent.bauToken !== body.token) return;
  delete agent.bauToken;
  await speichereAgent(agent);

  try {
    const website = await leseWebsite(agent.website);
    // Screenshot parallel zur KI, damit der Bau nicht länger dauert. Scheitert er, zeigt die Demo ein Ersatzbild.
    const [ergebnis, bild] = await Promise.all([bauAssistent(website, agent.branchenId), machScreenshot(website.url)]);
    if (bild) await speichereBild(agent.id, bild);
    const aktuell = await ladeAgent(agent.id); // frisch laden: Kontaktdaten können sich geändert haben
    if (!aktuell) return; // inzwischen gelöscht
    uebernimm(aktuell, website, ergebnis);
    aktuell.screenshot = Boolean(bild) || aktuell.screenshot;
    aktuell.status = "fertig";
    delete aktuell.fehler;
    delete aktuell.bauToken;
    await speichereAgent(aktuell);
  } catch (err) {
    console.error("agenten-bauen failed", err);
    const aktuell = await ladeAgent(agent.id);
    if (!aktuell) return;
    aktuell.status = "fehler";
    aktuell.fehler = err instanceof WebsiteError ? err.message : errorMessage(err);
    delete aktuell.bauToken;
    await speichereAgent(aktuell);
  }
};
