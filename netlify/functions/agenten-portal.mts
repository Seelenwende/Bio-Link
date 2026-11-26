import type { Config, Context } from "@netlify/functions";
import { json } from "../lib/common.mts";
import { agentFuerPortal, aufbewahrungTage, demoLink, ladeAnfragen, ladeStatistik, loescheAnfrage, setzeErledigt, speichereAgent } from "../lib/agenten.mts";
import { istEmail, meldeAenderungswunsch, meineEmail } from "../lib/agenten-mail.mts";

/* Kundenportal (agenten/portal.html): Der Betrieb sieht seine Anfragen und Zahlen.
   Zugang mit dem Schlüssel aus dem Portal-Link (im Studio unter Bearbeiten → Kunde erstellen).

   POST /api/agenten/portal
   { "token": "…", "aktion": "uebersicht" }
   { "token": "…", "aktion": "erledigt", "schluessel": "…", "erledigt": true }
   { "token": "…", "aktion": "anfrage_loeschen", "schluessel": "…" }
   { "token": "…", "aktion": "benachrichtigung", "email": "…" }
   { "token": "…", "aktion": "aenderung", "nachricht": "…" } */
export default async (req: Request, _context: Context) => {
  if (req.method !== "POST") return json({ error: "Nur POST erlaubt." }, 405);
  const body = await req.json().catch(() => null);
  const agent = await agentFuerPortal(body?.token);
  if (!agent) return json({ error: "Dieser Zugang ist ungültig oder wurde ersetzt. Bitte den aktuellen Link verwenden." }, 401);
  const schluessel = typeof body.schluessel === "string" ? body.schluessel : "";

  switch (body.aktion) {
    case "uebersicht": {
      const [statistik, anfragen] = await Promise.all([ladeStatistik(agent.id), ladeAnfragen(agent.id, 300)]);
      return json({
        betrieb: { name: agent.betrieb, website: agent.website, logo: agent.logo, farbe: agent.farbe, modus: agent.modus, assistentName: agent.assistentName },
        benachrichtigungEmail: agent.benachrichtigungEmail,
        aenderungMoeglich: Boolean(meineEmail()),
        aufbewahrungTage: aufbewahrungTage(),
        demoLink: demoLink(req, agent.id) + "&vorschau",
        statistik: { gespraeche: statistik.gespraeche, nachrichten: statistik.nachrichten, anfragen: statistik.anfragen, monate: statistik.monate ?? {} },
        anfragen: anfragen.map((a) => ({ ...a, modus: undefined })),
      });
    }
    case "erledigt": {
      const ok = await setzeErledigt(agent.id, schluessel, Boolean(body.erledigt));
      return ok ? json({ ok: true }) : json({ error: "Anfrage nicht gefunden." }, 404);
    }
    case "anfrage_loeschen": {
      const ok = await loescheAnfrage(agent.id, schluessel);
      return ok ? json({ ok: true }) : json({ error: "Anfrage nicht gefunden." }, 404);
    }
    case "benachrichtigung": {
      const email = typeof body.email === "string" ? body.email.trim().slice(0, 200) : "";
      if (email && !istEmail(email)) return json({ error: "Bitte eine gültige Mail-Adresse eingeben." }, 400);
      agent.benachrichtigungEmail = email;
      await speichereAgent(agent);
      return json({ ok: true });
    }
    case "aenderung": {
      const nachricht = typeof body.nachricht === "string" ? body.nachricht.trim().slice(0, 3000) : "";
      if (nachricht.length < 5) return json({ error: "Bitte kurz beschreiben, was geändert werden soll." }, 400);
      if (!(await meldeAenderungswunsch(agent, nachricht))) return json({ error: "Die Nachricht konnte nicht gesendet werden. Bitte direkt per Mail melden." }, 502);
      return json({ ok: true });
    }
    default:
      return json({ error: "Unbekannte aktion." }, 400);
  }
};

export const config: Config = {
  path: "/api/agenten/portal",
};
