import { DISCLAIMER } from "@/core/disclaimer";
import { matchHazardsToEpa } from "@/core/epa";
import { haversineMeters, type Bounds } from "@/core/geo";
import { HAZARD_LABELS } from "@/core/hazard";
import { groupHazards, hauntingScore } from "@/core/score";
import { bboxAreaKm2, placesIn, rankPlaces, type SweepRow } from "@/core/sweep";
import { epaAt } from "./epa";
import { historyAt } from "./history-service";
import { sensitivePlaces } from "./overpass";
import { coveringSheets } from "./sheets-service";

/** Neighbourhood-sized sweeps only: each covered place can cost model calls. */
export const MAX_SWEEP_KM2 = 4;
export const MAX_PLACES = 40;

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
  if (!(bboxAreaKm2(bbox) > 0) || bboxAreaKm2(bbox) > MAX_SWEEP_KM2)
    throw new SweepTooLargeError(`Sweep up to ${MAX_SWEEP_KM2} km² at a time.`);
  const found = await sensitivePlaces(bbox, MAX_PLACES + 1);
  const places = placesIn(found, bbox).slice(0, MAX_PLACES);
  const center: [number, number] = [(bbox[0] + bbox[2]) / 2, (bbox[1] + bbox[3]) / 2];
  const halfDiag = haversineMeters(center, [bbox[2], bbox[3]]);
  const epa = await epaAt(center, Math.min(1000, Math.ceil(halfDiag) + 250)).catch(
    () => null,
  );
  let aiConfigured = false;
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
    const h = await historyAt(p);
    aiConfigured ||= h.aiConfigured;
    const sheetSources = h.sheets.map((s) => s.sourceUrl);
    if (!h.aiConfigured || h.sheets.length === 0) {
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
    const near = (epa?.records ?? []).filter(
      (r) => haversineMeters(p, [r.lon, r.lat]) <= 400,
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
    epaAvailable: !!epa && epa.sources.some((x) => x.status === "ok"),
    disclaimer: DISCLAIMER,
  };
}
