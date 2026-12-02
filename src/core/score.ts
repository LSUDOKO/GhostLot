import { haversineMeters, type LonLat } from "./geo";
import type { HazardCategory } from "./hazard";
import { MIN_CONFIDENCE } from "./reading";

export type Level = "calm" | "uneasy" | "haunted" | "cursed";

/** One past use that may count toward the score. */
export type ScoredHazard = {
  id: string;
  label: string;
  category: HazardCategory;
  distanceMeters: number;
  /** Edition years in which it appears, ascending. */
  years: number[];
  confidence: number;
  /** Short description of a matching EPA record, or null. */
  epaMatch: string | null;
  /** Centre of the old footprint, for EPA matching (F4). */
  center?: LonLat;
};

export type Reason = {
  id: string;
  label: string;
  category: HazardCategory;
  distanceMeters: number;
  years: number[];
  confidence: number;
  epaMatch: string | null;
  /** This item's own contribution on a 0..100 scale (before combining). */
  points: number;
};

export type HauntingScore = { score: number; level: Level; reasons: Reason[] };

/**
 * Relative concern by past use, from ASTM E1527 practice and EPA guidance on
 * common historic contaminant sources. A screening heuristic, not a risk model.
 */
export const CATEGORY_WEIGHT: Record<HazardCategory, number> = {
  manufactured_gas_plant: 1,
  fuel_storage: 0.9,
  gas_station: 0.9,
  dry_cleaning: 0.9,
  chemical_works: 0.9,
  foundry_metal: 0.7,
  tannery: 0.7,
  paint_varnish: 0.7,
  auto_repair: 0.7,
  rail_yard: 0.6,
  printing: 0.5,
  none: 0,
};

/** Full weight within 25 m, falling linearly to 0 at 400 m. Non-increasing in d. */
export function proximityFactor(d: number): number {
  if (!(d >= 0)) return 0;
  if (d <= 25) return 1;
  if (d >= 400) return 0;
  return 1 - (d - 25) / 375;
}

/** Longer documented use weighs more: 0.7 for one edition up to 1 for 30+ years. */
export function durationFactor(years: number[]): number {
  if (years.length === 0) return 0;
  const span = Math.max(...years) - Math.min(...years);
  return 0.7 + 0.3 * Math.min(1, Math.max(0, span) / 30);
}

/** A matching EPA record raises concern by a quarter. */
export const EPA_BOOST = 1.25;

export function levelFor(score: number): Level {
  if (score < 25) return "calm";
  if (score < 50) return "uneasy";
  if (score < 75) return "haunted";
  return "cursed";
}

function contribution(h: ScoredHazard): number {
  const c =
    CATEGORY_WEIGHT[h.category] *
    proximityFactor(h.distanceMeters) *
    durationFactor(h.years) *
    h.confidence *
    (h.epaMatch ? EPA_BOOST : 1);
  return Math.min(1, Math.max(0, c));
}

/**
 * Combine hazards as independent concerns: 100 * (1 - prod(1 - c_i)).
 * Uncertain items are dropped first; factors are multiplied in sorted order so
 * the result does not depend on input order, even in floating point.
 */
export function hauntingScore(hazards: ScoredHazard[]): HauntingScore {
  const counted = hazards
    .filter((h) => h.confidence >= MIN_CONFIDENCE && h.category !== "none")
    .map((h) => ({ h, c: contribution(h) }))
    .filter((x) => x.c > 0);
  const remaining = counted
    .map((x) => 1 - x.c)
    .sort((a, b) => a - b)
    .reduce((acc, f) => acc * f, 1);
  const score = Math.round(100 * (1 - remaining));
  const reasons: Reason[] = counted
    .map(({ h, c }) => ({
      id: h.id,
      label: h.label,
      category: h.category,
      distanceMeters: h.distanceMeters,
      years: h.years,
      confidence: h.confidence,
      epaMatch: h.epaMatch,
      points: Math.max(1, Math.round(100 * c)),
    }))
    .sort(
      (a, b) =>
        b.points - a.points ||
        a.distanceMeters - b.distanceMeters ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
  return { score, level: levelFor(score), reasons };
}

type UseLike = {
  sheetId: string;
  year: number;
  label: string;
  category: HazardCategory;
  confidence: number;
  distanceMeters: number;
  footprint: LonLat[];
};

/** Footprints of the same use in different editions within this distance are merged. */
export const SAME_PLACE_M = 20;

const centroid = (ring: LonLat[]): LonLat => {
  const pts = ring.length > 1 ? ring.slice(0, -1) : ring;
  return [
    pts.reduce((s, p) => s + p[0], 0) / pts.length,
    pts.reduce((s, p) => s + p[1], 0) / pts.length,
  ];
};

/**
 * Merge confident hazard readings of the same category at the same place
 * across editions, so years of use can be counted. Uncertain readings are not
 * grouped (they must not change the score).
 */
export function groupHazards(uses: UseLike[]): ScoredHazard[] {
  const items = uses
    .filter((u) => u.category !== "none" && u.confidence >= MIN_CONFIDENCE)
    .map((u) => ({ u, c: centroid(u.footprint) }))
    .sort(
      (a, b) =>
        a.u.category.localeCompare(b.u.category) ||
        a.u.year - b.u.year ||
        a.u.distanceMeters - b.u.distanceMeters ||
        a.u.label.localeCompare(b.u.label),
    );
  const groups: { cat: HazardCategory; c: LonLat; members: UseLike[] }[] = [];
  for (const { u, c } of items) {
    const g = groups.find(
      (g) => g.cat === u.category && haversineMeters(g.c, c) <= SAME_PLACE_M,
    );
    if (g) g.members.push(u);
    else groups.push({ cat: u.category, c, members: [u] });
  }
  return groups.map((g, i) => {
    const latest = [...g.members].sort(
      (a, b) => b.year - a.year || b.confidence - a.confidence,
    )[0];
    return {
      id: `${g.cat}:${latest.sheetId}:${i}`,
      label: latest.label,
      category: g.cat,
      distanceMeters: Math.min(...g.members.map((m) => m.distanceMeters)),
      years: [...new Set(g.members.map((m) => m.year))].sort((a, b) => a - b),
      confidence: Math.max(...g.members.map((m) => m.confidence)),
      epaMatch: null,
      center: g.c,
    };
  });
}
