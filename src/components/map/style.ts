import type { LayerSpecification, StyleSpecification } from "maplibre-gl";

/**
 * Map tiles and labels come from OpenFreeMap (free, no account, OpenStreetMap data).
 * We load its light "positron" style and repaint it in the site's pastel colors.
 */
export const BASE_STYLE_URL = "https://tiles.openfreemap.org/styles/positron";

export const MAP_COLORS = {
  land: "#f8eed8",
  landTint: "#f3e4c9",
  water: "#a9d6ea",
  waterLine: "#94cbe3",
  waterLabel: "#2f6680",
  park: "#d8ebcc",
  wood: "#cfe5c0",
  ice: "#fbfdff",
  building: "#efdcc0",
  buildingLine: "#e2c9a6",
  road: "#fffaf1",
  roadCasing: "#e9d3b4",
  rail: "#d8bfa0",
  boundary: "#c29c7c",
  label: "#4f3f38",
  labelSoft: "#6e5b55",
  halo: "#fffaf1",
} as const;

type Paint = Record<string, unknown>;

function paintFor(layer: LayerSpecification): Paint | null {
  const id = layer.id;
  const C = MAP_COLORS;
  switch (layer.type) {
    case "background":
      return { "background-color": C.land };
    case "fill":
      if (id.startsWith("water")) return { "fill-color": C.water };
      if (id === "park") return { "fill-color": C.park };
      if (id.includes("wood")) return { "fill-color": C.wood };
      if (id.includes("ice") || id.includes("glacier")) return { "fill-color": C.ice };
      if (id.includes("residential")) return { "fill-color": C.landTint };
      if (id === "building") return { "fill-color": C.building, "fill-outline-color": C.buildingLine };
      return { "fill-color": C.landTint };
    case "line":
      if (id.startsWith("waterway")) return { "line-color": C.waterLine };
      if (id.startsWith("boundary")) return { "line-color": C.boundary };
      if (id.startsWith("railway")) return { "line-color": C.rail };
      if (id.includes("casing")) return { "line-color": C.roadCasing };
      if (id.startsWith("highway") || id.startsWith("road") || id.startsWith("tunnel") || id.startsWith("bridge"))
        return { "line-color": C.road };
      return null;
    case "symbol": {
      const water = id.startsWith("water") || id.includes("ocean") || id.includes("sea");
      const major = id.startsWith("label_country") || id.startsWith("label_city");
      return {
        "text-color": water ? C.waterLabel : major ? C.label : C.labelSoft,
        "text-halo-color": C.halo,
        "text-halo-width": 1.4,
      };
    }
    case "raster":
      // the gray shaded-relief layer does not suit the pastel look
      return null;
    default:
      return null;
  }
}

export function pastelStyle(base: StyleSpecification): StyleSpecification {
  const layers = base.layers
    .filter((l) => l.type !== "raster")
    .map((l) => {
      const p = paintFor(l);
      if (!p) return l;
      const out = { ...l, paint: { ...(("paint" in l && l.paint) || {}), ...p } } as LayerSpecification;
      // English names only (the base style adds a second line in the local script)
      if (out.type === "symbol" && out.layout && "text-field" in out.layout && JSON.stringify(out.layout["text-field"]).includes("name")) {
        out.layout = { ...out.layout, "text-field": ["coalesce", ["get", "name:en"], ["get", "name_en"], ["get", "name:latin"], ["get", "name"]] };
      }
      return out;
    });
  return {
    ...base,
    // the globe floats over the watercolor page, with a soft halo instead of a starry sky
    projection: { type: "globe" },
    sky: {
      "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 0.85, 5, 0.6, 8, 0],
    },
    layers,
  } as StyleSpecification;
}

/** Fallback when the style server cannot be reached: plain land and sea is better than nothing. */
export const EMPTY_STYLE: StyleSpecification = {
  version: 8,
  projection: { type: "globe" },
  sources: {},
  layers: [{ id: "background", type: "background", paint: { "background-color": MAP_COLORS.water } }],
};
