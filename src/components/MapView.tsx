"use client";

import { useEffect, useRef } from "react";
import type { Map as MlMap } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { LonLat } from "@/core/geo";

export type Overlay = {
  id: string;
  tileUrl: string;
  bounds: [number, number, number, number];
  opacity: number;
};

type Props = {
  center: LonLat | null;
  overlays?: Overlay[];
  /** Index attribution shown when overlays are visible. */
  overlayAttribution?: string;
  onMapReady?: (map: MlMap) => void;
  className?: string;
};

const BASEMAP_STYLE = "https://tiles.openfreemap.org/styles/dark";
const DEFAULT_CENTER: LonLat = [-82.9988, 39.9612]; // Columbus, OH (launch city)

/** MapLibre map: OpenFreeMap basemap plus georeferenced Sanborn raster overlays. */
export function MapView({
  center,
  overlays = [],
  overlayAttribution,
  onMapReady,
  className,
}: Props) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const readyRef = useRef(false);
  const shown = useRef(new Set<string>());
  const pending = useRef<{ center: LonLat | null; overlays: Overlay[] }>({
    center,
    overlays,
  });

  useEffect(() => {
    pending.current = { center, overlays };
  }, [center, overlays]);

  useEffect(() => {
    const shownSet = shown.current;
    let cancelled = false;
    (async () => {
      const ml = await import("maplibre-gl");
      if (cancelled || !container.current) return;
      const map = new ml.Map({
        container: container.current,
        style: BASEMAP_STYLE,
        center: pending.current.center ?? DEFAULT_CENTER,
        zoom: pending.current.center ? 17 : 13,
        attributionControl: false,
      });
      map.addControl(new ml.NavigationControl({ visualizePitch: true }), "top-right");
      map.addControl(new ml.AttributionControl({ compact: false }), "bottom-right");
      mapRef.current = map;
      map.on("load", () => {
        readyRef.current = true;
        syncOverlays(map, pending.current.overlays, shownSet, overlayAttribution);
        onMapReady?.(map);
      });
    })();
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      readyRef.current = false;
      shownSet.clear();
    };
    // The map is created once; props are synced by the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (center && mapRef.current) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduce) {
        mapRef.current.jumpTo({ center, zoom: 17.5 });
      } else {
        mapRef.current.flyTo({ center, zoom: 17.5, speed: 1.6, essential: true });
      }
    }
  }, [center]);

  useEffect(() => {
    if (mapRef.current && readyRef.current) {
      syncOverlays(mapRef.current, overlays, shown.current, overlayAttribution);
    }
  }, [overlays, overlayAttribution]);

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

function syncOverlays(
  map: MlMap,
  overlays: Overlay[],
  shown: Set<string>,
  attribution?: string,
) {
  const wanted = new Set(overlays.map((o) => o.id));
  for (const id of shown) {
    if (!wanted.has(id)) {
      if (map.getLayer(id)) map.removeLayer(id);
      if (map.getSource(id)) map.removeSource(id);
      shown.delete(id);
    }
  }
  for (const o of overlays) {
    if (!shown.has(o.id)) {
      map.addSource(o.id, {
        type: "raster",
        tiles: [o.tileUrl],
        tileSize: 512,
        bounds: o.bounds,
        minzoom: 10,
        maxzoom: 21,
        attribution:
          attribution === "OldInsuranceMaps; LOC"
            ? '<a href="https://oldinsurancemaps.net">OldInsuranceMaps</a>; <a href="https://loc.gov/collections/sanborn-maps">LOC</a>'
            : attribution,
      });
      map.addLayer({
        id: o.id,
        type: "raster",
        source: o.id,
        paint: {
          "raster-opacity": 0,
          "raster-opacity-transition": {
            duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches
              ? 0
              : 400,
            delay: 0,
          },
        },
      });
      shown.add(o.id);
    }
    map.setPaintProperty(o.id, "raster-opacity", o.opacity);
  }
}
