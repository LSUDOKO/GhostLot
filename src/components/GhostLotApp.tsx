"use client";

import Image from "next/image";
import { useCallback, useMemo, useRef, useState } from "react";
import { Logo } from "./Logo";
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
import { matchHazardsToEpa, withinRadius } from "@/core/epa";
import { buildLotReport } from "@/core/report";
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

export function GhostLotApp({ coverage }: { coverage: string }) {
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

  const searchBusy = lookup.state === "loading";
  const searchError = lookup.state === "error" ? lookup.message : null;
  const onAddress = (address: string) => run(`address=${encodeURIComponent(address)}`);
  const covered = !!data && data.sheets.length > 0;

  return (
    <div className="relative flex min-h-screen flex-col lg:h-screen lg:flex-row lg:overflow-hidden">
      {!data && (
        <Landing
          busy={searchBusy}
          error={searchError}
          onAddress={onAddress}
          coverage={coverage}
        />
      )}
      {data && (
        <aside className="flex w-full flex-col gap-5 border-zinc-800 bg-zinc-950 px-5 pb-8 lg:w-[28rem] lg:overflow-y-auto lg:border-r">
          <header className="sticky top-0 z-10 -mx-5 flex flex-col gap-3 border-b border-zinc-800 bg-zinc-950/95 px-5 pt-5 pb-3 backdrop-blur">
            <div className="flex items-center gap-2">
              <Logo className="h-8 w-8" />
              <h1 className="font-display text-3xl leading-none text-zinc-50">
                GhostLot
              </h1>
              <span className="ml-auto hidden text-xs text-zinc-400 sm:block">
                What lies beneath your address
              </span>
            </div>
            <AddressSearch busy={searchBusy} error={searchError} onSubmit={onAddress} />
            {covered && (
              <nav
                aria-label="Sections"
                className="-mx-1 -mb-1 flex gap-0.5 overflow-x-auto text-sm [scrollbar-width:none]"
              >
                {(
                  [
                    ["#verdict", "Verdict"],
                    ["#then", "Then"],
                    ["#evidence", "Evidence"],
                    ["#now", "Now"],
                    ["#tour", "Tour"],
                    ["#lens", "AR / VR"],
                    ["#sweep", "Sweep"],
                  ] as const
                ).map(([href, label]) => (
                  <a
                    key={href}
                    href={href}
                    className="shrink-0 rounded-full px-2.5 py-1 text-zinc-300 transition hover:bg-zinc-800 hover:text-amber-100 focus:outline-2 focus:outline-amber-300"
                  >
                    {label}
                  </a>
                ))}
              </nav>
            )}
          </header>

          <Coverage data={data} onGoNearest={(p) => run(`lat=${p[1]}&lon=${p[0]}`)} />
          {covered && (
            <ScoreCard
              result={score}
              state={stateOf(data.matchedAddress)}
              epaNote={epaNote}
              why={history ? (outcome?.why ?? null) : "Reading the map sheets…"}
              note={scoreNote}
              report={() => ({
                html: buildLotReport({
                  address: data.matchedAddress ?? `${data.point[1]}, ${data.point[0]}`,
                  editions: data.editions,
                  score,
                  epa: withinRadius(epaRecords, data.point, 400),
                  generatedAt: new Date(),
                }),
                filename: "ghostlot-lot-history-report.html",
              })}
            />
          )}
          {shownYear !== null && (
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
          {covered && (
            <HistoryPanel
              key={`history-${data.point.join(",")}`}
              point={data.point}
              onHistory={setHistory}
            />
          )}
          {covered && (
            <EpaPanel
              key={`epa-${data.point.join(",")}`}
              point={data.point}
              onEpa={setEpa}
            />
          )}
          {covered && history && epa !== null && (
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
          {shownYear !== null && (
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

          <SweepPanel map={map} onResult={setSweepResult} />

          <footer className="flex flex-col gap-3 border-t border-zinc-800 pt-5">
            <p
              role="note"
              className="rounded-lg border border-zinc-700 bg-zinc-900/60 p-3 text-sm text-zinc-300"
            >
              {DISCLAIMER}
            </p>
            <p className="text-xs text-zinc-400">{coverage}</p>
          </footer>
        </aside>
      )}
      <main className="relative order-first h-[58vh] flex-none lg:order-none lg:h-auto lg:flex-1">
        <MapView
          center={center}
          lot={data?.point ?? null}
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
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 shadow-[inset_0_0_140px_30px_rgba(20,17,15,0.85)]"
        />
        {shownYear !== null && mode === "overlay" && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-4 left-4 rounded-xl border border-amber-300/30 bg-zinc-950/80 px-4 py-2 backdrop-blur"
          >
            <p className="eyebrow">The block in</p>
            <p
              key={shownYear}
              className="rise font-display text-5xl leading-none text-zinc-50"
            >
              {shownYear}
            </p>
          </div>
        )}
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

const EXAMPLES = [
  { label: "High & Broad", address: "1 S High St, Columbus, OH 43215" },
  { label: "50 W Broad St", address: "50 W Broad St, Columbus, OH 43215" },
  { label: "200 N High St", address: "200 N High St, Columbus, OH 43215" },
];

/** First screen: the search over a painted 1920s street, with fog. */
function Landing({
  busy,
  error,
  onAddress,
  coverage,
}: {
  busy: boolean;
  error: string | null;
  onAddress: (address: string) => void;
  coverage: string;
}) {
  return (
    <section
      aria-labelledby="landing-h"
      className="fixed inset-0 z-40 overflow-x-hidden overflow-y-auto bg-zinc-950"
    >
      {/* AI-generated atmosphere art, not a real place or a map record. */}
      <Image
        src="/art/hero-1920-street.webp"
        alt=""
        fill
        priority
        sizes="100vw"
        className="object-cover object-[70%_50%]"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-r from-zinc-950 via-zinc-950/85 to-zinc-950/10"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-transparent to-zinc-950/40"
      />
      <div
        aria-hidden="true"
        className="fog-drift pointer-events-none absolute inset-x-[-10%] bottom-0 h-1/2 bg-[radial-gradient(ellipse_at_30%_80%,rgba(239,230,210,0.14),transparent_60%),radial-gradient(ellipse_at_75%_70%,rgba(239,230,210,0.1),transparent_55%)]"
      />

      <div className="relative mx-auto flex min-h-full max-w-6xl flex-col px-6 py-8 sm:px-10">
        <div className="flex items-center gap-2 text-zinc-200">
          <Logo className="h-8 w-8" />
          <span className="eyebrow text-zinc-300">Environmental history screening</span>
        </div>

        <div className="rise flex max-w-2xl flex-1 flex-col justify-center gap-6 py-12">
          <p className="eyebrow">Library of Congress fire-insurance maps, 1891–1930</p>
          <h1
            id="landing-h"
            className="font-display text-7xl leading-[0.9] text-zinc-50 sm:text-8xl"
          >
            GhostLot
          </h1>
          <p className="font-display text-3xl text-zinc-200 italic sm:text-4xl">
            What lies beneath your address.
          </p>
          <p className="max-w-xl text-lg text-zinc-300">
            Type a US address and travel back a century. See the old map of your block,
            what businesses stood there, the EPA records nearby, and a Haunting Score with
            the evidence for every point.
          </p>
          <div className="max-w-xl">
            <AddressSearch
              hero
              busy={busy}
              error={error}
              onSubmit={onAddress}
              examples={EXAMPLES}
            />
          </div>
          <a href="/vr" className="btn-ghost self-start text-sm">
            Or walk an old city in VR
          </a>
        </div>

        <dl className="grid gap-3 pb-6 sm:grid-cols-3">
          {(
            [
              [
                "Then",
                "The Sanborn map of your block, read sheet by sheet: gas tanks, dry cleaners, paint works.",
              ],
              [
                "Now",
                "EPA tank, hazardous-waste, brownfield and Superfund records within 250 m.",
              ],
              [
                "Verdict",
                "A 0–100 Haunting Score where every point links to the map crop it came from.",
              ],
            ] as const
          ).map(([t, d]) => (
            <div
              key={t}
              className="rounded-xl border border-zinc-700/80 bg-zinc-950/70 p-4 backdrop-blur"
            >
              <dt className="font-display text-2xl text-amber-100">{t}</dt>
              <dd className="mt-1 text-sm text-zinc-300">{d}</dd>
            </div>
          ))}
        </dl>

        <footer className="flex flex-col gap-2 border-t border-zinc-800/80 pt-4 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p role="note" className="text-zinc-200">
            {DISCLAIMER}
          </p>
          <p className="text-xs text-zinc-400 sm:max-w-md sm:text-right">{coverage}</p>
        </footer>
      </div>
    </section>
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
      <section aria-labelledby="coverage-h" className="panel">
        <h2 id="coverage-h">No ghosts on record here (yet)</h2>
        {data.matchedAddress && (
          <p className="font-mono text-sm text-zinc-300">{data.matchedAddress}</p>
        )}
        <p className="text-sm text-zinc-300">
          No georeferenced Sanborn sheet from 1930 or earlier covers this point.
        </p>
        {data.nearest && (
          <button
            type="button"
            onClick={() => onGoNearest(data.nearest!.center)}
            className="btn-ghost self-start"
          >
            Go to the nearest covered area ({formatKm(data.nearest.distanceMeters)} away)
          </button>
        )}
      </section>
    );
  }
  return (
    <section
      aria-labelledby="coverage-h"
      className="flex flex-col gap-2 rounded-xl border border-zinc-800 bg-[linear-gradient(135deg,rgba(232,198,106,0.08),transparent_60%)] p-4"
    >
      <h2 id="coverage-h" className="eyebrow">
        Historic maps found
      </h2>
      {data.matchedAddress && (
        <p className="text-lg font-semibold tracking-tight text-zinc-50">
          {data.matchedAddress}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2 text-sm text-zinc-300">
        <span>Sanborn editions covering this lot:</span>
        <ul aria-label="Edition years" className="flex flex-wrap gap-1.5">
          {data.editions.map((y) => (
            <li
              key={y}
              className="rounded-md border border-amber-300/40 bg-amber-300/10 px-2 py-0.5 font-mono text-amber-100"
            >
              {y}
            </li>
          ))}
        </ul>
      </div>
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
