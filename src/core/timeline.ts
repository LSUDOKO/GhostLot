import { filterPublicDomainEditions } from "./disclaimer";

/** The edition year nearest to `value` (ties go to the earlier year). */
export function snapToEdition(value: number, years: number[]): number {
  if (years.length === 0) throw new Error("snapToEdition needs at least one year");
  let best = years[0];
  for (const y of years) {
    const d = Math.abs(y - value);
    const bd = Math.abs(best - value);
    if (d < bd || (d === bd && y < best)) best = y;
  }
  return best;
}

export type YearGroup<T> = { year: number; sheets: T[] };

/** Pre-1931 sheets grouped by edition year, oldest first. */
export function sheetsByYear<T extends { year: number }>(sheets: T[]): YearGroup<T>[] {
  const map = new Map<number, T[]>();
  for (const s of filterPublicDomainEditions(sheets)) {
    const list = map.get(s.year) ?? [];
    list.push(s);
    map.set(s.year, list);
  }
  return [...map.entries()]
    .sort(([a], [b]) => a - b)
    .map(([year, list]) => ({ year, sheets: list }));
}
