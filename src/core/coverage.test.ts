import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  editionYears,
  nearestCovered,
  sheetsCovering,
  type CoverageSheet,
} from "./coverage";
import { pointInBounds } from "./geo";
import { bounds, editionYear, lonLat } from "@/test/arbitraries";

const sheet = (): fc.Arbitrary<CoverageSheet> =>
  fc.record({ id: fc.uuid(), year: editionYear(), bounds: bounds() });

describe("sheetsCovering", () => {
  it("property: every returned sheet contains the point", () => {
    fc.assert(
      fc.property(fc.array(sheet(), { maxLength: 30 }), lonLat(), (sheets, p) => {
        for (const s of sheetsCovering(sheets, p))
          expect(pointInBounds(p, s.bounds)).toBe(true);
      }),
    );
  });

  it("property: never returns an edition after 1930", () => {
    fc.assert(
      fc.property(fc.array(sheet(), { maxLength: 30 }), lonLat(), (sheets, p) => {
        for (const s of sheetsCovering(sheets, p))
          expect(s.year).toBeLessThanOrEqual(1930);
      }),
    );
  });

  it("property: finds every pre-1931 sheet whose box holds the point", () => {
    fc.assert(
      fc.property(fc.array(sheet(), { minLength: 1, maxLength: 30 }), (sheets) => {
        const target = sheets[0];
        const p: [number, number] = [
          (target.bounds[0] + target.bounds[2]) / 2,
          (target.bounds[1] + target.bounds[3]) / 2,
        ];
        const ids = sheetsCovering(sheets, p).map((s) => s.id);
        if (target.year <= 1930) expect(ids).toContain(target.id);
        else expect(ids).not.toContain(target.id);
      }),
    );
  });
});

describe("editionYears", () => {
  it("property: sorted ascending, no duplicates, only years <= 1930", () => {
    fc.assert(
      fc.property(fc.array(sheet(), { maxLength: 30 }), (sheets) => {
        const ys = editionYears(sheets);
        expect(ys).toEqual([...new Set(ys)].sort((a, b) => a - b));
        expect(ys.every((y) => y <= 1930)).toBe(true);
      }),
    );
  });
});

describe("nearestCovered", () => {
  it("returns null with no public-domain sheets", () => {
    expect(
      nearestCovered([{ id: "a", year: 1950, bounds: [0, 0, 1, 1] }], [5, 5]),
    ).toBeNull();
  });

  it("property: no other pre-1931 sheet is closer than the one returned", () => {
    fc.assert(
      fc.property(
        fc.array(sheet(), { minLength: 1, maxLength: 20 }),
        lonLat(),
        (sheets, p) => {
          const n = nearestCovered(sheets, p);
          const pd = sheets.filter((s) => s.year <= 1930);
          if (pd.length === 0) {
            expect(n).toBeNull();
            return;
          }
          expect(n).not.toBeNull();
          for (const s of pd) {
            const other = nearestCovered([s], p)!;
            expect(n!.distanceMeters).toBeLessThanOrEqual(other.distanceMeters);
          }
        },
      ),
    );
  });
});
