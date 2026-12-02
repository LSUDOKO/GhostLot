"use client";

import { useEffect, useState } from "react";
import type { EpaProgram } from "@/core/epa";
import type { LonLat } from "@/core/geo";

export type EpaRecordView = {
  id: string;
  program: EpaProgram;
  name: string;
  address: string;
  status: string;
  lat: number;
  lon: number;
  url: string;
  locationApproximate: boolean;
  distanceMeters: number;
};

export type EpaResponse = {
  point: LonLat;
  radiusMeters: number;
  records: EpaRecordView[];
  sources: {
    program: EpaProgram;
    status: "ok" | "partial" | "unavailable";
    count: number;
  }[];
  ustSnapshotNote: string;
};

const PROGRAM_NAME: Record<EpaProgram, string> = {
  UST: "Underground storage tanks (UST Finder)",
  LUST: "Leaking tanks (UST Finder)",
  RCRA: "Hazardous waste (RCRAInfo)",
  ACRES: "Brownfields (ACRES)",
  SEMS: "Superfund (SEMS)",
};

type State = { s: "loading" } | { s: "error" } | { s: "done"; data: EpaResponse };

export function EpaPanel({
  point,
  onEpa,
}: {
  point: LonLat;
  onEpa?: (e: EpaResponse | "unavailable" | null) => void;
}) {
  const [state, setState] = useState<State>({ s: "loading" });

  useEffect(() => {
    // Remounted (key) for each point, so state starts as loading.
    const ctrl = new AbortController();
    fetch(`/api/v1/epa?lat=${point[1]}&lon=${point[0]}&radius=250`, {
      signal: ctrl.signal,
    })
      .then(async (r) => {
        if (!r.ok) throw new Error(String(r.status));
        const data = (await r.json()) as EpaResponse;
        if (ctrl.signal.aborted) return;
        setState({ s: "done", data });
        onEpa?.(data);
      })
      .catch(() => {
        if (ctrl.signal.aborted) return;
        setState({ s: "error" });
        onEpa?.("unavailable");
      });
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [point[0], point[1]]);

  return (
    <section
      aria-labelledby="epa-h"
      className="flex flex-col gap-3 rounded border border-zinc-700 p-4"
    >
      <h2 id="epa-h" className="text-lg font-semibold text-zinc-100">
        EPA records nearby
      </h2>
      {state.s === "loading" && (
        <p role="status" className="text-sm text-zinc-300">
          Checking EPA records within 250 m…
        </p>
      )}
      {state.s === "error" && (
        <p role="alert" className="text-sm text-amber-200">
          EPA records: unavailable right now. The historic results above are not affected.
        </p>
      )}
      {state.s === "done" && <EpaBody data={state.data} />}
    </section>
  );
}

function EpaBody({ data }: { data: EpaResponse }) {
  const down = data.sources.filter((s) => s.status === "unavailable");
  const partial = data.sources.filter((s) => s.status === "partial");
  const exact = data.records.filter((r) => !r.locationApproximate);
  const approx = data.records.filter((r) => r.locationApproximate);
  return (
    <>
      {down.length > 0 && (
        <p role="alert" className="text-sm text-amber-200">
          Unavailable right now: {down.map((s) => PROGRAM_NAME[s.program]).join("; ")}.
        </p>
      )}
      {partial.length > 0 && (
        <p className="text-sm text-amber-200">
          Too many records to list in full:{" "}
          {partial.map((s) => PROGRAM_NAME[s.program]).join("; ")}. Only the first 1000 of
          each are shown.
        </p>
      )}
      {exact.length === 0 ? (
        <p className="text-sm text-zinc-300">
          No EPA records with an exact location within {data.radiusMeters} m.
        </p>
      ) : (
        <ul aria-label="EPA records" className="flex flex-col gap-2">
          {exact.map((r) => (
            <RecordItem key={r.id} r={r} />
          ))}
        </ul>
      )}
      {approx.length > 0 && (
        <details className="text-sm text-zinc-300">
          <summary className="cursor-pointer text-zinc-100 focus:outline-2 focus:outline-offset-2 focus:outline-amber-300">
            {approx.length} {approx.length === 1 ? "record" : "records"} with an uncertain
            location
          </summary>
          <p className="mt-1">
            EPA places these at a shared point that does not match their addresses, so
            they are not shown on the map or used in the score.
          </p>
          <ul
            aria-label="EPA records with uncertain location"
            className="mt-2 flex flex-col gap-2"
          >
            {approx.map((r) => (
              <RecordItem key={r.id} r={r} />
            ))}
          </ul>
        </details>
      )}
      <p className="text-xs text-zinc-400">
        Sources: EPA Facility Registry Service (RCRAInfo, ACRES, SEMS) and EPA UST Finder.{" "}
        {data.ustSnapshotNote} A record shows that a program tracked a site; it is not
        proof of contamination at this address.
      </p>
    </>
  );
}

function RecordItem({ r }: { r: EpaRecordView }) {
  return (
    <li className="rounded bg-zinc-900 p-2 text-sm">
      <span className="block font-medium text-zinc-100">{r.name}</span>
      <span className="block text-zinc-300">
        {PROGRAM_NAME[r.program]}
        {r.status && ` · ${r.status}`}
        {!r.locationApproximate && ` · ${Math.round(r.distanceMeters)} m away`}
      </span>
      {r.address && <span className="block text-zinc-300">{r.address}</span>}
      <a
        className="text-amber-200 underline underline-offset-2"
        href={r.url}
        target="_blank"
        rel="noreferrer"
      >
        Official EPA source
      </a>
    </li>
  );
}
