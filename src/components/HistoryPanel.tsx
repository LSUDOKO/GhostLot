"use client";

import { useEffect, useState } from "react";
import { HAZARD_LABELS, isHazard, type HazardCategory } from "@/core/hazard";
import type { LonLat } from "@/core/geo";
import type { SheetStatus } from "@/core/readiness";

export type UseItem = {
  sheetId: string;
  year: number;
  label: string;
  category: HazardCategory;
  material: string;
  stories: number | null;
  confidence: number;
  uncertain: boolean;
  footprint: LonLat[];
  distanceMeters: number;
  evidenceCropUrl: string;
};

export type SheetReading = {
  sheetId: string;
  year: number;
  title: string;
  sourceUrl: string;
  locItemUrl: string;
  cropUrl: string;
  status: SheetStatus;
};

export type HistoryResponse = {
  point: LonLat;
  aiConfigured: boolean;
  /** e.g. "qwen3.8-27b on Groq"; absent in older responses. */
  readBy?: string | null;
  sheets: SheetReading[];
  uses: UseItem[];
};

type State =
  | { s: "loading" }
  | { s: "error"; message: string }
  | { s: "done"; data: HistoryResponse };

export function HistoryPanel({
  point,
  onHistory,
}: {
  point: LonLat;
  onHistory?: (h: HistoryResponse | null) => void;
}) {
  const [state, setState] = useState<State>({ s: "loading" });

  useEffect(() => {
    // The parent remounts this panel (key) for each new point, so state starts as loading.
    const ctrl = new AbortController();
    fetch(`/api/v1/history?lat=${point[1]}&lon=${point[0]}`, { signal: ctrl.signal })
      .then(async (r) => {
        const body = await r.json().catch(() => null);
        if (ctrl.signal.aborted) return;
        if (!r.ok)
          throw new Error(body?.message ?? "The map reader is unavailable right now.");
        setState({ s: "done", data: body as HistoryResponse });
        onHistory?.(body as HistoryResponse);
      })
      .catch((e) => {
        if (ctrl.signal.aborted) return;
        setState({
          s: "error",
          message: e instanceof Error ? e.message : "Something went wrong.",
        });
      });
    return () => ctrl.abort();
    // onHistory is a setter from the parent; the lookup depends on the point only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [point[0], point[1]]);

  return (
    <section id="evidence" aria-labelledby="history-h" className="panel scroll-mt-24">
      <h2 id="history-h">What the old maps show</h2>
      {state.s === "loading" && (
        <p role="status" className="text-sm text-zinc-300">
          Reading the map sheets around this lot…
        </p>
      )}
      {state.s === "error" && (
        <p role="alert" className="text-sm text-rose-300">
          {state.message}
        </p>
      )}
      {state.s === "done" && <HistoryBody data={state.data} />}
    </section>
  );
}

function HistoryBody({ data }: { data: HistoryResponse }) {
  if (!data.aiConfigured) {
    return (
      <>
        <p className="text-sm text-zinc-300">
          Automatic map reading (an AI vision model) is not set up on this server, so
          GhostLot makes no claims here. These are the real map crops around the lot. You
          can read them yourself with the legend: pink = brick, yellow = wood frame, blue
          = stone, grey = iron.
        </p>
        <CropList sheets={data.sheets} />
      </>
    );
  }
  const problems = data.sheets.filter(
    (s) => s.status === "unavailable" || s.status === "invalid_output",
  );
  const sorted = [...data.uses].sort(
    (a, b) =>
      Number(isHazard(b.category)) - Number(isHazard(a.category)) ||
      a.distanceMeters - b.distanceMeters,
  );
  return (
    <>
      {problems.map((s) => (
        <p key={s.sheetId} role="alert" className="text-sm text-amber-200">
          Could not read the {s.year} sheet right now (
          {s.status === "invalid_output"
            ? "the reading failed our checks twice"
            : "source unavailable"}
          ).{" "}
          <a
            className="underline underline-offset-2"
            href={s.sourceUrl}
            target="_blank"
            rel="noreferrer"
          >
            View it on OldInsuranceMaps
          </a>
          .
        </p>
      ))}
      {sorted.length === 0 ? (
        <p className="text-sm text-zinc-300">
          No labelled buildings were read on these sheets.
        </p>
      ) : (
        <ul aria-label="Historic uses" className="flex flex-col gap-3">
          {sorted.map((u, i) => (
            <li
              key={`${u.sheetId}-${i}`}
              className="flex gap-3 rounded-lg border border-zinc-800 bg-zinc-950/70 p-3"
            >
              {/* LoC IIIF serves the exact crop the claim came from. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={u.evidenceCropUrl}
                alt={`Map crop from the ${u.year} sheet showing "${u.label}"`}
                width={96}
                height={96}
                loading="lazy"
                className="h-24 w-24 shrink-0 rounded object-cover"
              />
              <div className="flex min-w-0 flex-col text-sm">
                <span className="font-mono text-zinc-100">“{u.label}”</span>
                <span
                  className={isHazard(u.category) ? "text-amber-200" : "text-zinc-300"}
                >
                  {isHazard(u.category)
                    ? `Historically used for: ${HAZARD_LABELS[u.category].toLowerCase()}`
                    : "No listed hazard"}
                </span>
                <span className="text-zinc-300">
                  {u.year} map · {formatDistance(u.distanceMeters)} · confidence{" "}
                  {u.confidence.toFixed(2)}
                  {u.material !== "unknown" && ` · ${u.material}`}
                  {u.stories !== null &&
                    ` · ${u.stories} ${u.stories === 1 ? "story" : "stories"}`}
                </span>
                {u.uncertain && (
                  <span className="text-zinc-300">
                    Uncertain reading: shown, but not counted in the score.
                  </span>
                )}
                <a
                  className="text-amber-200 underline underline-offset-2"
                  href={u.evidenceCropUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open the full crop (Library of Congress)
                </a>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-zinc-400">
        Read by {data.readBy ?? "an AI model"} from Library of Congress Sanborn sheets.
        Old maps show past use, not proof of contamination.
      </p>
    </>
  );
}

function CropList({ sheets }: { sheets: SheetReading[] }) {
  if (sheets.length === 0)
    return (
      <p className="text-sm text-zinc-300">No sheet image covers this exact point.</p>
    );
  return (
    <ul aria-label="Map crops" className="grid grid-cols-2 gap-2">
      {sheets.map((s) => (
        <li key={s.sheetId} className="flex flex-col gap-1 text-xs text-zinc-300">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={s.cropUrl}
            alt={`Sanborn map crop around the lot, ${s.year} edition`}
            width={180}
            height={180}
            loading="lazy"
            className="aspect-square w-full rounded object-cover"
          />
          <span>
            {s.year} ·{" "}
            <a
              className="text-amber-200 underline underline-offset-2"
              href={s.locItemUrl}
              target="_blank"
              rel="noreferrer"
            >
              LoC item
            </a>{" "}
            ·{" "}
            <a
              className="text-amber-200 underline underline-offset-2"
              href={s.sourceUrl}
              target="_blank"
              rel="noreferrer"
            >
              OIM layer
            </a>
          </span>
        </li>
      ))}
    </ul>
  );
}

function formatDistance(m: number) {
  return m === 0 ? "on the lot" : `${Math.round(m)} m away`;
}
