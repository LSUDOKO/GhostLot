import type { LonLat } from "./geo";

/** A city with georeferenced pre-1931 Sanborn sheets. */
export type Place = {
  /** "Columbus, Ohio" */
  name: string;
  years: number[];
  /** Middle of the city's mapped area (median of sheet centres). */
  center: LonLat;
};

/** Edition years that are one survey published in parts (1921 + 1922) stay together. */
export function editionGroups(years: number[]): number[][] {
  const sorted = [...new Set(years)].sort((a, b) => a - b);
  const out: number[][] = [];
  for (const y of sorted) {
    const last = out.at(-1);
    if (last && y - last[last.length - 1] <= 1) last.push(y);
    else out.push([y]);
  }
  return out;
}

/** "1891", "1921-22". */
export function groupLabel(g: number[]): string {
  const a = g[0];
  const b = g[g.length - 1];
  return a === b ? String(a) : `${a}–${String(b).slice(-2)}`;
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** A typed city name matched against the mapped cities: "columbus", "Columbus, OH", "columbus ohio". */
export function resolvePlace(query: string, places: Place[]): Place | null {
  const q = norm(query);
  if (q.length < 3) return null;
  return (
    places.find((p) => {
      const city = norm(p.name.split(",")[0]);
      return (
        q === norm(p.name) || q === city || q.startsWith(`${city} `) || city.startsWith(q)
      );
    }) ?? null
  );
}

/** Street addresses carry a house number; city names do not. */
export function looksLikeAddress(query: string): boolean {
  return /\d/.test(query);
}

/** "39.962, -83.001" (latitude, longitude) as [lon, lat]; null for anything else. */
export function parseLatLon(query: string): LonLat | null {
  const m = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(query);
  if (!m) return null;
  const lat = Number(m[1]);
  const lon = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? [lon, lat] : null;
}
