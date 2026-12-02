import type { LonLat } from "./geo";
import type { HazardCategory } from "./hazard";

/** Typical story height for the period, in metres (FEATURES.md F6). */
export const STORY_HEIGHT_M = 3.5;

/** Height of an extruded ghost building. Unknown or invalid story counts count as one story. */
export function heightMeters(stories: number | null): number {
  const s =
    typeof stories === "number" && Number.isInteger(stories) && stories >= 1
      ? stories
      : 1;
  return s * STORY_HEIGHT_M;
}

export function isClosedRing(ring: LonLat[]): boolean {
  if (ring.length < 4) return false;
  const a = ring[0];
  const b = ring[ring.length - 1];
  return a[0] === b[0] && a[1] === b[1];
}

const cross = (o: LonLat, a: LonLat, b: LonLat) =>
  (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

function segmentsCross(p1: LonLat, p2: LonLat, p3: LonLat, p4: LonLat): boolean {
  const d1 = cross(p3, p4, p1);
  const d2 = cross(p3, p4, p2);
  const d3 = cross(p1, p2, p3);
  const d4 = cross(p1, p2, p4);
  return (
    ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) &&
    ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))
  );
}

/** Closed ring whose non-adjacent edges never cross, with non-zero area. */
export function isSimpleRing(ring: LonLat[]): boolean {
  if (!isClosedRing(ring)) return false;
  const n = ring.length - 1;
  // Shoelace relative to the first vertex: absolute lon/lat (~-83, 40) would
  // lose a small footprint's area to rounding.
  const [ox, oy] = ring[0];
  let area = 0;
  for (let i = 0; i < n; i++)
    area +=
      (ring[i][0] - ox) * (ring[i + 1][1] - oy) -
      (ring[i + 1][0] - ox) * (ring[i][1] - oy);
  if (area === 0) return false;
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      if (j === i + 1 || (i === 0 && j === n - 1)) continue; // adjacent edges
      if (segmentsCross(ring[i], ring[i + 1], ring[j], ring[j + 1])) return false;
    }
  return true;
}

/** Sanborn legend colours (pink brick, yellow frame, blue stone, grey iron); ghost-white otherwise. */
export const MATERIAL_COLOR: Record<string, string> = {
  brick: "#f9a8d4",
  frame: "#fde68a",
  stone: "#93c5fd",
  iron: "#cbd5e1",
  unknown: "#e5e7eb",
};
export const HAZARD_COLOR = "#fb7185";

export type GhostInput = {
  sheetId: string;
  year: number;
  label: string;
  category: HazardCategory;
  /** Sanborn material (brick, frame, stone, iron, unknown); other values render ghost-white. */
  material: string;
  stories: number | null;
  confidence: number;
  uncertain: boolean;
  footprint: LonLat[];
  evidenceCropUrl: string;
};

export type GhostFeature = {
  type: "Feature";
  id: number;
  properties: {
    index: number;
    height: number;
    color: string;
    hazard: boolean;
    label: string;
    year: number;
  };
  geometry: { type: "Polygon"; coordinates: LonLat[][] };
};

/** GeoJSON for MapLibre fill-extrusion. `index` points back into the input. */
export function ghostBuildings(uses: GhostInput[]): {
  type: "FeatureCollection";
  features: GhostFeature[];
} {
  const features: GhostFeature[] = [];
  uses.forEach((u, index) => {
    if (!isSimpleRing(u.footprint)) return;
    const hazard = u.category !== "none" && !u.uncertain;
    features.push({
      type: "Feature",
      id: index,
      properties: {
        index,
        height: heightMeters(u.stories),
        color: hazard
          ? HAZARD_COLOR
          : (MATERIAL_COLOR[u.material] ?? MATERIAL_COLOR.unknown),
        hazard,
        label: u.label,
        year: u.year,
      },
      geometry: { type: "Polygon", coordinates: [u.footprint] },
    });
  });
  return { type: "FeatureCollection", features };
}
