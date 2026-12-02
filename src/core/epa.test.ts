import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  EPA_PROGRAMS,
  flagSharedCoordinates,
  matchHazardsToEpa,
  MATCH_RADIUS_M,
  redactPrivate,
  WITHHELD,
  withinRadius,
  type EpaRecord,
} from "./epa";
import { haversineMeters, type LonLat } from "./geo";
import { HAZARD_CATEGORIES } from "./hazard";
import type { ScoredHazard } from "./score";

const near = (p: LonLat, maxDeg = 0.01) =>
  fc
    .tuple(
      fc.double({ min: -maxDeg, max: maxDeg, noNaN: true }),
      fc.double({ min: -maxDeg, max: maxDeg, noNaN: true }),
    )
    .map(([dx, dy]) => [p[0] + dx, p[1] + dy] as LonLat);

const CENTER: LonLat = [-83.0007, 39.9622];

const record = (): fc.Arbitrary<EpaRecord> =>
  fc
    .record({
      id: fc.uuid(),
      program: fc.constantFrom(...EPA_PROGRAMS),
      name: fc.string({ minLength: 1, maxLength: 20 }),
      address: fc.string({ maxLength: 20 }),
      status: fc.string({ maxLength: 12 }),
      lon: fc.constant(0),
      lat: fc.constant(0),
      url: fc.constant("https://www.epa.gov/ust/ust-finder"),
      locationApproximate: fc.boolean(),
    })
    .chain((r) => near(CENTER).map(([lon, lat]) => ({ ...r, lon, lat })));

describe("withinRadius", () => {
  it("property: returned records are always within the requested radius", () => {
    fc.assert(
      fc.property(
        fc.array(record(), { maxLength: 20 }),
        fc.integer({ min: 1, max: 2000 }),
        (rs, r) => {
          for (const x of withinRadius(rs, CENTER, r)) {
            expect(x.distanceMeters).toBeLessThanOrEqual(r);
            expect(x.distanceMeters).toBeCloseTo(
              haversineMeters(CENTER, [x.lon, x.lat]),
              6,
            );
          }
        },
      ),
    );
  });

  it("property: keeps every record inside the radius, sorted by distance", () => {
    fc.assert(
      fc.property(
        fc.array(record(), { maxLength: 20 }),
        fc.integer({ min: 1, max: 2000 }),
        (rs, r) => {
          const got = withinRadius(rs, CENTER, r);
          const inside = rs.filter((x) => haversineMeters(CENTER, [x.lon, x.lat]) <= r);
          expect(got.length).toBe(inside.length);
          for (let i = 1; i < got.length; i++)
            expect(got[i].distanceMeters).toBeGreaterThanOrEqual(
              got[i - 1].distanceMeters,
            );
        },
      ),
    );
  });
});

describe("flagSharedCoordinates", () => {
  it("flags records that share a point with a different address (real UST Finder case)", () => {
    const base = {
      program: "UST" as const,
      status: "Closed UST(s)",
      url: "u",
      locationApproximate: false,
    };
    const out = flagSharedCoordinates([
      {
        ...base,
        id: "1",
        name: "KOBACKER CO.",
        address: "6606 TUSSING RD",
        lat: 39.9611,
        lon: -82.9988,
      },
      {
        ...base,
        id: "2",
        name: "XTEK, INCORPORATED",
        address: "211 TOWNSHIP AVE",
        lat: 39.9611,
        lon: -82.9988,
      },
      {
        ...base,
        id: "3",
        name: "GALBREATH CO.",
        address: "65 E STATE ST",
        lat: 39.96025,
        lon: -82.99845,
      },
    ]);
    expect(out.map((r) => r.locationApproximate)).toEqual([true, true, false]);
  });

  it("property: never unflags, and a unique coordinate is never flagged", () => {
    fc.assert(
      fc.property(fc.array(record(), { maxLength: 15 }), (rs) => {
        const out = flagSharedCoordinates(rs);
        expect(out).toHaveLength(rs.length);
        out.forEach((r, i) => {
          if (rs[i].locationApproximate) expect(r.locationApproximate).toBe(true);
          const sameSpot = rs.filter((x) => x.lat === rs[i].lat && x.lon === rs[i].lon);
          if (sameSpot.length === 1)
            expect(r.locationApproximate).toBe(rs[i].locationApproximate);
        });
      }),
    );
  });
});

