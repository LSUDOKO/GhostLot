"use client";

import { useState } from "react";
import type { Map as MlMap } from "maplibre-gl";
import { DISCLAIMER } from "@/core/disclaimer";
import type { Bounds } from "@/core/geo";
import {
  bboxAreaKm2,
  osmUrl,
  PLACE_KIND_LABEL,
  toCsv,
  type SweepRow,
} from "@/core/sweep";

export type SweepResponse = {
  bbox: Bounds;
  rows: SweepRow[];
  aiConfigured: boolean;
  truncated: boolean;
  epaAvailable: boolean;
  disclaimer: string;
};

type State =
  | { s: "idle" }
  | { s: "loading" }
  | { s: "error"; message: string }
  | { s: "done"; data: SweepResponse };

const MAX_KM2 = 2;

/** F7: sweep the area in view for sensitive places on old polluting uses. */
export function SweepPanel({
  map,
  onResult,
}: {
  map: MlMap | null;
  onResult?: (r: SweepResponse | null) => void;
}) {
  const [state, setState] = useState<State>({ s: "idle" });

  const run = async () => {
    if (!map) return;
    const b = map.getBounds();
    const bbox: Bounds = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
    if (bboxAreaKm2(bbox) > MAX_KM2) {
      setState({
        s: "error",
        message: `The area in view is ${bboxAreaKm2(bbox).toFixed(1)} km². Zoom in to ${MAX_KM2} km² or less.`,
      });
      return;
    }
    setState({ s: "loading" });
    onResult?.(null);
    try {
      const r = await fetch(
        `/api/v1/sweep?bbox=${bbox.map((x) => x.toFixed(6)).join(",")}`,
      );
      const body = await r.json().catch(() => null);
      if (r.status === 503)
        throw new Error(
          "OpenStreetMap or EPA is busy right now. Try the sweep again in a minute.",
        );
      if (!r.ok) throw new Error(body?.message ?? "The sweep is unavailable right now.");
      setState({ s: "done", data: body as SweepResponse });
      onResult?.(body as SweepResponse);
    } catch (e) {
      setState({
        s: "error",
        message: e instanceof Error ? e.message : "Something went wrong.",
      });
    }
  };

  const download = (data: SweepResponse) => {
    const blob = new Blob([toCsv(data.rows, DISCLAIMER)], {
      type: "text/csv;charset=utf-8",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "ghostlot-sweep.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <section
      aria-labelledby="sweep-h"
      className="flex flex-col gap-3 rounded border border-zinc-700 p-4"
    >
      <h2 id="sweep-h" className="text-lg font-semibold text-zinc-100">
        Haunted schools and playgrounds
      </h2>
      <p className="text-sm text-zinc-300">
        Check every school, daycare, playground and park in the map view (up to {MAX_KM2}{" "}
        km²) against the old maps and EPA records.
      </p>
      <button
        type="button"
        onClick={run}
        disabled={!map || state.s === "loading"}
        className="self-start rounded bg-amber-300 px-3 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-200 focus:outline-2 focus:outline-offset-2 focus:outline-amber-300 disabled:opacity-60"
      >
        {state.s === "loading" ? "Sweeping…" : "Sweep the area in view"}
      </button>
      {state.s === "loading" && (
        <p role="status" className="text-sm text-zinc-300">
          Finding places on OpenStreetMap and reading the old maps around each one…
        </p>
      )}
      {state.s === "error" && (
        <p role="alert" className="text-sm text-rose-300">
          {state.message}
        </p>
      )}
      {state.s === "done" && (
        <SweepResults data={state.data} onCsv={() => download(state.data)} />
      )}
    </section>
  );
}

function SweepResults({ data, onCsv }: { data: SweepResponse; onCsv: () => void }) {
  const covered = data.rows.filter((r) => r.covered).length;
  return (
    <div id="sweep-report" className="flex flex-col gap-2">
      <p role="status" className="text-sm text-zinc-200">
        {data.rows.length} {data.rows.length === 1 ? "place" : "places"} found, {covered}{" "}
        on pre-1931 maps.
        {data.truncated && " Only the first 40 are shown; zoom in for the rest."}
      </p>
      {!data.aiConfigured && covered > 0 && (
        <p className="text-sm text-zinc-300">
          No scores: map reading (Claude on Amazon Bedrock) is not set up on this server.
        </p>
      )}
      {!data.epaAvailable && (
        <p className="text-sm text-amber-200">
          EPA records: unavailable or incomplete for part of this area; EPA matches may be
          missing.
        </p>
      )}
      <ol aria-label="Sweep results" className="flex flex-col gap-2">
        {data.rows.map((r) => (
          <li key={r.place.id} className="rounded bg-zinc-900 p-2 text-sm">
            <span className="block font-medium text-zinc-100">
              {r.place.name ?? `Unnamed ${PLACE_KIND_LABEL[r.place.kind].toLowerCase()}`}
            </span>
            <span className="block text-zinc-300">
              {PLACE_KIND_LABEL[r.place.kind]} ·{" "}
              {r.score !== null
                ? `Haunting Score ${r.score} (${r.level})`
                : r.covered
                  ? "on old maps, not scored"
                  : "no pre-1931 map coverage"}
            </span>
            {r.reasons.length > 0 && (
              <ul className="mt-1 list-disc pl-5 text-zinc-300">
                {r.reasons.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            )}
            <a
              className="text-amber-200 underline underline-offset-2"
              href={osmUrl(r.place.id)}
              target="_blank"
              rel="noreferrer"
            >
              OpenStreetMap source
            </a>
          </li>
        ))}
      </ol>
      <div className="flex gap-2 print:hidden">
        <button
          type="button"
          onClick={onCsv}
          className="rounded border border-amber-300 px-3 py-1 text-sm text-amber-100 hover:bg-zinc-800 focus:outline-2 focus:outline-offset-2 focus:outline-amber-300"
        >
          Export CSV
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="rounded border border-amber-300 px-3 py-1 text-sm text-amber-100 hover:bg-zinc-800 focus:outline-2 focus:outline-offset-2 focus:outline-amber-300"
        >
          Print or save as PDF
        </button>
      </div>
      <p className="text-xs text-zinc-400">
        Places © OpenStreetMap contributors (ODbL). Maps: Library of Congress via
        OldInsuranceMaps. {DISCLAIMER}
      </p>
    </div>
  );
}
