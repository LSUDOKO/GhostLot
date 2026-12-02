import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { groupHazards, hauntingScore, levelFor, type ScoredHazard } from "./score";
import { HAZARD_CATEGORIES } from "./hazard";

const hazard = (): fc.Arbitrary<ScoredHazard> =>
  fc.record({
    id: fc.uuid(),
    label: fc.string({ maxLength: 20 }),
    category: fc.constantFrom(...HAZARD_CATEGORIES),
    distanceMeters: fc.double({ min: 0, max: 2000, noNaN: true }),
    years: fc
      .uniqueArray(fc.integer({ min: 1867, max: 1930 }), { minLength: 1, maxLength: 4 })
      .map((ys) => ys.sort((a, b) => a - b)),
    confidence: fc.double({ min: 0, max: 1, noNaN: true }),
    epaMatch: fc.option(fc.string({ minLength: 1, maxLength: 20 }), { nil: null }),
  });

const hazards = () => fc.array(hazard(), { maxLength: 12 });

describe("hauntingScore", () => {
  it("property: bounded, score is an integer within 0..100", () => {
    fc.assert(
      fc.property(hazards(), (hs) => {
        const { score } = hauntingScore(hs);
        expect(Number.isInteger(score)).toBe(true);
        expect(score).toBeGreaterThanOrEqual(0);
        expect(score).toBeLessThanOrEqual(100);
      }),
    );
  });

  it("property: monotonic, adding a hazard never lowers the score", () => {
    fc.assert(
      fc.property(hazards(), hazard(), (hs, h) => {
        expect(hauntingScore([...hs, h]).score).toBeGreaterThanOrEqual(
          hauntingScore(hs).score,
        );
      }),
    );
  });

  it("property: moving a hazard farther away never raises the score", () => {
    fc.assert(
      fc.property(
        hazards(),
        hazard(),
        fc.double({ min: 0, max: 2000, noNaN: true }),
        (hs, h, extra) => {
          const near = hauntingScore([...hs, h]).score;
          const far = hauntingScore([
            ...hs,
            { ...h, distanceMeters: h.distanceMeters + extra },
          ]).score;
          expect(far).toBeLessThanOrEqual(near);
        },
      ),
    );
  });

  it("property: uncertain items (confidence < 0.6) never change the score", () => {
    fc.assert(
      fc.property(
        hazards(),
        hazard(),
        fc.double({ min: 0, max: 0.6, maxExcluded: true, noNaN: true }),
        (hs, h, conf) => {
          const before = hauntingScore(hs);
          const after = hauntingScore([...hs, { ...h, confidence: conf }]);
          expect(after.score).toBe(before.score);
          expect(after.reasons).toEqual(before.reasons);
        },
      ),
    );
  });

  it("property: order-independent, shuffling the input gives the same result", () => {
    fc.assert(
      fc.property(
        hazards().chain((hs) =>
          fc.tuple(
            fc.constant(hs),
            fc.shuffledSubarray(hs, { minLength: hs.length, maxLength: hs.length }),
          ),
        ),
        ([hs, shuffled]) => {
          expect(hauntingScore(shuffled)).toEqual(hauntingScore(hs));
        },
      ),
    );
  });

  it("property: every counted factor is listed as a reason", () => {
    fc.assert(
      fc.property(hazards(), (hs) => {
        const r = hauntingScore(hs);
        // A confident hazard contributes exactly when it is closer than 400 m.
        const expected = hs
          .filter(
            (h) => h.confidence >= 0.6 && h.category !== "none" && h.distanceMeters < 400,
          )
          .map((h) => h.id)
          .sort();
        expect(r.reasons.map((x) => x.id).sort()).toEqual(expected);
        for (const x of r.reasons) expect(x.points).toBeGreaterThan(0);
        if (r.score > 0) expect(r.reasons.length).toBeGreaterThan(0);
      }),
    );
  });

  it("is 0 and calm with nothing found", () => {
    expect(hauntingScore([])).toEqual({ score: 0, level: "calm", reasons: [] });
  });

  it("a gasoline tank on the lot, seen 1905-1922, with an EPA tank record, is cursed", () => {
    const r = hauntingScore([
      {
        id: "a",
        label: "GASOLINE TANK",
        category: "fuel_storage",
        distanceMeters: 0,
        years: [1905, 1922],
        confidence: 0.9,
        epaMatch: "UST Finder: leaking tank",
      },
    ]);
    expect(r.level).toBe("cursed");
  });
});

describe("levelFor", () => {
  it("property: levels are ordered by score", () => {
    const order = ["calm", "uneasy", "haunted", "cursed"];
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 100 }),
        fc.integer({ min: 0, max: 100 }),
        (a, b) => {
          if (a <= b)
            expect(order.indexOf(levelFor(a))).toBeLessThanOrEqual(
              order.indexOf(levelFor(b)),
            );
        },
      ),
    );
  });
});

describe("groupHazards", () => {
  it("merges the same use seen in several editions into one hazard with all its years", () => {
    const g = groupHazards([
      {
        sheetId: "a",
        year: 1891,
        label: "Fdy.",
        category: "foundry_metal",
        confidence: 0.8,
        distanceMeters: 30,
        footprint: [
          [-83, 40],
          [-83.0001, 40],
          [-83.0001, 40.0001],
          [-83, 40.0001],
          [-83, 40],
        ],
      },
      {
        sheetId: "b",
        year: 1921,
        label: "Foundry",
        category: "foundry_metal",
        confidence: 0.9,
        distanceMeters: 32,
        footprint: [
          [-83.00002, 40],
          [-83.00012, 40],
          [-83.00012, 40.0001],
          [-83.00002, 40.0001],
          [-83.00002, 40],
        ],
      },
      {
        sheetId: "b",
        year: 1921,
        label: "D",
        category: "none",
        confidence: 0.9,
        distanceMeters: 5,
        footprint: [
          [-83, 40],
          [-83.0001, 40],
          [-83.0001, 40.0001],
          [-83, 40.0001],
          [-83, 40],
        ],
      },
    ]);
    expect(g).toHaveLength(1);
    expect(g[0].years).toEqual([1891, 1921]);
    expect(g[0].distanceMeters).toBe(30);
  });

  it("property: never invents a hazard; years come from the inputs", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            sheetId: fc.constantFrom("a", "b"),
            year: fc.integer({ min: 1880, max: 1930 }),
            label: fc.string({ maxLength: 10 }),
            category: fc.constantFrom(...HAZARD_CATEGORIES),
            confidence: fc.double({ min: 0, max: 1, noNaN: true }),
            distanceMeters: fc.double({ min: 0, max: 500, noNaN: true }),
            footprint: fc.constant([
              [-83, 40],
              [-83.0001, 40],
              [-83.0001, 40.0001],
              [-83, 40.0001],
              [-83, 40],
            ] as [number, number][]),
          }),
          { maxLength: 10 },
        ),
        (uses) => {
          const g = groupHazards(uses);
          const hazardYears = new Set(
            uses.filter((u) => u.category !== "none").map((u) => u.year),
          );
          for (const h of g) {
            expect(h.category).not.toBe("none");
            for (const y of h.years) expect(hazardYears.has(y)).toBe(true);
          }
        },
      ),
    );
  });
});
