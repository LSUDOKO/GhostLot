"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import type { Map as MlMap } from "maplibre-gl";
import { DISCLAIMER } from "@/core/disclaimer";
import type { LonLat } from "@/core/geo";
import { AddressSearch } from "./AddressSearch";
import { MapView, type Overlay, type Pin, type SweepPoint } from "./MapView";
import { OverlayControls, type CompareMode } from "./OverlayControls";
import { SwipeCompare } from "./SwipeCompare";
import { HistoryPanel, type HistoryResponse } from "./HistoryPanel";
import { ScoreCard } from "./ScoreCard";
import { groupHazards, hauntingScore } from "@/core/score";
import { readingOutcome } from "@/core/readiness";
import { matchHazardsToEpa } from "@/core/epa";
import { EpaPanel, type EpaResponse } from "./EpaPanel";
import { GhostCard } from "./GhostCard";
import { SweepPanel, type SweepResponse } from "./SweepPanel";
import { CaretakerPanel } from "./CaretakerPanel";
import { XrPanel } from "./XrPanel";
import { ghostBuildings } from "@/core/extrude";
import { prefersReducedMotion } from "./MapView";

export type SheetSummary = {
  id: string;
  volumeId: string;
  title: string;
  year: number;
  page: string;
  bounds: [number, number, number, number];
  tileUrl: string;
  sourceUrl: string;
  locItemUrl: string;
  alignmentErrorMeters: number | null;
  mask: [number, number][] | null;
};

export type SheetsResponse = {
  matchedAddress: string | null;
  point: LonLat;
  editions: number[];
  sheets: SheetSummary[];
  overlaySheets: SheetSummary[];
  nearest: { center: LonLat; distanceMeters: number } | null;
  attribution: string;
};

type Lookup =
  | { state: "idle" }
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "done"; data: SheetsResponse };

async function fetchSheets(query: string): Promise<SheetsResponse> {
  const res = await fetch(`/api/v1/sheets?${query}`);
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 503)
      throw new Error("Address search is unavailable right now. Try again in a minute.");
    throw new Error(body?.message ?? "Something went wrong.");
  }
  return body as SheetsResponse;
}

