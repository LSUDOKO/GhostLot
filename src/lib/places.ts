import { filterPublicDomainEditions } from "@/core/disclaimer";
import { boundsCenter } from "@/core/geo";
import type { Place } from "@/core/places";
import { loadSheetIndex } from "./sheet-index";

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

/** Cities in the sheet index, with their pre-1931 edition years. */
export function coveredPlaces(): Place[] {
  const byCity = new Map<string, ReturnType<typeof loadSheetIndex>["sheets"]>();
  for (const s of filterPublicDomainEditions(loadSheetIndex().sheets)) {
    const name = `${s.city}, ${s.state}`;
    byCity.set(name, [...(byCity.get(name) ?? []), s]);
  }
  return [...byCity].map(([name, sheets]) => {
    const centers = sheets.map((s) => boundsCenter(s.bounds));
    return {
      name,
      years: [...new Set(sheets.map((s) => s.year))].sort((a, b) => a - b),
      center: [median(centers.map((c) => c[0])), median(centers.map((c) => c[1]))],
    };
  });
}
