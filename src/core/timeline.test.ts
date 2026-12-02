import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { sheetsByYear, snapToEdition } from "./timeline";
import { editionYear } from "@/test/arbitraries";

const years = () =>
  fc
    .uniqueArray(editionYear(), { minLength: 1, maxLength: 12 })
    .map((ys) => ys.sort((a, b) => a - b));

describe("snapToEdition", () => {
  it("property: always returns an existing edition year", () => {
    fc.assert(
      fc.property(years(), fc.double({ noNaN: true }), (ys, v) => {
        expect(ys).toContain(snapToEdition(v, ys));
      }),
    );
  });

  it("property: an existing year snaps to itself", () => {
    fc.assert(
      fc.property(years(), fc.nat(), (ys, i) => {
        const y = ys[i % ys.length];
        expect(snapToEdition(y, ys)).toBe(y);
      }),
    );
  });

  it("property: returns the nearest year", () => {
    fc.assert(
      fc.property(years(), fc.double({ min: 1800, max: 2000, noNaN: true }), (ys, v) => {
        const got = snapToEdition(v, ys);
        for (const y of ys)
          expect(Math.abs(got - v)).toBeLessThanOrEqual(Math.abs(y - v));
      }),
    );
  });

  it("throws on an empty list", () => {
    expect(() => snapToEdition(1900, [])).toThrow();
  });
});

describe("sheetsByYear", () => {
  it("property: partitions sheets by year, pre-1931 only, years ascending", () => {
    fc.assert(
      fc.property(
        fc.array(fc.record({ id: fc.uuid(), year: editionYear() })),
        (sheets) => {
          const groups = sheetsByYear(sheets);
          const ys = groups.map((g) => g.year);
          expect(ys).toEqual([...new Set(ys)].sort((a, b) => a - b));
          const flat = groups.flatMap((g) => g.sheets);
          expect(flat.length).toBe(sheets.filter((s) => s.year <= 1930).length);
          for (const g of groups) for (const s of g.sheets) expect(s.year).toBe(g.year);
        },
      ),
    );
  });
});
