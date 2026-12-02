"use client";

import { useCallback, useMemo, useState } from "react";
import { DISCLAIMER } from "@/core/disclaimer";
import type { LonLat } from "@/core/geo";
import { AddressSearch } from "./AddressSearch";
import { MapView, type Overlay } from "./MapView";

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
};

export type SheetsResponse = {
  matchedAddress: string | null;
  point: LonLat;
  editions: number[];
  sheets: SheetSummary[];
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

  const run = useCallback(async (query: string) => {
    setLookup({ state: "loading" });
    try {
      const data = await fetchSheets(query);
      setLookup({ state: "done", data });
      setCenter(data.point);
    } catch (e) {
      setLookup({
        state: "error",
        message: e instanceof Error ? e.message : "Something went wrong.",
      });
    }
  }, []);

  const data = lookup.state === "done" ? lookup.data : null;
  const overlays: Overlay[] = useMemo(() => [], []);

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
        />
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
