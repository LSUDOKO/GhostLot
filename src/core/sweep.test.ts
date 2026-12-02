import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  bboxAreaKm2,
  csvCell,
  inBox,
  placesIn,
  rankPlaces,
  splitBox,
  toCsv,
  type Place,
  type SweepRow,
} from "./sweep";
import type { Bounds } from "./geo";

const box: Bounds = [-83.01, 39.955, -82.99, 39.97];

const place = (): fc.Arbitrary<Place> =>
  fc.record({
    id: fc.integer({ min: 1, max: 60 }).map((n) => `osm:node/${n}`),
    kind: fc.constantFrom(
      "school",
      "kindergarten",
      "childcare",
      "playground",
      "park" as const,
    ),
    name: fc.option(fc.string({ maxLength: 12 }), { nil: null }),
    lon: fc.double({ min: -83.02, max: -82.98, noNaN: true }),
    lat: fc.double({ min: 39.95, max: 39.975, noNaN: true }),
  });

/** Same OSM id means same place; keep one location per id, as OSM does. */
const places = () =>
  fc.array(place(), { maxLength: 40 }).map((ps) => {
    const seen = new Map<string, Place>();
    for (const p of ps) if (!seen.has(p.id)) seen.set(p.id, p);
    return [...ps.map((p) => seen.get(p.id)!)];
  });

const subBoxes = (b: Bounds, depth: number): Bounds[] =>
  depth === 0 ? [b] : splitBox(b).flatMap((q) => subBoxes(q, depth - 1));

describe("sweep partition", () => {
  it("property: an area's results equal the union of its sub-areas (none lost, none duplicated)", () => {
    fc.assert(
      fc.property(places(), fc.integer({ min: 1, max: 3 }), (ps, depth) => {
        const whole = placesIn(ps, box)
          .map((p) => p.id)
          .sort();
        const parts = subBoxes(box, depth).flatMap((b) =>
          placesIn(ps, b, box).map((p) => p.id),
        );
        expect([...parts].sort()).toEqual(whole);
        expect(new Set(parts).size).toBe(parts.length);
      }),
    );
  });

  it("property: points on a split line belong to exactly one sub-area", () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 1, noNaN: true }), (t) => {
        const [w, s, e, n] = box;
        const midLon = (w + e) / 2;
        const p = { lon: midLon, lat: s + t * (n - s) * 0.999 };
        const hits = splitBox(box).filter((b) => inBox(p, b, box));
        expect(hits).toHaveLength(1);
      }),
    );
  });

  it("splitBox covers the box with four quarters", () => {
    const q = splitBox(box);
    expect(q).toHaveLength(4);
    expect(bboxAreaKm2(box)).toBeCloseTo(
      q.reduce((a, b) => a + bboxAreaKm2(b), 0),
      6,
    );
  });
});

describe("rankPlaces", () => {
  const row = (): fc.Arbitrary<SweepRow> =>
    fc.record({
      place: place(),
      covered: fc.boolean(),
      score: fc.option(fc.integer({ min: 0, max: 100 }), { nil: null }),
      level: fc.constant(null),
      reasons: fc.constant([]),
      sheetSources: fc.constant([]),
    });

  it("property: scored places come first, by score descending; order is stable", () => {
    fc.assert(
      // One row per place, as a sweep produces (fast-check found that two rows for
      // the same place differing only in `covered` had no stable order).
      fc.property(
        fc.uniqueArray(row(), { maxLength: 20, selector: (r) => r.place.id }),
        (rows) => {
          const r = rankPlaces(rows);
          expect(r).toHaveLength(rows.length);
          for (let i = 1; i < r.length; i++) {
            const a = r[i - 1].score;
            const b = r[i].score;
            if (a === null) expect(b).toBeNull();
            else if (b !== null) expect(a).toBeGreaterThanOrEqual(b);
          }
          expect(rankPlaces([...rows].reverse())).toEqual(r);
        },
      ),
    );
  });
});

describe("csvCell", () => {
  it("property: text never starts a cell with a formula character; numbers stay numbers", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 20 }), (s) => {
        const c = csvCell(s);
        const inner = c.startsWith('"') ? c.slice(1) : c;
        expect(/^[=+\-@\t\r]/.test(inner)).toBe(false);
        expect(/[\n\r]/.test(c) && !c.startsWith('"')).toBe(false);
      }),
    );
    expect(csvCell(-3)).toBe("-3");
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
  });
});

describe("toCsv", () => {
  it("quotes fields and always ends with the disclaimer and sources", () => {
    const csv = toCsv(
      [
        {
          place: {
            id: "osm:node/1",
            kind: "school",
            name: 'Holy "Cross", School',
            lon: -83,
            lat: 40,
          },
          covered: true,
          score: 40,
          level: "uneasy",
          reasons: ["Filling station 30 m away, 1921, confidence 0.90: +30"],
          sheetSources: ["https://oldinsurancemaps.net/layer/6155"],
        },
      ],
      "DISCLAIMER TEXT",
    );
    expect(csv).toContain('"Holy ""Cross"", School"');
    expect(csv).toContain("https://www.openstreetmap.org/node/1");
    expect(csv.trim().split("\n").at(-1)).toContain("DISCLAIMER TEXT");
  });
});
