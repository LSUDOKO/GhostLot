"use client";

import { useId } from "react";
import { TimeSlider } from "./TimeSlider";
import type { SheetSummary } from "./GhostLotApp";

export type CompareMode = "overlay" | "swipe";

type Props = {
  years: number[];
  year: number;
  onYear: (y: number) => void;
  opacity: number;
  onOpacity: (o: number) => void;
  mode: CompareMode;
  onMode: (m: CompareMode) => void;
  sepia: boolean;
  onSepia: (s: boolean) => void;
  shownSheets: SheetSummary[];
  tilesLoading: boolean;
  /** F6: number of readable buildings for the shown year; null when there is no reading. */
  ghostCount: number | null;
  ghosts3d: boolean;
  onGhosts3d: (on: boolean) => void;
  onFlyThrough: () => void;
  reducedMotion: boolean;
};

export function OverlayControls(p: Props) {
  const opacityId = useId();
  const sepiaId = useId();
  const errors = p.shownSheets
    .map((s) => s.alignmentErrorMeters)
    .filter((e): e is number => e !== null);
  const maxErr = errors.length ? Math.max(...errors) : null;
  return (
    <section
      aria-labelledby="overlay-h"
      className="flex flex-col gap-4 rounded border border-zinc-700 p-4"
    >
      <h2 id="overlay-h" className="text-lg font-semibold text-zinc-100">
        Old map
      </h2>
      <TimeSlider years={p.years} value={p.year} onChange={p.onYear} />
      <p role="status" className="text-sm text-amber-100">
        Showing the {p.year} map ({p.shownSheets.length}{" "}
        {p.shownSheets.length === 1 ? "sheet" : "sheets"} nearby).
        {p.tilesLoading && " Loading map tiles from OldInsuranceMaps..."}
      </p>

      <div className="flex flex-col gap-1">
        <label htmlFor={opacityId} className="text-sm font-medium text-zinc-200">
          Old map opacity: {Math.round(p.opacity * 100)}%
        </label>
        <input
          id={opacityId}
          type="range"
          min={0}
          max={100}
          step={5}
          value={Math.round(p.opacity * 100)}
          onChange={(e) => p.onOpacity(Number(e.target.value) / 100)}
          className="w-full accent-amber-300 focus:outline-2 focus:outline-offset-4 focus:outline-amber-300"
        />
      </div>

      <fieldset className="flex flex-col gap-1">
        <legend className="text-sm font-medium text-zinc-200">View</legend>
        <div className="flex gap-4 text-sm text-zinc-100">
          {(
            [
              ["overlay", "Overlay"],
              ["swipe", "Swipe compare"],
            ] as const
          ).map(([m, label]) => (
            <label key={m} className="flex items-center gap-2">
              <input
                type="radio"
                name="compare-mode"
                value={m}
                checked={p.mode === m}
                onChange={() => p.onMode(m)}
                className="accent-amber-300 focus:outline-2 focus:outline-offset-2 focus:outline-amber-300"
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex items-center gap-2 text-sm text-zinc-100">
        <input
          id={sepiaId}
          type="checkbox"
          checked={p.sepia}
          onChange={(e) => p.onSepia(e.target.checked)}
          className="accent-amber-300 focus:outline-2 focus:outline-offset-2 focus:outline-amber-300"
        />
        <label htmlFor={sepiaId}>
          Sepia tint (turn off to see the true legend colours)
        </label>
      </div>

      <p className="text-sm text-zinc-300">
        {maxErr === null
          ? "Alignment error: not enough control points to estimate it for these sheets."
          : `Estimated alignment error: up to ${maxErr.toFixed(1)} m.`}{" "}
        This is an estimate from OldInsuranceMaps control points. Old maps can be off by
        more, so treat positions as approximate.
      </p>

      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-medium text-zinc-200">3D ghost buildings</legend>
        <label className="flex items-center gap-2 text-sm text-zinc-100">
          <input
            type="checkbox"
            checked={p.ghosts3d}
            disabled={!p.ghostCount}
            onChange={(e) => p.onGhosts3d(e.target.checked)}
            className="accent-amber-300 focus:outline-2 focus:outline-offset-2 focus:outline-amber-300"
          />
          Show the {p.year} buildings in 3D
        </label>
        <p className="text-sm text-zinc-300">
          {p.ghostCount === null
            ? "Needs the map reading, which is not available here."
            : p.ghostCount === 0
              ? `No labelled buildings were read on the ${p.year} map.`
              : `${p.ghostCount} buildings read from the ${p.year} map. Height = stories x 3.5 m; hazards glow red. Select one for its evidence.`}
        </p>
        {p.ghosts3d && (
          <button
            type="button"
            onClick={p.onFlyThrough}
            disabled={p.reducedMotion}
            className="self-start rounded border border-amber-300 px-3 py-1 text-sm text-amber-100 hover:bg-zinc-800 focus:outline-2 focus:outline-offset-2 focus:outline-amber-300 disabled:opacity-60"
          >
            {p.reducedMotion ? "Fly-through off (reduced motion)" : "Fly-through"}
          </button>
        )}
      </fieldset>

      <details className="text-sm text-zinc-300">
        <summary className="cursor-pointer text-zinc-100 focus:outline-2 focus:outline-offset-2 focus:outline-amber-300">
          Sources for the {p.year} map
        </summary>
        <ul className="mt-2 flex flex-col gap-1">
          {p.shownSheets.map((s) => (
            <li key={s.id}>
              {s.title}:{" "}
              <a
                className="text-amber-200 underline underline-offset-2 hover:text-amber-100"
                href={s.sourceUrl}
                target="_blank"
                rel="noreferrer"
              >
                OIM layer
              </a>{" "}
              ·{" "}
              <a
                className="text-amber-200 underline underline-offset-2 hover:text-amber-100"
                href={s.locItemUrl}
                target="_blank"
                rel="noreferrer"
              >
                LoC item
              </a>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