describe("redactPrivate", () => {
  it("withholds names and addresses of private residences", () => {
    expect(
      redactPrivate({ name: "UNKNOWN (OREM RESIDENCE)", address: "6082 OLD RT 8 RD" }),
    ).toEqual(WITHHELD);
    expect(redactPrivate({ name: "GALBREATH CO.", address: "65 E STATE ST" })).toEqual({
      name: "GALBREATH CO.",
      address: "65 E STATE ST",
    });
  });

  it("withholds person-named records and residences flagged in the address", () => {
    expect(redactPrivate({ name: "SMITH, JOHN", address: "12 ELM ST" })).toEqual(
      WITHHELD,
    );
    expect(redactPrivate({ name: "SMITH, JOHN A.", address: "12 ELM ST" })).toEqual(
      WITHHELD,
    );
    expect(
      redactPrivate({ name: "J SMITH", address: "12 ELM ST (PRIVATE RESIDENCE)" }),
    ).toEqual(WITHHELD);
  });

  it("keeps businesses whose names contain 'home' or look like 'NAME, NAME'", () => {
    for (const name of [
      "HOME DEPOT #3801",
      "WESLEY GLEN NURSING HOME",
      "SMITH, BROS",
      "MILLER, INC",
    ])
      expect(redactPrivate({ name, address: "1 MAIN ST" }).name).toBe(name);
  });

  it("property: a redacted record keeps neither its name nor its address", () => {
    fc.assert(
      fc.property(
        fc.string({ maxLength: 30 }),
        fc.string({ maxLength: 30 }),
        fc.constantFrom("", " RESIDENCE", " (PRIVATE)", " residential"),
        (name, address, mark) => {
          for (const input of [
            { name: name + mark, address },
            { name, address: address + mark },
          ]) {
            const out = redactPrivate(input);
            if (mark) expect(out).toEqual(WITHHELD);
            if (out.name === WITHHELD.name) expect(out.address).toBe(WITHHELD.address);
            else expect(out).toEqual(input);
          }
        },
      ),
    );
  });
});

describe("matchHazardsToEpa", () => {
  const hazard = (): fc.Arbitrary<ScoredHazard> =>
    fc.record({
      id: fc.uuid(),
      label: fc.string({ maxLength: 10 }),
      category: fc.constantFrom(...HAZARD_CATEGORIES),
      distanceMeters: fc.double({ min: 0, max: 300, noNaN: true }),
      years: fc.constant([1921]),
      confidence: fc.double({ min: 0.6, max: 1, noNaN: true }),
      epaMatch: fc.constant(null),
      center: near(CENTER, 0.002),
    });

  it("property: a match is never approximate, is compatible, and within the match radius", () => {
    fc.assert(
      fc.property(
        fc.array(hazard(), { maxLength: 6 }),
        fc.array(record(), { maxLength: 12 }),
        (hs, rs) => {
          const out = matchHazardsToEpa(hs, rs);
          expect(out).toHaveLength(hs.length);
          out.forEach((h, i) => {
            expect({ ...h, epaMatch: null, epaRecordId: undefined }).toEqual({
              ...hs[i],
              epaMatch: null,
              epaRecordId: undefined,
            });
            if (!h.epaMatch) return;
            const r = rs.find((x) => x.id === h.epaRecordId)!;
            expect(r.locationApproximate).toBe(false);
            expect(h.category).not.toBe("none");
            expect(haversineMeters(h.center!, [r.lon, r.lat])).toBeLessThanOrEqual(
              MATCH_RADIUS_M,
            );
          });
        },
      ),
    );
  });
});
