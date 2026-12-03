"use client";

import { useEffect, useRef } from "react";
import type { Map as MlMap } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { LonLat } from "@/core/geo";
import { loadMapLibre } from "./maplibre";
import { maskedTileUrl, registerMaskedSheet } from "./masked-tiles";
import type { ghostBuildings } from "@/core/extrude";

export type Overlay = {
  id: string;
  tileUrl: string;
  bounds: [number, number, number, number];
  /** OIM trim polygon; tiles are clipped to it (see masked-tiles.ts). */
  mask: LonLat[] | null;
  /** 0..1. Hidden editions stay as layers at 0 so changes crossfade. */
  opacity: number;
};

type Props = {
  center: LonLat | null;
  /** The searched lot: a lantern pin. */
  lot?: LonLat | null;
  overlays?: Overlay[];
  /** Index attribution shown when overlays are visible. */
  overlayAttribution?: string;
  /** Mild sepia tint on the old map. Off keeps the legend colours exact. */
  sepia?: boolean;
  onMapReady?: (map: MlMap) => void;
  /** "loading" while visible overlay tiles are fetched, "loaded" once the map is idle. */
  onOverlayStatus?: (status: "loading" | "loaded") => void;
  /** EPA record pins (exact locations only). The sidebar list is the accessible equivalent. */
  pins?: Pin[];
  /** F6 ghost buildings (fill-extrusion). Null hides them. */
  ghosts?: GhostCollection | null;
  onGhostClick?: (index: number) => void;
  /** F7 sweep places; scored ones feed a heat map weighted by score. */
  sweepPoints?: SweepPoint[];
  className?: string;
};

export type SweepPoint = { id: string; lon: number; lat: number; score: number | null };
const SWEEP = "sweep";

type GhostCollection = ReturnType<typeof ghostBuildings>;
const GHOSTS = "ghosts";
const GHOST_LAYERS = ["ghosts-base", "ghosts-hazard"] as const;
const EMPTY = { type: "FeatureCollection" as const, features: [] };

export type Pin = { id: string; lon: number; lat: number; label: string };

const PINS = "epa-pins";

