/* Recherche (Google Places) und Screenshots der Websites.

   Google Places API (New), Text Search: https://places.googleapis.com/v1/places:searchText
   Schlüssel: GOOGLE_PLACES_KEY. Die Felder websiteUri, nationalPhoneNumber und rating gehören zur
   „Enterprise“-Stufe von Google; Preise und Gratiskontingent stehen in der Google-Cloud-Konsole.

   Screenshot: SCREENSHOTONE_KEY (screenshotone.com, blendet Cookie-Banner aus) oder MICROLINK_API_KEY
   (microlink.io). Ohne Schlüssel wird der Gratiszugang von Microlink versucht, der aber schnell gesperrt ist. */

export class RechercheError extends Error {}

export interface Fund {
  placeId: string;
  name: string;
  adresse: string;
  website: string;
  telefon: string;
  bewertung: number | null;
  bewertungen: number | null;
  art: string;
  geschlossen: boolean;
}

const FELDER = [
  "places.id", "places.displayName", "places.formattedAddress", "places.websiteUri", "places.nationalPhoneNumber",
  "places.rating", "places.userRatingCount", "places.businessStatus", "places.primaryTypeDisplayName", "nextPageToken",
].join(",");

export function isRechercheConfigured(): boolean {
  return Boolean(Netlify.env.get("GOOGLE_PLACES_KEY"));
}

/** Eine Seite mit bis zu 20 Treffern. `seite` ist der nextPageToken der vorigen Antwort. */
export async function sucheBetriebe(suchbegriff: string, region: string, land: string, seite?: string): Promise<{ funde: Fund[]; weiter: string | null }> {
  const key = Netlify.env.get("GOOGLE_PLACES_KEY");
  if (!key) throw new RechercheError("Die Recherche ist noch nicht eingerichtet: GOOGLE_PLACES_KEY fehlt in Netlify.");
  const textQuery = [suchbegriff.trim(), region.trim() && `in ${region.trim()}`].filter(Boolean).join(" ");
  if (textQuery.length < 3) throw new RechercheError("Bitte eine Branche und eine Region eingeben.");

  const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    signal: AbortSignal.timeout(15000),
    headers: { "content-type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": FELDER },
    body: JSON.stringify({
      textQuery,
      languageCode: "de",
      regionCode: /^[A-Z]{2}$/.test(land) ? land : "CH",
      pageSize: 20,
      ...(seite ? { pageToken: seite } : {}),
    }),
  });
  const daten = (await res.json().catch(() => null)) as {
    places?: {
      id?: string; displayName?: { text?: string }; formattedAddress?: string; websiteUri?: string; nationalPhoneNumber?: string;
      rating?: number; userRatingCount?: number; businessStatus?: string; primaryTypeDisplayName?: { text?: string };
    }[];
    nextPageToken?: string;
    error?: { message?: string; status?: string };
  } | null;
  if (!res.ok) {
    const grund = daten?.error?.message ?? `Fehler ${res.status}`;
    if (res.status === 403 || res.status === 401) throw new RechercheError(`Google lehnt den Schlüssel ab: ${grund}`);
    throw new RechercheError(`Die Suche bei Google ist fehlgeschlagen: ${grund}`);
  }
  const funde = (daten?.places ?? []).map((p) => ({
    placeId: p.id ?? "",
    name: p.displayName?.text ?? "",
    adresse: p.formattedAddress ?? "",
    website: p.websiteUri ?? "",
    telefon: p.nationalPhoneNumber ?? "",
    bewertung: typeof p.rating === "number" ? p.rating : null,
    bewertungen: typeof p.userRatingCount === "number" ? p.userRatingCount : null,
    art: p.primaryTypeDisplayName?.text ?? "",
    geschlossen: Boolean(p.businessStatus && p.businessStatus !== "OPERATIONAL"),
  }));
  return { funde, weiter: daten?.nextPageToken ?? null };
}

/* ---------- Screenshot ---------- */

const MAX_BILD = 4_000_000;

async function ladeBildDatei(url: string, headers: Record<string, string> = {}): Promise<ArrayBuffer> {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(60000) });
  const type = res.headers.get("content-type") ?? "";
  if (!res.ok || !type.startsWith("image/")) throw new Error(`Screenshot fehlgeschlagen (${res.status}).`);
  const bild = await res.arrayBuffer();
  if (bild.byteLength < 2000 || bild.byteLength > MAX_BILD) throw new Error("Screenshot unbrauchbar.");
  return bild;
}

/** Bildschirmfoto der Startseite (1366 × 860, JPEG). Gibt null zurück, wenn kein Dienst verfügbar ist oder es scheitert. */
export async function machScreenshot(website: string): Promise<ArrayBuffer | null> {
  const one = Netlify.env.get("SCREENSHOTONE_KEY");
  try {
    if (one) {
      const q = new URLSearchParams({
        access_key: one, url: website, viewport_width: "1366", viewport_height: "860", device_scale_factor: "1",
        format: "jpg", image_quality: "80", block_cookie_banners: "true", block_ads: "true", block_chats: "true",
        delay: "2", timeout: "40", cache: "true",
      });
      return await ladeBildDatei(`https://api.screenshotone.com/take?${q}`);
    }
    const ml = Netlify.env.get("MICROLINK_API_KEY");
    const q = new URLSearchParams({
      url: website, screenshot: "true", meta: "false", "viewport.width": "1366", "viewport.height": "860", type: "jpeg", adblock: "true",
    });
    const res = await fetch(`${ml ? "https://pro.microlink.io" : "https://api.microlink.io"}/?${q}`, {
      headers: ml ? { "x-api-key": ml } : {},
      signal: AbortSignal.timeout(60000),
    });
    const daten = (await res.json().catch(() => null)) as { status?: string; data?: { screenshot?: { url?: string } } } | null;
    const bildUrl = daten?.status === "success" ? daten.data?.screenshot?.url : undefined;
    if (!bildUrl) return null;
    return await ladeBildDatei(bildUrl);
  } catch (err) {
    console.error("screenshot failed", err);
    return null;
  }
}
