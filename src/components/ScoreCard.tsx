"use client";

import { DISCLAIMER } from "@/core/disclaimer";
import { HAZARD_LABELS } from "@/core/hazard";
import type { HauntingScore, Level } from "@/core/score";

const LEVEL_TEXT: Record<
  Level,
  { name: string; color: string; stroke: string; blurb: string }
> = {
  calm: {
    name: "Calm",
    color: "text-emerald-300",
    stroke: "#6ee7b7",
    blurb:
      "The old maps read here show no listed high-concern past uses close to this lot.",
  },
  uneasy: {
    name: "Uneasy",
    color: "text-yellow-200",
    stroke: "#fef08a",
    blurb:
      "Records show some past uses nearby that can leave residues. Worth asking about.",
  },
  haunted: {
    name: "Haunted",
    color: "text-orange-300",
    stroke: "#fdba74",
    blurb:
      "Records show past uses near this lot that may have left contamination. Ask before you buy or rent.",
  },
  cursed: {
    name: "Cursed",
    color: "text-rose-300",
    stroke: "#fda4af",
    blurb:
      "Records show high-concern past uses on or right next to this lot. A professional assessment is strongly advised.",
  },
};

/** EPA's directory of state agencies (HTTP 200 on 2026-12-02). State sites block automated checks, so we link the directory. */
const STATE_DIRECTORY =
  "https://www.epa.gov/home/health-and-environmental-agencies-us-states-and-territories";

export function ScoreCard({
  result,
  state,
  epaNote,
  why,
  note,
  report,
}: {
  result: HauntingScore | null;
  /** Two-letter state of the address, for the agency link. */
  state: string | null;
  /** Shown under the score, e.g. "EPA records unavailable". */
  epaNote?: string | null;
  /** Why there is no score (shown when result is null). */
  why?: string | null;
  /** E.g. a partial reading. */
  note?: string | null;
  /** Builds the downloadable Lot History Report (HTML), when the lot is known. */
  report?: (() => { html: string; filename: string }) | null;
}) {
  return (
    <section
      id="verdict"
      aria-labelledby="score-h"
      className="panel scroll-mt-24 border-amber-300/30 bg-gradient-to-b from-zinc-900 to-zinc-950"
    >
      <p className="eyebrow">The verdict</p>
      <h2 id="score-h">Haunting Score</h2>
      {result ? (
        <>
          <div className="flex items-center gap-4">
            <Gauge score={result.score} stroke={LEVEL_TEXT[result.level].stroke} />
            <p className="flex flex-col">
              <span className="flex items-baseline gap-1">
                <span
                  className={`font-mono text-5xl font-bold tabular-nums ${LEVEL_TEXT[result.level].color}`}
                >
                  {result.score}
                </span>
                <span className="text-sm text-zinc-300">/ 100</span>
              </span>
              <span className={`font-display text-3xl ${LEVEL_TEXT[result.level].color}`}>
                {LEVEL_TEXT[result.level].name}
              </span>
            </p>
          </div>
          <p className="text-sm text-zinc-200">{LEVEL_TEXT[result.level].blurb}</p>
          {result.reasons.length > 0 ? (
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">
                Every factor in this score
              </h3>
              <ul
                aria-label="Score factors"
                className="mt-1 flex list-disc flex-col gap-1 pl-5 text-sm text-zinc-200"
              >
                {result.reasons.map((r) => (
                  <li key={r.id}>
                    {HAZARD_LABELS[r.category]} (“{r.label}”),{" "}
                    {r.distanceMeters === 0
                      ? "on the lot"
                      : `${Math.round(r.distanceMeters)} m away`}
                    ,{" "}
                    {r.years.length > 1 ? `${r.years[0]}–${r.years.at(-1)}` : r.years[0]},
                    confidence {r.confidence.toFixed(2)}
                    {r.epaMatch ? `, ${r.epaMatch}` : ""}: +{r.points}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-sm text-zinc-300">
              No factors: nothing counted toward the score.
            </p>
          )}
          <p className="text-xs text-zinc-400">
            How it works: each past use counts by its kind, its distance (full within 25
            m, none beyond 400 m), how many years the maps show it, the reading&apos;s
            confidence, and a boost for a matching EPA record. Uncertain readings are not
            counted.
          </p>
        </>
      ) : (
        <p className="text-sm text-zinc-300">
          No score yet.{" "}
          {why ?? "A score needs the map reading, which is not available here."}
        </p>
      )}
      {note && <p className="text-sm text-amber-200">{note}</p>}
      {epaNote && <p className="text-sm text-amber-200">{epaNote}</p>}
      <p
        role="note"
        className="rounded-lg border border-zinc-500 bg-zinc-950/60 p-3 text-sm font-medium text-zinc-100"
      >
        {DISCLAIMER}
      </p>
      {report && (
        <button
          type="button"
          className="self-start rounded-lg border border-amber-300/60 px-3 py-2 text-sm font-medium text-amber-100 hover:bg-amber-300/10 focus:outline-2 focus:outline-offset-2 focus:outline-amber-300"
          onClick={() => {
            const { html, filename } = report();
            const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
            const a = document.createElement("a");
            a.href = url;
            a.download = filename;
            a.click();
            URL.revokeObjectURL(url);
          }}
        >
          Download Lot History Report
        </button>
      )}
      <details className="text-sm text-zinc-200">
        <summary className="cursor-pointer font-medium text-zinc-100 focus:outline-2 focus:outline-offset-2 focus:outline-amber-300">
          Next steps
        </summary>
        <ul className="mt-2 flex list-disc flex-col gap-1 pl-5">
          <li>
            Ask the seller or landlord: were there ever underground storage tanks here?
            Has a Phase I Environmental Site Assessment or any soil testing been done?
          </li>
          <li>
            A licensed environmental professional can do a Phase I ESA (ASTM E1527-21)
            and, if it finds concerns, soil or soil-gas sampling.
          </li>
          <li>
            Find your{" "}
            <a
              className="text-amber-200 underline underline-offset-2"
              href={STATE_DIRECTORY}
              target="_blank"
              rel="noreferrer"
            >
              {state
                ? `state environmental agency (${state})`
                : "state environmental agency"}
            </a>{" "}
            and ask about records for this address.
          </li>
        </ul>
      </details>
    </section>
  );
}

/** Half-ring dial, decorative: the number next to it is the accessible value. */
function Gauge({ score, stroke }: { score: number; stroke: string }) {
  const r = 40;
  const half = Math.PI * r;
  return (
    <svg viewBox="0 0 100 56" aria-hidden="true" className="h-16 w-28 shrink-0">
      <path
        d="M10 50 A40 40 0 0 1 90 50"
        fill="none"
        stroke="#3b342c"
        strokeWidth="9"
        strokeLinecap="round"
      />
      <path
        d="M10 50 A40 40 0 0 1 90 50"
        fill="none"
        stroke={stroke}
        strokeWidth="9"
        strokeLinecap="round"
        strokeDasharray={`${(half * Math.min(100, Math.max(0, score))) / 100} ${half}`}
        style={{ filter: `drop-shadow(0 0 6px ${stroke}88)` }}
      />
    </svg>
  );
}
