import { DISCLAIMER } from "@/core/disclaimer";
import { matchHazardsToEpa } from "@/core/epa";
import { haversineMeters, type Bounds } from "@/core/geo";
import { HAZARD_LABELS } from "@/core/hazard";
import { readingOutcome } from "@/core/readiness";
import { groupHazards, hauntingScore } from "@/core/score";
import { bboxAreaKm2, placesIn, rankPlaces, splitBox, type SweepRow } from "@/core/sweep";
import type { EpaRecord } from "@/core/epa";
import { epaAt } from "./epa";
import { historyAt } from "./history-service";
import { sensitivePlaces } from "./overpass";
import { coveringSheets } from "./sheets-service";

/** Neighbourhood-sized sweeps only: each covered place can cost model calls. */
export const MAX_SWEEP_KM2 = 2;
/** Each place looks for EPA records within this distance. */
export const PLACE_EPA_RADIUS_M = 400;
export const MAX_PLACES = 40;
/** Model calls one sweep may make (cache hits are free). */
export const SWEEP_MODEL_CALLS = 60;
/**
 * No new model calls this long after the sweep starts (Overpass and EPA count).
 * A call already running can take 140 s more (20 s IIIF + two 60 s model tries),
 * so the sweep ends inside the 300 s function limit. Places left unread show
 * "not read"; crops that were read are cached for the next run.
 */
export const SWEEP_MODEL_MS = 150_000;

export class SweepTooLargeError extends Error {}

export type SweepResult = {
  bbox: Bounds;
  rows: SweepRow[];
  aiConfigured: boolean;
  truncated: boolean;
  epaAvailable: boolean;
  disclaimer: string;
};

export async function sweep(bbox: Bounds): Promise<SweepResult> {
  const started = Date.now();
  if (!(bboxAreaKm2(bbox) > 0) || bboxAreaKm2(bbox) > MAX_SWEEP_KM2)
    throw new SweepTooLargeError(`Sweep up to ${MAX_SWEEP_KM2} km² at a time.`);
  const found = await sensitivePlaces(bbox, MAX_PLACES + 1);
  const places = placesIn(found, bbox).slice(0, MAX_PLACES);
  const epa = await epaForBox(bbox);
  let aiConfigured = false;
  const budget = { left: SWEEP_MODEL_CALLS, until: started + SWEEP_MODEL_MS };
  const rows: SweepRow[] = [];
  // Sequential: respects LoC and Bedrock rate limits; results are cached per crop.
  for (const place of places) {
    const p: [number, number] = [place.lon, place.lat];
    if (coveringSheets(p).length === 0) {
      rows.push({
        place,
        covered: false,
        score: null,
        level: null,
        reasons: [],
        sheetSources: [],
      });
      continue;
    }
    const h = await historyAt(p, budget);
    aiConfigured ||= h.aiConfigured;
    const sheetSources = h.sheets.map((s) => s.sourceUrl);
    if (
      !readingOutcome(
        h.aiConfigured,
        h.sheets.map((s) => s.status),
      ).canScore
    ) {
      rows.push({
        place,
        covered: h.sheets.length > 0,
        score: null,
        level: null,
        reasons: [],
        sheetSources,
      });
      continue;
    }
    const near = epa.records.filter(
      (r) => haversineMeters(p, [r.lon, r.lat]) <= PLACE_EPA_RADIUS_M,
    );
    const s = hauntingScore(matchHazardsToEpa(groupHazards(h.uses), near));
    rows.push({
      place,
      covered: true,
      score: s.score,
      level: s.level,
      reasons: s.reasons.map(
        (r) =>
          `${HAZARD_LABELS[r.category]} ("${r.label}"), ${Math.round(r.distanceMeters)} m, ${r.years.join("-")}, confidence ${r.confidence.toFixed(2)}${r.epaMatch ? `, ${r.epaMatch}` : ""}: +${r.points}`,
      ),
      sheetSources,
    });
  }
  return {
    bbox,
    rows: rankPlaces(rows),
    aiConfigured,
    truncated: found.length > MAX_PLACES,
    epaAvailable: epa.complete,
    disclaimer: DISCLAIMER,
  };
}

/**
 * EPA records for every place in the box: split it until each tile's
 * half-diagonal plus the place radius fits the 1000 m query limit, query each
 * tile, and merge. `complete` is false if any source failed or was cut short.
 */
async function epaForBox(
  bbox: Bounds,
): Promise<{ records: EpaRecord[]; complete: boolean }> {
  const tiles: Bounds[] = [];
  const queue: Bounds[] = [bbox];
  while (queue.length) {
    const b = queue.shift()!;
    const c: [number, number] = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
    if (haversineMeters(c, [b[2], b[3]]) + PLACE_EPA_RADIUS_M <= 1000) tiles.push(b);
    else queue.push(...splitBox(b));
  }
  const byId = new Map<string, EpaRecord>();
  let complete = true;
  for (const b of tiles) {
    const c: [number, number] = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
    const r = Math.ceil(haversineMeters(c, [b[2], b[3]]) + PLACE_EPA_RADIUS_M);
    const res = await epaAt(c, r).catch(() => null);
    if (!res || res.sources.some((s) => s.status !== "ok")) complete = false;
    for (const rec of res?.records ?? []) byId.set(rec.id, rec);
  }
  return { records: [...byId.values()], complete };
}
