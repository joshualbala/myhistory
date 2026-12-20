import { guard, jsonError } from "@/lib/auth";
import type { Polygonal } from "@/lib/geo";
import { makeCache, nominatim, NominatimError, tidyOutline } from "@/lib/nominatim";

/**
 * The outline of one place (?osm=R123&extent=12.5), simplified to suit its size:
 * a neighborhood keeps its corners, a country is smoothed to a few kilometres.
 * Returns { outline: null } for places that are only a point or a line.
 */
const MAX_BYTES = 250_000;
const cache = makeCache<Polygonal | null>(200);

export async function GET(req: Request) {
  const auth = await guard(req, "write");
  if (auth instanceof Response) return auth;
  const params = new URL(req.url).searchParams;
  const osm = params.get("osm") ?? "";
  if (!/^[RW]\d{1,12}$/.test(osm)) return jsonError(400, "Unknown place");
  const extent = Math.min(400, Math.max(0, Number(params.get("extent")) || 0));

  const hit = cache.get(osm);
  if (hit !== undefined) return Response.json({ outline: hit });

  // About 1/1500 of the place’s size, between ~20 m and ~5 km.
  let tolerance = Math.min(0.05, Math.max(0.0002, extent / 1500));
  let outline: Polygonal | null = null;
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      const [d] = await nominatim<{ geojson?: unknown }[]>("/lookup", {
        osm_ids: osm,
        format: "json",
        polygon_geojson: "1",
        polygon_threshold: String(tolerance),
      });
      outline = tidyOutline(d?.geojson, tolerance);
      if (!outline || JSON.stringify(outline).length <= MAX_BYTES) break;
      outline = null;
      tolerance *= 3;
    }
  } catch (e) {
    return jsonError(502, e instanceof NominatimError ? e.message : "Could not load the outline.");
  }
  cache.set(osm, outline);
  return Response.json({ outline });
}
