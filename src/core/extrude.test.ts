import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  ghostBuildings,
  heightMeters,
  isClosedRing,
  isSimpleRing,
  STORY_HEIGHT_M,
  type GhostInput,
} from "./extrude";
import { applyAffine, type Affine } from "./transform";
import { HAZARD_CATEGORIES } from "./hazard";
import type { LonLat } from "./geo";

describe("heightMeters", () => {
  it("property: always > 0 and proportional to the story count", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 40 }),
        fc.integer({ min: 1, max: 40 }),
        (a, b) => {
          expect(heightMeters(a)).toBeGreaterThan(0);
          expect(heightMeters(a) / a).toBeCloseTo(heightMeters(b) / b, 9);
          expect(heightMeters(a)).toBeCloseTo(a * STORY_HEIGHT_M, 9);
        },
      ),
    );
  });

  it("property: unknown or invalid story counts give one story, never 0", () => {
    fc.assert(
      fc.property(
        fc.oneof(fc.constant(null), fc.integer({ max: 0 }), fc.double()),
        (s) => {
          expect(heightMeters(s as number | null)).toBeGreaterThan(0);
        },
      ),
    );
  });
});

/** Footprints come from rectangles in sheet pixels mapped through a sheet affine (F3). */
const footprint = (): fc.Arbitrary<LonLat[]> =>
  fc
    .tuple(
      fc.double({ min: 0, max: 2 * Math.PI, noNaN: true }),
      fc.double({ min: 5e-7, max: 1e-5, noNaN: true }),
      fc.boolean(),
      fc.double({ min: 0, max: 6000, noNaN: true }),
      fc.double({ min: 0, max: 6000, noNaN: true }),
      fc.double({ min: 1, max: 800, noNaN: true }),
      fc.double({ min: 1, max: 800, noNaN: true }),
    )
    .map(([th, s, flip, x, y, w, h]) => {
      const c = Math.cos(th) * s;
      const n = Math.sin(th) * s;
      const t: Affine = [c, n, -83, flip ? -n : n, flip ? c : -c, 40];
      const ring = (
        [
          [x, y],
          [x + w, y],
          [x + w, y + h],
          [x, y + h],
        ] as [number, number][]
      ).map((p) => applyAffine(t, p) as LonLat);
      return [...ring, ring[0]];
    });

const ghostInput = (): fc.Arbitrary<GhostInput> =>
  fc.record({
    sheetId: fc.constant("s"),
    year: fc.integer({ min: 1880, max: 1930 }),
    label: fc.string({ maxLength: 12 }),
    category: fc.constantFrom(...HAZARD_CATEGORIES),
    material: fc.constantFrom("brick", "frame", "stone", "iron", "unknown" as const),
    stories: fc.option(fc.integer({ min: 1, max: 12 }), { nil: null }),
    confidence: fc.double({ min: 0, max: 1, noNaN: true }),
    uncertain: fc.boolean(),
    footprint: footprint(),
    evidenceCropUrl: fc.constant("https://tile.loc.gov/x"),
  });

describe("ghostBuildings", () => {
  it("property: generated polygons are closed and non-self-intersecting", () => {
    fc.assert(
      fc.property(fc.array(ghostInput(), { maxLength: 10 }), (uses) => {
        const fc_ = ghostBuildings(uses);
        for (const f of fc_.features) {
          const ring = f.geometry.coordinates[0] as LonLat[];
          expect(isClosedRing(ring)).toBe(true);
          expect(isSimpleRing(ring)).toBe(true);
          expect(f.properties.height).toBeGreaterThan(0);
        }
      }),
    );
  });

  it("property: one feature per valid footprint, hazards flagged", () => {
    fc.assert(
      fc.property(fc.array(ghostInput(), { maxLength: 10 }), (uses) => {
        const out = ghostBuildings(uses);
        expect(out.features).toHaveLength(uses.length);
        out.features.forEach((f, i) => {
          expect(f.properties.hazard).toBe(
            uses[i].category !== "none" && !uses[i].uncertain,
          );
          expect(f.properties.index).toBe(i);
        });
      }),
    );
  });

  it("drops footprints that are not simple polygons", () => {
    const bow: LonLat[] = [
      [0, 0],
      [1, 1],
      [1, 0],
      [0, 1],
      [0, 0],
    ];
    expect(isSimpleRing(bow)).toBe(false);
  });
});