export const BASEMAP_STYLE = "https://tiles.openfreemap.org/styles/dark";
const DEFAULT_CENTER: LonLat = [-82.9988, 39.9612]; // Columbus, OH (launch city)

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** MapLibre map: OpenFreeMap basemap plus georeferenced Sanborn raster overlays. */
export function MapView({
  center,
  lot = null,
  overlays = [],
  overlayAttribution,
  sepia = true,
  onMapReady,
  onOverlayStatus,
  pins = [],
  ghosts = null,
  onGhostClick,
  sweepPoints = [],
  className,
}: Props) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const markerRef = useRef<{ remove: () => void } | null>(null);
  const readyRef = useRef(false);
  const shown = useRef(new Set<string>());
  const latest = useRef({
    center,
    overlays,
    overlayAttribution,
    sepia,
    onMapReady,
    onOverlayStatus,
    pins,
    ghosts,
    onGhostClick,
    sweepPoints,
  });
  useEffect(() => {
    latest.current = {
      center,
      overlays,
      overlayAttribution,
      sepia,
      onMapReady,
      onOverlayStatus,
      pins,
      ghosts,
      onGhostClick,
      sweepPoints,
    };
  });

  useEffect(() => {
    let cancelled = false;
    const shownSet = shown.current;
    (async () => {
      const ml = await loadMapLibre();
      if (cancelled || !container.current) return;
      const start = latest.current;
      const map = new ml.Map({
        container: container.current,
        style: BASEMAP_STYLE,
        center: start.center ?? DEFAULT_CENTER,
        zoom: start.center ? 17 : 13,
        attributionControl: false,
      });
      map.addControl(new ml.NavigationControl({ visualizePitch: true }), "top-right");
      map.addControl(new ml.AttributionControl({ compact: false }), "bottom-right");
      mapRef.current = map;
      map.on("idle", () => latest.current.onOverlayStatus?.("loaded"));
      map.on("load", () => {
        readyRef.current = true;
        const l = latest.current;
        // Pins first, so overlays are inserted below them.
        map.addSource(PINS, { type: "geojson", data: pinsGeoJson(l.pins) });
        map.addLayer({
          id: PINS,
          type: "circle",
          source: PINS,
          paint: {
            "circle-radius": 7,
            "circle-color": "#f08a7e",
            "circle-stroke-color": "#14110f",
            "circle-stroke-width": 2,
          },
        });
        map.addSource(SWEEP, { type: "geojson", data: sweepGeoJson(l.sweepPoints) });
        map.addLayer(
          {
            id: "sweep-heat",
            type: "heatmap",
            source: SWEEP,
            filter: ["!=", ["get", "score"], -1],
            paint: {
              "heatmap-weight": ["/", ["get", "score"], 100],
              "heatmap-radius": 40,
              "heatmap-opacity": 0.6,
            },
          },
          PINS,
        );
        map.addLayer(
          {
            id: "sweep-places",
            type: "circle",
            source: SWEEP,
            paint: {
              "circle-radius": 6,
              "circle-color": [
                "case",
                ["==", ["get", "score"], -1],
                "#ab9f88",
                "#e8c66a",
              ],
              "circle-stroke-color": "#14110f",
              "circle-stroke-width": 2,
            },
          },
          PINS,
        );
        // Ghost buildings sit above the old map and below the EPA pins.
        map.addSource(GHOSTS, { type: "geojson", data: l.ghosts ?? EMPTY });
        for (const id of GHOST_LAYERS) {
          map.addLayer(
            {
              id,
              type: "fill-extrusion",
              source: GHOSTS,
              filter: ["==", ["get", "hazard"], id === "ghosts-hazard"],
              layout: { visibility: l.ghosts ? "visible" : "none" },
              paint: {
                "fill-extrusion-color": ["get", "color"],
                "fill-extrusion-height": ["get", "height"],
                "fill-extrusion-base": 0,
                "fill-extrusion-opacity": id === "ghosts-hazard" ? 0.8 : 0.5,
              },
            },
            PINS,
          );
          map.on("click", id, (e) => {
            const idx = e.features?.[0]?.properties?.index;
            if (typeof idx === "number") latest.current.onGhostClick?.(idx);
          });
          map.on("mouseenter", id, () => (map.getCanvas().style.cursor = "pointer"));
          map.on("mouseleave", id, () => (map.getCanvas().style.cursor = ""));
        }
        syncOverlays(map, l.overlays, shownSet, l.overlayAttribution, l.sepia);
        if (l.overlays.some((o) => o.opacity > 0)) l.onOverlayStatus?.("loading");
        l.onMapReady?.(map);
      });
    })();
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      readyRef.current = false;
      shownSet.clear();
    };
  }, []);

  useEffect(() => {
    if (center && mapRef.current) {
      // The layout may have just changed (the landing page gives way to the sidebar).
      // Resize before flying: a resize mid-flight shifts where the flight lands.
      mapRef.current.resize();
      if (prefersReducedMotion()) {
        mapRef.current.jumpTo({ center, zoom: 17.5 });
      } else {
        mapRef.current.flyTo({ center, zoom: 17.5, speed: 1.6, essential: true });
      }
    }
  }, [center]);

  useEffect(() => {
    markerRef.current?.remove();
    markerRef.current = null;
    if (!lot) return;
    let cancelled = false;
    (async () => {
      const ml = await loadMapLibre();
      // The map is created asynchronously; wait for it.
      for (let i = 0; !mapRef.current && i < 50 && !cancelled; i++)
        await new Promise((r) => setTimeout(r, 100));
      if (cancelled || !mapRef.current) return;
      const el = document.createElement("div");
      el.className = "lot-pin";
      el.setAttribute("aria-hidden", "true");
      markerRef.current = new ml.Marker({ element: el })
        .setLngLat(lot)
        .addTo(mapRef.current);
    })();
    return () => {
      cancelled = true;
      markerRef.current?.remove();
      markerRef.current = null;
    };
  }, [lot]);

  useEffect(() => {
    if (mapRef.current && readyRef.current) {
      syncOverlays(mapRef.current, overlays, shown.current, overlayAttribution, sepia);
      if (overlays.some((o) => o.opacity > 0))
        latest.current.onOverlayStatus?.("loading");
    }
  }, [overlays, overlayAttribution, sepia]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !readyRef.current) return;
    const src = map.getSource(PINS);
    if (src && "setData" in src)
      (src as { setData: (d: unknown) => void }).setData(pinsGeoJson(pins));
  }, [pins]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !readyRef.current) return;
    const src = map.getSource(SWEEP);
    if (src && "setData" in src)
      (src as { setData: (d: unknown) => void }).setData(sweepGeoJson(sweepPoints));
  }, [sweepPoints]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !readyRef.current) return;
    const src = map.getSource(GHOSTS);
    if (src && "setData" in src)
      (src as { setData: (d: unknown) => void }).setData(ghosts ?? EMPTY);
    for (const id of GHOST_LAYERS)
      if (map.getLayer(id))
        map.setLayoutProperty(id, "visibility", ghosts ? "visible" : "none");
    const pitch = ghosts ? 60 : 0;
    if (map.getPitch() !== pitch) {
      if (prefersReducedMotion()) map.jumpTo({ pitch });
      else map.easeTo({ pitch, duration: 800 });
    }
    // Slow pulse on hazard buildings; none under reduced motion.
    if (!ghosts || prefersReducedMotion()) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      if (map.getLayer("ghosts-hazard"))
        map.setPaintProperty(
          "ghosts-hazard",
          "fill-extrusion-opacity",
          0.6 + 0.25 * Math.sin(((t - t0) / 1600) * Math.PI),
        );
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [ghosts]);

  return (
    <div
      ref={container}
      className={className ?? "h-full w-full"}
      role="region"
      aria-label="Map of the address, with historic map overlays"
      data-testid="map"
    />
  );
}

