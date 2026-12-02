"use client";

import { DISCLAIMER } from "@/core/disclaimer";
import { HAZARD_LABELS } from "@/core/hazard";
import type { HauntingScore, Level } from "@/core/score";

const LEVEL_TEXT: Record<Level, { name: string; color: string; blurb: string }> = {
  calm: {
    name: "Calm",
    color: "text-emerald-300",
    blurb:
      "The old maps read here show no listed high-concern past uses close to this lot.",
  },
  uneasy: {
    name: "Uneasy",
    color: "text-yellow-200",
    blurb:
      "Records show some past uses nearby that can leave residues. Worth asking about.",
  },
  haunted: {
    name: "Haunted",
    color: "text-orange-300",
    blurb:
      "Records show past uses near this lot that may have left contamination. Ask before you buy or rent.",
  },
  cursed: {
    name: "Cursed",
    color: "text-rose-300",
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
}) {
  return (
    <section
      aria-labelledby="score-h"
      className="flex flex-col gap-3 rounded border border-zinc-600 bg-zinc-900/60 p-4"
    >
      <h2 id="score-h" className="text-lg font-semibold text-zinc-100">
        Haunting Score
      </h2>
      {result ? (
        <>
          <p className="flex items-baseline gap-3">
            <span aria-hidden="true" className="text-3xl">
              👻
            </span>
            <span
              className={`font-mono text-4xl font-bold ${LEVEL_TEXT[result.level].color}`}
            >
              {result.score}
            </span>
            <span className="text-sm text-zinc-300">/ 100</span>
            <span className={`text-xl font-semibold ${LEVEL_TEXT[result.level].color}`}>
              {LEVEL_TEXT[result.level].name}
            </span>
          </p>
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
        className="rounded border border-zinc-500 p-2 text-sm font-medium text-zinc-100"
      >
        {DISCLAIMER}
      </p>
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
