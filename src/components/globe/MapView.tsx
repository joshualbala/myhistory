"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { AttributionControl, Map as MlMap, Marker, setWorkerUrl, type GeoJSONSource } from "maplibre-gl";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatPinRange } from "@/lib/dates";
import { circleRing, GLOBE_ZOOM, greatCircle, type Bounds, type Polygonal } from "@/lib/geo";
import { photoUrl, pinHeading, type PinDTO } from "@/lib/types";
import { BASE_STYLE_URL, EMPTY_STYLE, pastelStyle } from "../map/style";
import type { PinPreview } from "./PinForm";

// The worker is served by our own login-checked route (see src/app/maplibre-worker).
setWorkerUrl("/maplibre-worker");

export type MapHandle = {
  /** Fly to a point. ms 0 jumps there. */
  flyTo: (lat: number, lng: number, opts: { zoom: number; ms: number }) => void;
  /** Positive zooms in, negative zooms out. */
  zoomBy: (delta: number, ms: number) => void;
  getZoom: () => number;
  /** Fly so a whole area is in view (zoom at most maxZoom). */
  fitBounds: (b: Bounds, opts: { ms: number; maxZoom: number }) => void;
};

/** Room left around a framed area for the toolbar, pin card and zoom buttons. */
const FRAME_PADDING = { top: 170, bottom: 70, left: 420, right: 80 };

export type ArcMode = { kind: "idle" } | { kind: "story"; index: number; animate: boolean };

type Props = {
  pins: PinDTO[]; // the selected person's pins, in date order
  color: string;
  activeId: string | null;
  draft: { lat: number; lng: number } | null;
  preview: PinPreview | null;
  arcMode: ArcMode;
  interactive: boolean;
  autoRotate: boolean;
  placing: boolean;
  dragEnabled: boolean;
  arcDrawMs: number;
  handleRef: React.RefObject<MapHandle | null>;
  onPinClick: (id: string) => void;
  onMapClick: (lat: number, lng: number) => void;
  onPinMoved: (id: string, lat: number, lng: number) => void;
};

const MIN_ZOOM = 0.6;
const MAX_ZOOM = 18.5;
/** Auto-rotation only while the whole globe is in view. */
const SPIN_MAX_ZOOM = 3.2;

type Feature = GeoJSON.Feature<GeoJSON.Geometry, Record<string, unknown>>;
const collection = (features: Feature[]): GeoJSON.FeatureCollection => ({ type: "FeatureCollection", features });

function areaGeometry(a: {
  lat: number;
  lng: number;
  areaKind: string;
  areaRadiusM: number | null;
  areaGeojson: Polygonal | null;
}): GeoJSON.Geometry | null {
  if (a.areaKind === "circle" && a.areaRadiusM) return { type: "Polygon", coordinates: [circleRing(a.lat, a.lng, a.areaRadiusM)] };
  if (a.areaKind === "shape" && a.areaGeojson) return a.areaGeojson as GeoJSON.Geometry;
  return null;
}

const wrapLng = (lng: number) => ((((lng + 180) % 360) + 360) % 360) - 180;

