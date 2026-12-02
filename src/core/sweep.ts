import type { Bounds } from "./geo";
import type { Level } from "./score";

export const PLACE_KINDS = [
  "school",
  "kindergarten",
  "childcare",
  "playground",
  "park",
] as const;
export type PlaceKind = (typeof PLACE_KINDS)[number];

export const PLACE_KIND_LABEL: Record<PlaceKind, string> = {
  school: "School",
  kindergarten: "Kindergarten",
  childcare: "Daycare",
  playground: "Playground",
  park: "Park",
};

/** A sensitive place from OpenStreetMap. `id` is "osm:<type>/<id>". */
export type Place = {
  id: string;
  kind: PlaceKind;
  name: string | null;
  lon: number;
  lat: number;
};

/**
 * Half-open membership [w, e) x [s, n), closed on the outer box's east and
 * north edges, so that sub-boxes of `outer` partition it exactly.
 */
export function inBox(
  p: { lon: number; lat: number },
  b: Bounds,
  outer: Bounds = b,
): boolean {
  const [w, s, e, n] = b;
  const okLon = p.lon >= w && (p.lon < e || (e === outer[2] && p.lon === e));
  const okLat = p.lat >= s && (p.lat < n || (n === outer[3] && p.lat === n));
  return okLon && okLat;
}

/** Places inside `b` (see `inBox`), one per OSM id, in input order. */
export function placesIn(places: Place[], b: Bounds, outer: Bounds = b): Place[] {
  const seen = new Set<string>();
  const out: Place[] = [];
  for (const p of places) {
    if (seen.has(p.id) || !inBox(p, b, outer)) continue;
    seen.add(p.id);
    out.push(p);
  }
  return out;
}

/** Four quarters sharing exact midlines. */
export function splitBox([w, s, e, n]: Bounds): Bounds[] {
  const mx = (w + e) / 2;
  const my = (s + n) / 2;
  return [
    [w, s, mx, my],
    [mx, s, e, my],
    [w, my, mx, n],
    [mx, my, e, n],
  ];
}

/** Approximate area in km^2 (equirectangular; fine for neighbourhood-sized boxes). */
export function bboxAreaKm2([w, s, e, n]: Bounds): number {
  const kmPerDegLat = 111.32;
  const midLat = ((s + n) / 2) * (Math.PI / 180);
  return (e - w) * kmPerDegLat * Math.cos(midLat) * ((n - s) * kmPerDegLat);
}

export type SweepRow = {
  place: Place;
  /** A pre-1931 sheet image covers the place. */
  covered: boolean;
  score: number | null;
  level: Level | null;
  /** Human-readable factors, as in the score card. */
  reasons: string[];
  /** OIM layer / LoC URLs of the sheets read. */
  sheetSources: string[];
};

/**
 * Scored places first by score (desc), then unscored; ties: covered first, then
 * name, then id. Expects one row per place (as `placesIn` gives).
 */
export function rankPlaces(rows: SweepRow[]): SweepRow[] {
  return [...rows].sort((a, b) => {
    if (a.score !== b.score) {
      if (a.score === null) return 1;
      if (b.score === null) return -1;
      return b.score - a.score;
    }
    if (a.covered !== b.covered) return a.covered ? -1 : 1;
    const an = a.place.name ?? "";
    const bn = b.place.name ?? "";
    if (an !== bn) return an < bn ? -1 : 1;
    return a.place.id < b.place.id ? -1 : a.place.id > b.place.id ? 1 : 0;
  });
}

export function osmUrl(id: string): string {
  const m = id.match(/^osm:(node|way|relation)\/(\d+)$/);
  return m
    ? `https://www.openstreetmap.org/${m[1]}/${m[2]}`
    : "https://www.openstreetmap.org/";
}

/**
 * One CSV cell. Text starting with = + - @ tab or CR is prefixed with ' so a
 * spreadsheet never runs it as a formula (OSM names are user-editable).
 */
export function csvCell(v: string | number | null): string {
  let s = v === null ? "" : String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
const q = csvCell;

/** CSV export with sources and the disclaimer as the last line. */
export function toCsv(rows: SweepRow[], disclaimer: string): string {
  const header = [
    "rank",
    "name",
    "kind",
    "latitude",
    "longitude",
    "covered_by_pre1931_map",
    "haunting_score",
    "level",
    "reasons",
    "osm_source",
    "map_sources",
  ];
  const lines = rows.map((r, i) =>
    [
      i + 1,
      r.place.name ?? "(unnamed)",
      PLACE_KIND_LABEL[r.place.kind],
      r.place.lat.toFixed(6),
      r.place.lon.toFixed(6),
      r.covered ? "yes" : "no",
      r.score,
      r.level,
      r.reasons.join(" | "),
      osmUrl(r.place.id),
      r.sheetSources.join(" "),
    ]
      .map(q)
      .join(","),
  );
  return (
    [
      header.join(","),
      ...lines,
      "",
      q(
        "Sources: OpenStreetMap contributors (ODbL); Library of Congress Sanborn maps via OldInsuranceMaps; EPA FRS and UST Finder (2018-2021 snapshot).",
      ),
      q(disclaimer),
    ].join("\n") + "\n"
  );
}
