import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  MIN_CONFIDENCE,
  reconcileCategory,
  toHistoricUses,
  type RawItem,
} from "./reading";
import { HAZARD_CATEGORIES } from "./hazard";
import { loadSheetIndex } from "@/lib/sheet-index";

// A real sheet: Columbus 1921 Vol. 1 p21 (OIM layer 6155).
const sheet = loadSheetIndex().sheets.find((s) => s.id === "oim-layer-6155")!;
const point: [number, number] = [-83.000704785988, 39.96216079065];

const rawItem = (): fc.Arbitrary<RawItem> =>
  fc.record({
    label: fc.string({ minLength: 1, maxLength: 30 }),
    category: fc.constantFrom(...HAZARD_CATEGORIES),
    material: fc.constantFrom("brick", "frame", "stone", "iron", "unknown" as const),
    stories: fc.option(fc.integer({ min: 1, max: 10 }), { nil: null }),
    bbox: fc.tuple(
      fc.double({ min: -500, max: 2000, noNaN: true }),
      fc.double({ min: -500, max: 2000, noNaN: true }),
      fc.double({ min: -500, max: 1500, noNaN: true }),
      fc.double({ min: -500, max: 1500, noNaN: true }),
    ),
    confidence: fc.double({ min: 0, max: 1, noNaN: true }),
  });

const crop: [number, number, number, number] = [4739, 498, 2000, 2000];
const seen: [number, number] = [1500, 1500];

describe("toHistoricUses", () => {
  it("property: footprints are closed rings near the crop; evidence lies on the image", () => {
    fc.assert(
      fc.property(fc.array(rawItem(), { maxLength: 8 }), (items) => {
        const uses = toHistoricUses({ sheet, crop, seen, items, point });
        expect(uses.length).toBeLessThanOrEqual(items.length);
        for (const u of uses) {
          expect(u.footprint).toHaveLength(5);
          expect(u.footprint[0]).toEqual(u.footprint[4]);
          expect(u.distanceMeters).toBeGreaterThanOrEqual(0);
          // A 2000 px crop is about 100-150 m of ground; footprints stay close.
          expect(u.distanceMeters).toBeLessThan(400);
          const [x, y, w, h] = u.evidenceRegion;
          expect(x).toBeGreaterThanOrEqual(0);
          expect(y).toBeGreaterThanOrEqual(0);
          expect(x + w).toBeLessThanOrEqual(sheet.regionOffset[0] + sheet.regionSize[0]);
          expect(y + h).toBeLessThanOrEqual(sheet.regionOffset[1] + sheet.regionSize[1]);
          expect(u.uncertain).toBe(u.confidence < MIN_CONFIDENCE);
        }
      }),
    );
  });

  it("an item covering the searched point has distance 0", () => {
    const [u] = toHistoricUses({
      sheet,
      crop,
      seen,
      point,
      items: [
        {
          label: "S",
          category: "none",
          material: "brick",
          stories: 3,
          bbox: [600, 600, 300, 300],
          confidence: 0.9,
        },
      ],
    });
    expect(u.distanceMeters).toBe(0);
  });
});

describe("reconcileCategory", () => {
  it("property: always a known category; a legend hazard in the label wins", () => {
    fc.assert(
      fc.property(fc.string(), fc.constantFrom(...HAZARD_CATEGORIES), (label, model) => {
        const c = reconcileCategory(label, model);
        expect(HAZARD_CATEGORIES).toContain(c);
      }),
    );
    expect(reconcileCategory("Gaso.", "none")).toBe("fuel_storage");
    expect(reconcileCategory("Tk.", "fuel_storage")).toBe("fuel_storage");
  });
});