function attributionHtml(attribution?: string) {
  return attribution === "OldInsuranceMaps; LOC"
    ? '<a href="https://oldinsurancemaps.net">OldInsuranceMaps</a>; <a href="https://loc.gov/collections/sanborn-maps">LOC</a>'
    : attribution;
}

function syncOverlays(
  map: MlMap,
  overlays: Overlay[],
  shown: Set<string>,
  attribution: string | undefined,
  sepia: boolean,
) {
  const wanted = new Set(overlays.map((o) => o.id));
  for (const id of shown) {
    if (!wanted.has(id)) {
      if (map.getLayer(id)) map.removeLayer(id);
      if (map.getSource(id)) map.removeSource(id);
      shown.delete(id);
    }
  }
  const fade = prefersReducedMotion() ? 0 : 400;
  for (const o of overlays) {
    if (!shown.has(o.id)) {
      registerMaskedSheet(o.id, o.tileUrl, o.mask);
      map.addSource(o.id, {
        type: "raster",
        tiles: [maskedTileUrl(o.id)],
        tileSize: 512,
        bounds: o.bounds,
        minzoom: 10,
        maxzoom: 21,
        attribution: attributionHtml(attribution),
      });
      map.addLayer(
        {
          id: o.id,
          type: "raster",
          source: o.id,
          paint: {
            "raster-opacity": 0,
            "raster-opacity-transition": { duration: fade, delay: 0 },
            "raster-fade-duration": fade,
          },
        },
        map.getLayer(GHOST_LAYERS[0])
          ? GHOST_LAYERS[0]
          : map.getLayer(PINS)
            ? PINS
            : undefined,
      );
      shown.add(o.id);
    }
    map.setPaintProperty(o.id, "raster-opacity", o.opacity);
    map.setPaintProperty(o.id, "raster-saturation", sepia ? -0.35 : 0);
    map.setPaintProperty(o.id, "raster-hue-rotate", sepia ? -8 : 0);
    map.setPaintProperty(o.id, "raster-contrast", sepia ? 0.05 : 0);
  }
}

function pinsGeoJson(pins: Pin[]) {
  return {
    type: "FeatureCollection" as const,
    features: pins.map((p) => ({
      type: "Feature" as const,
      id: p.id,
      properties: { label: p.label },
      geometry: { type: "Point" as const, coordinates: [p.lon, p.lat] },
    })),
  };
}

function sweepGeoJson(points: SweepPoint[]) {
  return {
    type: "FeatureCollection" as const,
    features: points.map((p) => ({
      type: "Feature" as const,
      properties: { id: p.id, score: p.score ?? -1 },
      geometry: { type: "Point" as const, coordinates: [p.lon, p.lat] },
    })),
  };
}