export function GhostLotApp() {
  const [lookup, setLookup] = useState<Lookup>({ state: "idle" });
  const [center, setCenter] = useState<LonLat | null>(null);
  const [year, setYear] = useState<number | null>(null);
  const [opacity, setOpacity] = useState(0.85);
  const [mode, setMode] = useState<CompareMode>("overlay");
  const [swipe, setSwipe] = useState(50);
  const [sepia, setSepia] = useState(true);
  const [map, setMap] = useState<MlMap | null>(null);
  const [tiles, setTiles] = useState<"loading" | "loaded">("loaded");
  const [history, setHistory] = useState<HistoryResponse | null>(null);
  const [epa, setEpa] = useState<EpaResponse | "unavailable" | null>(null);
  const [ghosts3d, setGhosts3d] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [sweepResult, setSweepResult] = useState<SweepResponse | null>(null);
  const sweepPoints: SweepPoint[] = useMemo(
    () =>
      (sweepResult?.rows ?? []).map((r) => ({
        id: r.place.id,
        lon: r.place.lon,
        lat: r.place.lat,
        score: r.score,
      })),
    [sweepResult],
  );

  // Only the latest search may update the page (a slow earlier one is ignored).
  const latestRun = useRef(0);
  const run = useCallback(async (query: string) => {
    const id = ++latestRun.current;
    setLookup({ state: "loading" });
    try {
      const data = await fetchSheets(query);
      if (id !== latestRun.current) return;
      setLookup({ state: "done", data });
      setCenter(data.point);
      setYear(data.editions.at(-1) ?? null);
      setHistory(null);
      setEpa(null);
      setGhosts3d(false);
      setSelected(null);
    } catch (e) {
      if (id !== latestRun.current) return;
      setLookup({
        state: "error",
        message: e instanceof Error ? e.message : "Something went wrong.",
      });
    }
  }, []);

  const data = lookup.state === "done" ? lookup.data : null;
  const shownYear = data && year !== null && data.editions.includes(year) ? year : null;
  const overlays: Overlay[] = useMemo(
    () =>
      (data?.overlaySheets ?? []).map((s) => ({
        id: s.id,
        tileUrl: s.tileUrl,
        bounds: s.bounds,
        mask: s.mask,
        opacity: s.year === shownYear ? (mode === "swipe" ? 1 : opacity) : 0,
      })),
    [data, shownYear, opacity, mode],
  );
  const epaRecords = useMemo(
    () => (epa && epa !== "unavailable" ? epa.records : []),
    [epa],
  );
  const pins: Pin[] = useMemo(
    () =>
      epaRecords
        .filter((r) => !r.locationApproximate)
        .map((r) => ({ id: r.id, lon: r.lon, lat: r.lat, label: r.name })),
    [epaRecords],
  );
  const outcome = history
    ? readingOutcome(
        history.aiConfigured,
        history.sheets.map((s) => s.status),
      )
    : null;
  const score =
    history && outcome?.canScore
      ? hauntingScore(matchHazardsToEpa(groupHazards(history.uses), epaRecords))
      : null;
  const scoreNote = outcome?.partial
    ? `${outcome.failedSheets} map ${outcome.failedSheets === 1 ? "sheet" : "sheets"} could not be read; the score uses the others.`
    : null;
  const epaNote =
    epa === null
      ? "Still checking EPA records; an EPA match can raise the score."
      : epa === "unavailable"
        ? "EPA records: unavailable. The score uses the map readings only."
        : epa && epa.sources.some((s) => s.status !== "ok")
          ? "Some EPA sources are unavailable or incomplete; matches from them may be missing."
          : null;
  const shownSheets = (data?.overlaySheets ?? []).filter((s) => s.year === shownYear);
  const yearUses = useMemo(
    () =>
      history?.aiConfigured ? history.uses.filter((u) => u.year === shownYear) : null,
    [history, shownYear],
  );
  const ghosts = useMemo(
    () => (ghosts3d && yearUses?.length ? ghostBuildings(yearUses) : null),
    [ghosts3d, yearUses],
  );
  const selectedUse = selected !== null && yearUses ? (yearUses[selected] ?? null) : null;
  const flyThrough = useCallback(() => {
    if (!map || prefersReducedMotion()) return;
    map.easeTo({
      bearing: map.getBearing() + 180,
      pitch: 60,
      duration: 12_000,
      essential: false,
    });
  }, [map]);

  return (
    <div className="flex min-h-screen flex-col lg:h-screen lg:flex-row">
      <aside className="flex w-full flex-col gap-6 overflow-y-auto border-zinc-800 p-6 lg:w-[26rem] lg:border-r">
        <header>
          <h1 className="text-3xl font-semibold tracking-tight text-zinc-50">GhostLot</h1>
          <p className="text-zinc-300">What lies beneath your address.</p>
        </header>

        <AddressSearch
          busy={lookup.state === "loading"}
          error={lookup.state === "error" ? lookup.message : null}
          onSubmit={(address) => run(`address=${encodeURIComponent(address)}`)}
        />

        {data && (
          <Coverage data={data} onGoNearest={(p) => run(`lat=${p[1]}&lon=${p[0]}`)} />
        )}
        {data && shownYear !== null && (
          <OverlayControls
            years={data.editions}
            year={shownYear}
            onYear={(y) => {
              setYear(y);
              setSelected(null);
            }}
            opacity={opacity}
            onOpacity={setOpacity}
            mode={mode}
            onMode={setMode}
            sepia={sepia}
            onSepia={setSepia}
            shownSheets={shownSheets}
            tilesLoading={tiles === "loading"}
            ghostCount={yearUses ? yearUses.length : null}
            ghosts3d={ghosts3d}
            onGhosts3d={(on) => {
              setGhosts3d(on);
              setSelected(null);
            }}
            onFlyThrough={flyThrough}
            reducedMotion={typeof window !== "undefined" && prefersReducedMotion()}
          />
        )}
        {data && data.sheets.length > 0 && (
          <ScoreCard
            result={score}
            state={stateOf(data.matchedAddress)}
            epaNote={epaNote}
            why={history ? (outcome?.why ?? null) : "Reading the map sheets???"}
            note={scoreNote}
          />
        )}
        {data && data.sheets.length > 0 && history && epa !== null && (
          <CaretakerPanel
            key={`caretaker-${data.point.join(",")}`}
            input={{
              editions: data.editions,
              aiConfigured: history.aiConfigured,
              sheetsRead: outcome?.readSheets ?? 0,
              sheetsFailed: outcome?.failedSheets ?? 0,
              epaPartial:
                epa !== "unavailable" && epa.sources.some((s) => s.status !== "ok"),
              uses: history.uses,
              epa: epa === "unavailable" ? null : epa.records,
              score: score && { score: score.score, level: score.level },
            }}
          />
        )}
        {data && shownYear !== null && (
          <XrPanel
            uses={yearUses}
            year={shownYear}
            lot={data.point}
            onFallback3d={() => {
              setGhosts3d(true);
              setSelected(null);
            }}
          />
        )}
        {data && data.sheets.length > 0 && (
          <HistoryPanel
            key={`history-${data.point.join(",")}`}
            point={data.point}
            onHistory={setHistory}
          />
        )}
        {data && data.sheets.length > 0 && (
          <EpaPanel
            key={`epa-${data.point.join(",")}`}
            point={data.point}
            onEpa={setEpa}
          />
        )}

        <SweepPanel map={map} onResult={setSweepResult} />

        <p
          role="note"
          className="rounded border border-zinc-700 p-3 text-sm text-zinc-300"
        >
          {DISCLAIMER}
        </p>

        <p className="text-xs text-zinc-400">
          Coverage today: Columbus, Ohio (Sanborn editions 1891, 1921, 1922). Maps from
          the Library of Congress, georeferenced by OldInsuranceMaps.net volunteers.
        </p>
      </aside>
      <main className="relative h-[60vh] flex-1 lg:h-auto">
        <MapView
          center={center}
          overlays={overlays}
          overlayAttribution={data?.attribution}
          sepia={sepia}
          onMapReady={setMap}
          onOverlayStatus={setTiles}
          pins={pins}
          ghosts={ghosts}
          onGhostClick={setSelected}
          sweepPoints={sweepPoints}
        />
        {shownYear !== null && (
          <div
            key={shownYear}
            aria-hidden="true"
            className="ghost-fog pointer-events-none absolute inset-0"
          />
        )}
        {ghosts && selectedUse && (
          <GhostCard use={selectedUse} onClose={() => setSelected(null)} />
        )}
        {map && mode === "swipe" && shownYear !== null && (
          <SwipeCompare
            main={map}
            position={swipe}
            onPositionChange={setSwipe}
            oldLabel={String(shownYear)}
          />
        )}
      </main>
    </div>
  );
}

