/** Map helpers shared by the server (validation) and the browser (drawing). */

export const DETAILS = ["country", "city", "neighborhood", "address"] as const;
export type Detail = (typeof DETAILS)[number];

export const DETAIL_LABEL: Record<Detail, string> = {
  country: "Country",
  city: "City",
  neighborhood: "Neighborhood",
  address: "Exact address",
};

/** Map zoom used when flying to a pin at each detail level. */
export const DETAIL_ZOOM: Record<Detail, number> = { country: 4.6, city: 10.5, neighborhood: 13.6, address: 16.6 };

/** The detail level closest to what is on screen at a zoom (for pins placed by clicking). */
export function detailForZoom(zoom: number): Detail {
  if (zoom >= 15) return "address";
  if (zoom >= 12) return "neighborhood";
  if (zoom >= 7) return "city";
  return "country";
}

/** Zoom that shows the whole globe. */
export const GLOBE_ZOOM = 2.1;

export const AREA_KINDS = ["none", "circle", "shape"] as const;
export type AreaKind = (typeof AREA_KINDS)[number];

export const RADIUS_CHOICES = [100, 200, 500, 1000, 2000, 5000, 10000, 25000, 50000, 100000, 250000];

/** A circle that fits the view at each detail level. */
export const DEFAULT_RADIUS: Record<Detail, number> = { country: 250000, city: 5000, neighborhood: 1000, address: 100 };

export type Polygonal =
  | { type: "Polygon"; coordinates: number[][][] }
  | { type: "MultiPolygon"; coordinates: number[][][][] };

export function isPolygonal(v: unknown): v is Polygonal {
  if (!v || typeof v !== "object") return false;
  const g = v as { type?: unknown; coordinates?: unknown };
  return (g.type === "Polygon" || g.type === "MultiPolygon") && Array.isArray(g.coordinates);
}

const R = 6371008.8; // earth radius, meters
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

/** Great-circle distance in km. */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return (2 * R * Math.asin(Math.min(1, Math.sqrt(h)))) / 1000;
}

/** A circle as a GeoJSON polygon ring (64 points). */
export function circleRing(lat: number, lng: number, radiusM: number, steps = 64): number[][] {
  const d = radiusM / R;
  const lat1 = rad(lat);
  const lng1 = rad(lng);
  const ring: number[][] = [];
  for (let i = 0; i <= steps; i++) {
    const brng = (2 * Math.PI * i) / steps;
    const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(brng));
    const lng2 = lng1 + Math.atan2(Math.sin(brng) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat2));
    ring.push([deg(lng2), deg(lat2)]);
  }
  return ring;
}

/**
 * Points along the great circle from a to b, with longitudes kept continuous
 * (so a line across the date line draws the short way).
 */
export function greatCircle(a: { lat: number; lng: number }, b: { lat: number; lng: number }, steps = 96): number[][] {
  const φ1 = rad(a.lat), λ1 = rad(a.lng), φ2 = rad(b.lat), λ2 = rad(b.lng);
  const δ = 2 * Math.asin(Math.sqrt(Math.sin((φ2 - φ1) / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin((λ2 - λ1) / 2) ** 2));
  const pts: number[][] = [];
  if (δ < 1e-9) return [[a.lng, a.lat], [b.lng, b.lat]];
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const A = Math.sin((1 - f) * δ) / Math.sin(δ);
    const B = Math.sin(f * δ) / Math.sin(δ);
    const x = A * Math.cos(φ1) * Math.cos(λ1) + B * Math.cos(φ2) * Math.cos(λ2);
    const y = A * Math.cos(φ1) * Math.sin(λ1) + B * Math.cos(φ2) * Math.sin(λ2);
    const z = A * Math.sin(φ1) + B * Math.sin(φ2);
    pts.push([deg(Math.atan2(y, x)), deg(Math.atan2(z, Math.sqrt(x * x + y * y)))]);
  }
  for (let i = 1; i < pts.length; i++) {
    while (pts[i][0] - pts[i - 1][0] > 180) pts[i][0] -= 360;
    while (pts[i][0] - pts[i - 1][0] < -180) pts[i][0] += 360;
  }
  return pts;
}

/** Story flight time: short hops are quick, trips across the world take longer. */
export function flightMs(a: { lat: number; lng: number } | null, b: { lat: number; lng: number }) {
  if (!a) return 2200;
  const km = distanceKm(a, b);
  return Math.round(Math.min(4500, Math.max(1500, 1500 + Math.sqrt(km) * 28)));
}

/** Guess a detail level from a Nominatim result type. */
export function detailFromPlaceType(addresstype: string | undefined): Detail {
  const t = (addresstype ?? "").toLowerCase();
  if (["country", "state", "region", "province", "continent"].includes(t)) return "country";
  if (["city", "town", "village", "municipality", "county", "city_block"].includes(t)) return "city";
  if (["suburb", "neighbourhood", "quarter", "city_district", "borough", "hamlet", "district", "residential"].includes(t)) return "neighborhood";
  return "address";
}
