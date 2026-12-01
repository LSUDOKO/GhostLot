import { filterPublicDomainEditions } from "./disclaimer";
import {
  boundsCenter,
  distanceToBounds,
  pointInBounds,
  type Bounds,
  type LonLat,
} from "./geo";

export type CoverageSheet = { id: string; year: number; bounds: Bounds };

/** Pre-1931 sheets whose bounds contain the point. */
export function sheetsCovering<T extends CoverageSheet>(sheets: T[], p: LonLat): T[] {
  return filterPublicDomainEditions(sheets).filter((s) => pointInBounds(p, s.bounds));
}

/** Distinct pre-1931 edition years, oldest first. */
export function editionYears(sheets: { year: number }[]): number[] {
  return [...new Set(filterPublicDomainEditions(sheets).map((s) => s.year))].sort(
    (a, b) => a - b,
  );
}

export type Nearest = { sheetId: string; center: LonLat; distanceMeters: number };

/** The pre-1931 sheet closest to the point, for the no-coverage link. */
export function nearestCovered(sheets: CoverageSheet[], p: LonLat): Nearest | null {
  let best: Nearest | null = null;
  for (const s of filterPublicDomainEditions(sheets)) {
    const d = distanceToBounds(p, s.bounds);
    if (best === null || d < best.distanceMeters) {
      best = { sheetId: s.id, center: boundsCenter(s.bounds), distanceMeters: d };
    }
  }
  return best;
}
