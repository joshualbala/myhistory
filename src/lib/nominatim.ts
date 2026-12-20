import { isPolygonal, type Polygonal } from "./geo";

/**
 * OpenStreetMap Nominatim, called only from the server, following its usage policy:
 * an identifying User-Agent, at most 1 request per second (per server instance),
 * requests only when the editor asks, and results cached.
 */
const BASE = "https://nominatim.openstreetmap.org";
let nextSlot = 0;

async function waitForSlot() {
  const now = Date.now();
  const at = Math.max(now, nextSlot);
  nextSlot = at + 1000;
  if (at > now) await new Promise((r) => setTimeout(r, at - now));
}

export class NominatimError extends Error {}

export async function nominatim<T>(path: "/search" | "/lookup", params: Record<string, string>): Promise<T> {
  await waitForSlot();
  const url = new URL(path, BASE);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  let res: Response;
  try {
    res = await fetch(url, {
      headers: {
        "User-Agent": "myhistory-family-map/1.0 (private school project; low volume)",
        "Accept-Language": "en",
      },
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new NominatimError("Place search is not responding. Try again.");
  }
  if (!res.ok) throw new NominatimError("Place search failed. Try again in a moment.");
  return (await res.json()) as T;
}

/** A small time-limited cache. */
export function makeCache<V>(maxEntries = 300, ttlMs = 24 * 60 * 60 * 1000) {
  const m = new Map<string, { at: number; v: V }>();
  return {
    get(k: string): V | undefined {
      const hit = m.get(k);
      return hit && Date.now() - hit.at < ttlMs ? hit.v : undefined;
    },
    set(k: string, v: V) {
      m.set(k, { at: Date.now(), v });
      if (m.size > maxEntries) m.delete(m.keys().next().value!);
    },
  };
}

type Ring = number[][];

function ringArea(r: Ring) {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]);
  return Math.abs(a / 2);
}

/**
 * Makes an outline light enough to store and draw: rounds coordinates to the
 * simplification level and, for places made of many islands, keeps the larger pieces.
 */
export function tidyOutline(g: unknown, tolerance: number): Polygonal | null {
  if (!isPolygonal(g)) return null;
  const digits = tolerance >= 0.01 ? 3 : tolerance >= 0.001 ? 4 : 5;
  const f = 10 ** digits;
  const round = (r: Ring): Ring => {
    const out: Ring = [];
    for (const [x, y] of r) {
      const p = [Math.round(x * f) / f, Math.round(y * f) / f];
      const last = out[out.length - 1];
      if (!last || last[0] !== p[0] || last[1] !== p[1]) out.push(p);
    }
    return out;
  };
  const polys = (g.type === "Polygon" ? [g.coordinates] : g.coordinates)
    .map((p) => p.map(round).filter((r) => r.length >= 4))
    .filter((p) => p.length > 0);
  if (!polys.length) return null;
  const sized = polys.map((p) => ({ p, a: ringArea(p[0]) })).sort((a, b) => b.a - a.a);
  const biggest = sized[0].a;
  const kept = sized.filter((s, i) => i === 0 || (i < 80 && s.a >= biggest * 0.0005)).map((s) => s.p);
  return kept.length === 1 ? { type: "Polygon", coordinates: kept[0] } : { type: "MultiPolygon", coordinates: kept };
}
