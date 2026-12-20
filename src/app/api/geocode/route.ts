import { guard, jsonError } from "@/lib/auth";
import { detailFromPlaceType, type Detail } from "@/lib/geo";
import { makeCache, nominatim, NominatimError } from "@/lib/nominatim";

/**
 * Place search for the editor: addresses, streets, neighborhoods, cities, states and countries.
 * Outlines are fetched separately (./outline) once a result is picked, at a level of detail
 * that suits its size, so a country's border does not slow down every search.
 */
type Place = {
  /** full address, to tell results apart */
  name: string;
  /** short form for the pin, e.g. "Kaimukī, Honolulu, United States" */
  label: string;
  lat: number;
  lng: number;
  detail: Detail;
  /** OpenStreetMap id ("R123", "W456") when the place may have an outline */
  osm: string | null;
  /** size of the place's bounding box, in degrees */
  extent: number;
};

type NominatimResult = {
  display_name: string;
  lat: string;
  lon: string;
  osm_type?: string;
  osm_id?: number;
  addresstype?: string;
  name?: string;
  boundingbox?: [string, string, string, string];
  address?: Record<string, string>;
};

function shortLabel(d: NominatimResult): string {
  const a = d.address ?? {};
  const street = [a.house_number, a.road].filter(Boolean).join(" ");
  const primary = d.name || street || d.display_name.split(",")[0];
  const locality = a.city || a.town || a.village || a.municipality || a.county;
  const parts: string[] = [];
  for (const p of [primary, locality, a.state, a.country]) {
    const t = p?.trim();
    if (t && !parts.includes(t)) parts.push(t);
  }
  // keep it short: name, then the two most useful of town / state / country
  return (parts.length > 3 ? [parts[0], parts[1], parts[parts.length - 1]] : parts).join(", ") || d.display_name;
}

function extentOf(d: NominatimResult) {
  const b = d.boundingbox?.map(Number);
  if (!b || b.some((n) => !Number.isFinite(n))) return 0;
  return Math.hypot(b[1] - b[0], b[3] - b[2]);
}

const cache = makeCache<Place[]>(500);

export async function GET(req: Request) {
  const auth = await guard(req, "write");
  if (auth instanceof Response) return auth;

  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 200);
  if (q.length < 2) return Response.json({ places: [] });
  const key = q.toLowerCase();
  const hit = cache.get(key);
  if (hit) return Response.json({ places: hit });

  let data: NominatimResult[];
  try {
    data = await nominatim<NominatimResult[]>("/search", { q, format: "jsonv2", limit: "8", addressdetails: "1" });
  } catch (e) {
    return jsonError(502, e instanceof NominatimError ? e.message : "Place search failed.");
  }
  const places: Place[] = data.map((d) => {
    const t = d.osm_type?.[0]?.toUpperCase();
    return {
      name: d.display_name,
      label: shortLabel(d),
      lat: Number(d.lat),
      lng: Number(d.lon),
      detail: detailFromPlaceType(d.addresstype),
      osm: (t === "R" || t === "W") && d.osm_id ? `${t}${d.osm_id}` : null,
      extent: extentOf(d),
    };
  });
  cache.set(key, places);
  return Response.json({ places });
}
