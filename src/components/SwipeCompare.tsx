"use client";

import { useEffect, useRef } from "react";
import type { Map as MlMap } from "maplibre-gl";
import { BASEMAP_STYLE } from "./MapView";
import { loadMapLibre } from "./maplibre";

type Props = {
  /** The main map (with overlays). The compare map follows it. */
  main: MlMap;
  /** Divider position, 0..100 % from the left. */
  position: number;
  onPositionChange: (p: number) => void;
  oldLabel: string;
};

/**
 * Swipe compare: a non-interactive copy of today's basemap, clipped to the
 * left of the divider and kept in sync with the main map. Left = today,
 * right = the old map shown on the main map.
 */
export function SwipeCompare({ main, position, onPositionChange, oldLabel }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  useEffect(() => {
    let cancelled = false;
    let today: MlMap | null = null;
    const sync = () =>
      today?.jumpTo({
        center: main.getCenter(),
        zoom: main.getZoom(),
        bearing: main.getBearing(),
        pitch: main.getPitch(),
      });
    (async () => {
      const ml = await loadMapLibre();
      if (cancelled || !container.current) return;
      today = new ml.Map({
        container: container.current,
        style: BASEMAP_STYLE,
        center: main.getCenter(),
        zoom: main.getZoom(),
        bearing: main.getBearing(),
        pitch: main.getPitch(),
        interactive: false,
        attributionControl: false,
      });
      main.on("move", sync);
    })();
    return () => {
      cancelled = true;
      main.off("move", sync);
      today?.remove();
    };
  }, [main]);

  const fromPointer = (clientX: number) => {
    const r = wrapper.current?.getBoundingClientRect();
    if (!r || r.width === 0) return;
    onPositionChange(Math.min(100, Math.max(0, ((clientX - r.left) / r.width) * 100)));
  };

  return (
    <div ref={wrapper} className="pointer-events-none absolute inset-0">
      {/* MapLibre sets position: relative on its container, so the map gets
          its own full-size child inside the clipped absolute wrapper. */}
      <div
        className="absolute inset-0"
        style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
        aria-hidden="true"
      >
        <div ref={container} className="h-full w-full" />
      </div>
      <span className="absolute top-2 left-2 rounded bg-zinc-950/80 px-2 py-1 text-xs text-zinc-100">
        Today
      </span>
      <span className="absolute top-2 right-14 rounded bg-zinc-950/80 px-2 py-1 text-xs text-amber-100">
        {oldLabel}
      </span>
      <div
        role="slider"
        tabIndex={0}
        aria-label="Swipe divider: today on the left, old map on the right"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(position)}
        aria-valuetext={`${Math.round(position)} percent today`}
        className="pointer-events-auto absolute top-0 bottom-0 w-6 -translate-x-1/2 cursor-ew-resize touch-none rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
        style={{ left: `${position}%` }}
        onPointerDown={(e) => {
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => dragging.current && fromPointer(e.clientX)}
        onPointerUp={() => (dragging.current = false)}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 10 : 2;
          const next =
            e.key === "ArrowLeft"
              ? position - step
              : e.key === "ArrowRight"
                ? position + step
                : e.key === "Home"
                  ? 0
                  : e.key === "End"
                    ? 100
                    : null;
          if (next !== null) {
            e.preventDefault();
            onPositionChange(Math.min(100, Math.max(0, next)));
          }
        }}
      >
        <span className="absolute top-0 bottom-0 left-1/2 w-0.5 -translate-x-1/2 bg-amber-200 shadow-[0_0_8px_rgba(253,230,138,0.8)]" />
        <span className="absolute top-1/2 left-1/2 h-8 w-4 -translate-x-1/2 -translate-y-1/2 rounded bg-amber-200" />
      </div>
    </div>
  );
}
