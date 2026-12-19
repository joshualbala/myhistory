import { guard, jsonError } from "@/lib/auth";
import { detailFromPlaceType, isPolygonal, type Detail, type Polygonal } from "@/lib/geo";

/**
 * Place search for the editor, proxied to OpenStreetMap Nominatim.
 * Follows its usage policy: an identifying User-Agent, at most 1 request per second
 * (per server instance), searches only on submit, and cached results.
 */
/** `name` is the full address (to tell results apart), `label` a short one for the pin. */
type Place = { name: string; label: string; lat: number; lng: number; detail: Detail; outline: Polygonal | null };
type NominatimResult = {
  display_name: string;
  lat: string;
  lon: string;
  addresstype?: string;
  name?: string;
  address?: Record<string, string>;
  geojson?: unknown;
};

/** "Kaimukī, Honolulu, United States" instead of the full seven-part address. */
function shortLabel(d: NominatimResult): string {
  const a = d.address ?? {};
  const street = [a.house_number, a.road].filter(Boolean).join(" ");
  const primary = d.name || street || d.display_name.split(",")[0];
  const locality = a.city || a.town || a.village || a.municipality || a.county || a.state;
  const parts: string[] = [];
  for (const p of [primary, locality, a.country]) {
    const t = p?.trim();
    if (t && !parts.includes(t)) parts.push(t);
  }
  return parts.join(", ") || d.display_name;
}

/** Round coordinates to ~1 m so outlines stay small. */
function roundGeo(g: Polygonal): Polygonal {
  const r = (n: number) => Math.round(n * 1e5) / 1e5;
  const ring = (pts: number[][]) => pts.map(([x, y]) => [r(x), r(y)]);
  return g.type === "Polygon"
    ? { type: "Polygon", coordinates: g.coordinates.map(ring) }
    : { type: "MultiPolygon", coordinates: g.coordinates.map((p) => p.map(ring)) };
}

function outlineOf(d: NominatimResult): Polygonal | null {
  if (!isPolygonal(d.geojson)) return null;
  const g = roundGeo(d.geojson);
  return JSON.stringify(g).length <= 250_000 ? g : null;
}

const cache = new Map<string, { at: number; places: Place[] }>();
const CACHE_MS = 24 * 60 * 60 * 1000;
let nextSlot = 0;

async function waitForSlot() {
  const now = Date.now();
  const at = Math.max(now, nextSlot);
  nextSlot = at + 1000;
  if (at > now) await new Promise((r) => setTimeout(r, at - now));
}

export async function GET(req: Request) {
  const auth = await guard(req, "write");
  if (auth instanceof Response) return auth;

  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 200);
  if (q.length < 2) return Response.json({ places: [] });
  const key = q.toLowerCase();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return Response.json({ places: hit.places });

  await waitForSlot();
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", q);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "6");
  url.searchParams.set("addressdetails", "1");
  // Area outlines (cities, neighborhoods, parks...), simplified to keep them small.
  url.searchParams.set("polygon_geojson", "1");
  url.searchParams.set("polygon_threshold", "0.0005");
  let res: Response;
  try {
    res = await fetch(url, {
      headers: {
        "User-Agent": "myhistory-family-map/1.0 (private school project; low volume)",
        "Accept-Language": "en",
      },
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    return jsonError(502, "Place search is not responding. Try again.");
  }
  if (!res.ok) return jsonError(502, "Place search failed. Try again in a moment.");
  const data = (await res.json()) as NominatimResult[];
  const places: Place[] = data.map((d) => ({
    name: d.display_name,
    label: shortLabel(d),
    lat: Number(d.lat),
    lng: Number(d.lon),
    detail: detailFromPlaceType(d.addresstype),
    outline: outlineOf(d),
  }));
  cache.set(key, { at: Date.now(), places });
  if (cache.size > 500) cache.delete(cache.keys().next().value!);
  return Response.json({ places });
}