function Coverage({
  data,
  onGoNearest,
}: {
  data: SheetsResponse;
  onGoNearest: (p: LonLat) => void;
}) {
  if (data.sheets.length === 0) {
    return (
      <section
        aria-labelledby="coverage-h"
        className="rounded border border-zinc-700 p-4"
      >
        <h2 id="coverage-h" className="text-lg font-semibold text-zinc-100">
          No ghosts on record here (yet)
        </h2>
        {data.matchedAddress && (
          <p className="text-sm text-zinc-300">{data.matchedAddress}</p>
        )}
        <p className="mt-2 text-sm text-zinc-300">
          No georeferenced Sanborn sheet from 1930 or earlier covers this point.
        </p>
        {data.nearest && (
          <button
            type="button"
            onClick={() => onGoNearest(data.nearest!.center)}
            className="mt-3 text-sm text-emerald-300 underline underline-offset-2 hover:text-emerald-200"
          >
            Go to the nearest covered area ({formatKm(data.nearest.distanceMeters)} away)
          </button>
        )}
      </section>
    );
  }
  return (
    <section aria-labelledby="coverage-h" className="rounded border border-zinc-700 p-4">
      <h2 id="coverage-h" className="text-lg font-semibold text-zinc-100">
        Historic maps found
      </h2>
      {data.matchedAddress && (
        <p className="text-sm text-zinc-300">{data.matchedAddress}</p>
      )}
      <p className="mt-2 text-sm text-zinc-300">Sanborn editions covering this lot:</p>
      <ul aria-label="Edition years" className="mt-1 flex flex-wrap gap-2">
        {data.editions.map((y) => (
          <li key={y} className="rounded bg-zinc-800 px-2 py-1 font-mono text-zinc-100">
            {y}
          </li>
        ))}
      </ul>
    </section>
  );
}

function formatKm(m: number) {
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`;
}

/** Two-letter state from a Census matched address ("1 S HIGH ST, COLUMBUS, OH, 43215"). */
function stateOf(matched: string | null): string | null {
  const m = matched?.match(/,\s*([A-Z]{2}),\s*\d{5}/);
  return m ? m[1] : null;
}