export default function MapView(props: Props) {
  const { pins, color, activeId, draft, preview, arcMode, interactive, autoRotate, placing, dragEnabled, handleRef } = props;
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const [ready, setReady] = useState(false);
  const [dragPos, setDragPos] = useState<{ id: string; lat: number; lng: number } | null>(null);

  // Handlers attached to map and DOM events read the latest props through this ref.
  const live = useRef(props);
  useEffect(() => {
    live.current = props;
  });

  // ---- create the map once ----
  useEffect(() => {
    let cancelled = false;
    let map: MlMap | null = null;
    (async () => {
      let style = EMPTY_STYLE;
      try {
        const res = await fetch(BASE_STYLE_URL, { signal: AbortSignal.timeout(8000) });
        if (res.ok) style = pastelStyle(await res.json());
      } catch {
        // offline or blocked: keep the plain fallback
      }
      if (cancelled || !containerRef.current) return;
      const first = live.current.pins[0];
      map = new MlMap({
        container: containerRef.current,
        style,
        center: first ? [first.lng, first.lat] : [10, 20],
        zoom: GLOBE_ZOOM,
        minZoom: MIN_ZOOM,
        maxZoom: MAX_ZOOM,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        keyboard: true,
      });
      map.touchZoomRotate.disableRotation();
      map.addControl(new AttributionControl({ compact: true }), "bottom-right");
      mapRef.current = map;

      map.on("load", () => {
        const m = map!;
        // our layers go under the labels so place names stay readable
        const firstLabel = m.getStyle().layers.find((l) => l.type === "symbol")?.id;
        const c = live.current.color;
        m.addSource("areas", { type: "geojson", data: collection([]) });
        m.addSource("arcs", { type: "geojson", data: collection([]) });
        m.addSource("arc-current", { type: "geojson", data: collection([]) });
        m.addLayer(
          {
            id: "areas-fill",
            type: "fill",
            source: "areas",
            paint: { "fill-color": c, "fill-opacity": ["case", ["get", "active"], 0.2, 0.11] },
          },
          firstLabel,
        );
        m.addLayer(
          {
            id: "areas-line",
            type: "line",
            source: "areas",
            paint: { "line-color": c, "line-width": 2, "line-opacity": ["case", ["get", "active"], 0.95, 0.55] },
          },
          firstLabel,
        );
        m.addLayer(
          {
            id: "arcs-idle",
            type: "line",
            source: "arcs",
            filter: ["==", ["get", "state"], "idle"],
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": c, "line-width": 2.5, "line-opacity": 0.5, "line-dasharray": [1.5, 2] },
          },
          firstLabel,
        );
        m.addLayer(
          {
            id: "arcs-done",
            type: "line",
            source: "arcs",
            filter: ["==", ["get", "state"], "done"],
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": c, "line-width": 3.5, "line-opacity": 0.85 },
          },
          firstLabel,
        );
        m.addLayer(
          {
            id: "arc-current",
            type: "line",
            source: "arc-current",
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": c, "line-width": 4, "line-opacity": 1 },
          },
          firstLabel,
        );
        setReady(true);
      });

      map.on("click", (e) => {
        if ((e.originalEvent.target as Element | null)?.closest?.(".pin-marker")) return;
        live.current.onMapClick(e.lngLat.lat, wrapLng(e.lngLat.lng));
      });
    })();
    return () => {
      cancelled = true;
      map?.remove();
      mapRef.current = null;
    };
  }, []);

  // ---- camera API for the parent ----
  useEffect(() => {
    handleRef.current = {
      flyTo: (lat, lng, { zoom, ms }) => {
        const m = mapRef.current;
        if (!m) return;
        if (ms <= 0) m.jumpTo({ center: [lng, lat], zoom });
        else m.flyTo({ center: [lng, lat], zoom, duration: ms, essential: true });
      },
      zoomBy: (delta, ms) => {
        const m = mapRef.current;
        if (!m) return;
        const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, m.getZoom() + delta));
        if (ms <= 0) m.jumpTo({ zoom });
        else m.easeTo({ zoom, duration: ms });
      },
      getZoom: () => mapRef.current?.getZoom() ?? GLOBE_ZOOM,
      fitBounds: (b, { ms, maxZoom }) => {
        const m = mapRef.current;
        if (!m) return;
        const box = m.getContainer().getBoundingClientRect();
        // shrink the padding on small screens so there is always room for the area
        const scale = Math.min(1, (box.width - 160) / (FRAME_PADDING.left + FRAME_PADDING.right + 200));
        const padding = {
          top: Math.min(FRAME_PADDING.top, box.height * 0.3),
          bottom: FRAME_PADDING.bottom,
          left: Math.max(40, FRAME_PADDING.left * scale),
          right: FRAME_PADDING.right,
        };
        const cam = m.cameraForBounds([b[0], b[1], b[2], b[3]], { padding, maxZoom });
        if (!cam?.center) return;
        const zoom = Math.max(MIN_ZOOM, cam.zoom ?? maxZoom);
        if (ms <= 0) m.jumpTo({ center: cam.center, zoom });
        else m.flyTo({ center: cam.center, zoom, duration: ms, essential: true });
      },
    };
    return () => {
      handleRef.current = null;
    };
  }, [handleRef]);

  // ---- interaction lock (story mode) and placing cursor ----
  useEffect(() => {
    const m = mapRef.current;
    if (!m || !ready) return;
    const handlers = [m.dragPan, m.scrollZoom, m.doubleClickZoom, m.boxZoom, m.keyboard, m.touchZoomRotate];
    for (const h of handlers) {
      if (interactive) h.enable();
      else h.disable();
    }
    if (interactive) m.touchZoomRotate.disableRotation();
  }, [interactive, ready]);

  useEffect(() => {
    const m = mapRef.current;
    if (!m || !ready) return;
    m.getCanvas().style.cursor = placing ? "crosshair" : "";
  }, [placing, ready]);

  // ---- gentle spin while idle and zoomed out (paused for a while after the user moves the map) ----
  useEffect(() => {
    const m = mapRef.current;
    if (!m || !ready || !autoRotate) return;
    let raf = 0;
    let last = performance.now();
    let pausedUntil = 0;
    const pause = () => {
      pausedUntil = performance.now() + 5000;
    };
    m.on("mousedown", pause);
    m.on("wheel", pause);
    m.on("touchstart", pause);
    const tick = (t: number) => {
      const dt = Math.min(64, t - last);
      last = t;
      if (t > pausedUntil && !m.isMoving() && m.getZoom() < SPIN_MAX_ZOOM) {
        const c = m.getCenter();
        m.setCenter([c.lng + dt * 0.0035, c.lat]);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      m.off("mousedown", pause);
      m.off("wheel", pause);
      m.off("touchstart", pause);
    };
  }, [autoRotate, ready]);

  // ---- recolor our layers when the panel changes ----
  useEffect(() => {
    const m = mapRef.current;
    if (!m || !ready) return;
    m.setPaintProperty("areas-fill", "fill-color", color);
    m.setPaintProperty("areas-line", "line-color", color);
    for (const id of ["arcs-idle", "arcs-done", "arc-current"]) m.setPaintProperty(id, "line-color", color);
  }, [color, ready]);

  // ---- markers: one persistent DOM element per pin ----
  const markers = useRef(new Map<string, Marker>());
  const suppressClickUntil = useRef(0);

  useEffect(() => {
    const m = mapRef.current;
    if (!m || !ready) return;
    const seen = new Set<string>();

    const make = (id: string, isDraft: boolean, lat: number, lng: number) => {
      const el = document.createElement("div");
      el.className = "pin-marker";
      el.innerHTML = '<div class="pin-marker__dot"></div><div class="pin-marker__tip"></div>';
      if (isDraft) {
        el.style.pointerEvents = "none";
        el.setAttribute("aria-hidden", "true");
      } else {
        el.tabIndex = 0;
        el.setAttribute("role", "button");
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          if (Date.now() < suppressClickUntil.current) return;
          live.current.onPinClick(id);
        });
        el.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            live.current.onPinClick(id);
          }
        });
      }
      const marker = new Marker({ element: el, anchor: "center", subpixelPositioning: true, opacityWhenCovered: "0" });
      if (!isDraft) {
        marker.on("dragstart", () => {
          el.dataset.dragging = "true";
        });
        marker.on("drag", () => {
          const p = marker.getLngLat();
          setDragPos({ id, lat: p.lat, lng: p.lng });
        });
        marker.on("dragend", () => {
          el.dataset.dragging = "false";
          suppressClickUntil.current = Date.now() + 300;
          const p = marker.getLngLat();
          setDragPos(null);
          live.current.onPinMoved(id, p.lat, wrapLng(p.lng));
        });
      }
      marker.setLngLat([lng, lat]).addTo(m);
      markers.current.set(id, marker);
      return marker;
    };

    for (const p of pins) {
      seen.add(p.id);
      const at = preview?.pinId === p.id ? preview : p;
      const marker = markers.current.get(p.id) ?? make(p.id, false, at.lat, at.lng);
      const el = marker.getElement();
      if (el.dataset.dragging !== "true") marker.setLngLat([at.lng, at.lat]);
      marker.setDraggable(dragEnabled);
      // paint
      el.style.setProperty("--pin-color", color);
      const heading = pinHeading(p);
      const date = formatPinRange(p);
      el.setAttribute("aria-label", `${heading}, ${date}`);
      el.dataset.active = String(p.id === activeId);
      el.dataset.draggable = String(dragEnabled);
      el.style.zIndex = p.id === activeId ? "3" : "1";
      const dot = el.querySelector<HTMLElement>(".pin-marker__dot")!;
      const tip = el.querySelector<HTMLElement>(".pin-marker__tip")!;
      const thumb = p.photos[0];
      const want = thumb ? photoUrl(thumb.id, thumb.hasThumb ? "thumb" : "full") : "";
      const img = dot.querySelector("img");
      if (want && img?.getAttribute("src") !== want) dot.innerHTML = `<img alt="" draggable="false" src="${want}">`;
      else if (!want && img) dot.innerHTML = "";
      tip.textContent = heading;
      const small = document.createElement("small");
      small.textContent = date;
      tip.appendChild(small);
    }

    if (draft) {
      seen.add("__draft");
      const marker = markers.current.get("__draft") ?? make("__draft", true, draft.lat, draft.lng);
      marker.setLngLat([draft.lng, draft.lat]);
      const el = marker.getElement();
      el.style.setProperty("--pin-color", "#9b8b80");
      el.style.zIndex = "4";
      const dot = el.querySelector<HTMLElement>(".pin-marker__dot")!;
      dot.style.opacity = "0.8";
      dot.style.borderStyle = "dashed";
    }

    for (const [id, marker] of markers.current) {
      if (!seen.has(id)) {
        marker.remove();
        markers.current.delete(id);
      }
    }
  }, [pins, draft, preview, color, activeId, dragEnabled, ready]);

  useEffect(
    () => () => {
      for (const marker of markers.current.values()) marker.remove();
      markers.current.clear();
    },
    [],
  );

  // ---- highlighted areas ----
  const areaData = useMemo(() => {
    const features: Feature[] = [];
    for (const p of pins) {
      const src = preview && preview.pinId === p.id ? preview : p;
      const at = dragPos?.id === p.id ? { ...src, lat: dragPos.lat, lng: dragPos.lng } : src;
      const g = areaGeometry(at);
      if (g) features.push({ type: "Feature", geometry: g, properties: { active: p.id === activeId || preview?.pinId === p.id } });
    }
    if (preview && !preview.pinId) {
      const g = areaGeometry(preview);
      if (g) features.push({ type: "Feature", geometry: g, properties: { active: true } });
    }
    return collection(features);
  }, [pins, preview, activeId, dragPos]);

  useEffect(() => {
    if (!ready) return;
    (mapRef.current?.getSource("areas") as GeoJSONSource | undefined)?.setData(areaData);
  }, [areaData, ready]);

  // ---- travel lines ----
  const { arcData, current } = useMemo(() => {
    const features: Feature[] = [];
    let current: number[][] | null = null;
    const at = (p: PinDTO) => (dragPos?.id === p.id ? dragPos : p);
    for (let k = 0; k < pins.length - 1; k++) {
      let state: "idle" | "done" | "current" | "hidden" = "idle";
      if (arcMode.kind === "story") {
        if (k < arcMode.index - 1) state = "done";
        else if (k === arcMode.index - 1) state = arcMode.animate ? "current" : "done";
        else state = "hidden";
      }
      if (state === "hidden") continue;
      const coords = greatCircle(at(pins[k]), at(pins[k + 1]));
      if (state === "current") current = coords;
      else features.push({ type: "Feature", geometry: { type: "LineString", coordinates: coords }, properties: { state } });
    }
    return { arcData: collection(features), current };
  }, [pins, arcMode, dragPos]);

  useEffect(() => {
    if (!ready) return;
    (mapRef.current?.getSource("arcs") as GeoJSONSource | undefined)?.setData(arcData);
  }, [arcData, ready]);

  // The current story line draws itself from the previous pin to this one.
  useEffect(() => {
    const src = mapRef.current?.getSource("arc-current") as GeoJSONSource | undefined;
    if (!ready || !src) return;
    if (!current) {
      src.setData(collection([]));
      return;
    }
    const total = Math.max(1, live.current.arcDrawMs);
    const start = performance.now();
    let raf = 0;
    const draw = (t: number) => {
      const f = Math.min(1, (t - start) / total);
      const eased = f < 0.5 ? 2 * f * f : 1 - (-2 * f + 2) ** 2 / 2;
      const n = Math.max(2, Math.ceil(eased * current.length));
      src.setData(
        collection([{ type: "Feature", geometry: { type: "LineString", coordinates: current.slice(0, n) }, properties: {} }]),
      );
      if (f < 1) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [current, ready]);

  return (
    // MapLibre makes its container position: relative, so an outer box does the sizing.
    <div
      className="absolute inset-y-2 left-3 right-1 overflow-hidden rounded-[28px]"
      role="region"
      aria-label="Map: a globe when zoomed out, streets when zoomed in"
    >
      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
}
