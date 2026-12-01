import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  DISCLAIMER,
  MAX_EDITION_YEAR,
  filterPublicDomainEditions,
  isPublicDomainEdition,
} from "./disclaimer";

describe("edition year rule", () => {
  it("accepts 1930 and rejects 1931", () => {
    expect(isPublicDomainEdition(1930)).toBe(true);
    expect(isPublicDomainEdition(1931)).toBe(false);
  });

  it("rejects non-integer years", () => {
    expect(isPublicDomainEdition(1905.5)).toBe(false);
    expect(isPublicDomainEdition(Number.NaN)).toBe(false);
  });

  it("property: filter never returns an edition after 1930, and keeps every earlier one", () => {
    fc.assert(
      fc.property(
        fc.array(fc.record({ year: fc.integer({ min: 1800, max: 2030 }) })),
        (sheets) => {
          const out = filterPublicDomainEditions(sheets);
          expect(out.every((s) => s.year <= MAX_EDITION_YEAR)).toBe(true);
          expect(out.length).toBe(
            sheets.filter((s) => s.year <= MAX_EDITION_YEAR).length,
          );
        },
      ),
    );
  });
});

describe("disclaimer", () => {
  it("states it is not a Phase I ESA", () => {
    expect(DISCLAIMER).toContain("not a Phase I ESA");
  });
});
