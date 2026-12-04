import { filterPublicDomainEditions } from "@/core/disclaimer";
import { boundsCenter, pointInBounds } from "@/core/geo";
import type { Place } from "@/core/places";
import { loadSheetIndex } from "./sheet-index";

let cached: Place[] | null = null;

/**
 * Cities in the sheet index, with their pre-1931 edition years. Each city starts at the
 * sheet centre covered by the most sheets (most editions and neighbours), not the median,
 * which can fall on a waterfront or rail-yard sheet with few buildings.
 */
export function coveredPlaces(): Place[] {
  if (cached) return cached;
  const byCity = new Map<string, ReturnType<typeof loadSheetIndex>["sheets"]>();
  for (const s of filterPublicDomainEditions(loadSheetIndex().sheets)) {
    const name = `${s.city}, ${s.state}`;
    byCity.set(name, [...(byCity.get(name) ?? []), s]);
  }
  // ponytail: O(n²) per city (Detroit ~4M checks), memoised once per server instance.
  cached = [...byCity].map(([name, sheets]) => {
    const centers = sheets.map((s) => boundsCenter(s.bounds));
    let best = centers[0];
    let bestN = -1;
    for (const c of centers) {
      const n = sheets.reduce((k, s) => k + (pointInBounds(c, s.bounds) ? 1 : 0), 0);
      if (n > bestN) [best, bestN] = [c, n];
    }
    return {
      name,
      years: [...new Set(sheets.map((s) => s.year))].sort((a, b) => a - b),
      center: best,
    };
  });
  return cached;
}
