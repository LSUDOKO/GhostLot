import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  classifyRgb,
  components,
  greedyRects,
  INK,
  lampSpots,
  NONE,
  openSpot,
  reconstruct,
  splitBlock,
  SPLIT_M2,
  storiesFor,
  MATERIALS,
} from "./reconstruct";

describe("classifyRgb", () => {
  // Pixels sampled from 1921-22 Columbus sheets (OldInsuranceMaps.net).
  it.each([
    ["paper", [241, 232, 217], NONE],
    ["paper (downtown sheet)", [238, 229, 212], NONE],
    ["brick pink", [222, 172, 171], 1],
    ["brick pink, dark", [161, 111, 112], 1],
    ["frame yellow", [232, 211, 154], 2],
    ["frame yellow, garage", [237, 218, 162], 2],
    ["stone blue-grey", [112, 116, 127], 3],
    ["fireproof brown", [96, 82, 69], 4],
    ["black ink", [30, 28, 26], INK],
  ] as const)("%s", (_, [r, g, b], want) => {
    expect(classifyRgb(r, g, b)).toBe(want);
  });
});

/** RGBA image of `n`x`n` paper pixels with filled rectangles. */
function paint(n: number, rects: [number, number, number, number, number[]][]) {
  const px = new Uint8ClampedArray(n * n * 4);
  for (let i = 0; i < n * n; i++) px.set([241, 232, 217, 255], i * 4);
  for (const [x0, y0, w, h, rgb] of rects)
    for (let y = y0; y < y0 + h; y++)
      for (let x = x0; x < x0 + w; x++) px.set([...rgb, 255], (y * n + x) * 4);
  return px;
}

describe("reconstruct", () => {
  it("finds a brick and a frame building with the right areas and places", () => {
    // 100 px = 50 m, so 2 px per metre.
    const img = paint(100, [
      [10, 10, 20, 30, [222, 172, 171]], // brick 10 m x 15 m, north-west
      [60, 60, 16, 16, [232, 211, 154]], // frame 8 m x 8 m, south-east
      [18, 20, 4, 2, [30, 28, 26]], // lettering inside the brick building
    ]);
    const bs = reconstruct(img, 100, 50, 1).buildings;
    expect(bs.map((b) => b.material).sort()).toEqual(["brick", "frame"]);
    const brick = bs.find((b) => b.material === "brick")!;
    expect(brick.area).toBe(150);
    const frame = bs.find((b) => b.material === "frame")!;
    expect(frame.area).toBe(64);
    const e = Math.min(...frame.boxes.map((x) => x.e0));
    const n = Math.max(...frame.boxes.map((x) => x.n1));
    expect([e, n]).toEqual([5, -5]); // x 60 px = 30 m from west edge = +5 m east
  });

  it("drops specks smaller than a building", () => {
    const img = paint(100, [[50, 50, 4, 4, [222, 172, 171]]]); // 2 m x 2 m
    expect(reconstruct(img, 100, 50, 1).buildings).toEqual([]);
  });

  it("ignores pixels outside the sheet mask (alpha 0)", () => {
    const img = paint(100, [[10, 10, 40, 40, [222, 172, 171]]]);
    for (let i = 3; i < img.length; i += 4) img[i] = 0;
    expect(reconstruct(img, 100, 50, 1).buildings).toEqual([]);
  });
});

describe("greedyRects", () => {
  it("property: rectangles tile every labelled cell exactly once, one label each", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: 1, max: 12 }),
        fc.array(fc.integer({ min: 0, max: 3 }), { minLength: 144, maxLength: 144 }),
        (cols, rows, raw) => {
          const cells = Uint8Array.from(raw.slice(0, cols * rows));
          const { labels } = components({ cols, rows, cells });
          const seen = new Uint8Array(cols * rows);
          for (const r of greedyRects(labels, cols, rows))
            for (let y = r.y; y < r.y + r.h; y++)
              for (let x = r.x; x < r.x + r.w; x++) {
                const i = y * cols + x;
                expect(labels[i]).toBe(r.label);
                seen[i]++;
              }
          for (let i = 0; i < cols * rows; i++)
            expect(seen[i]).toBe(labels[i] >= 0 ? 1 : 0);
        },
      ),
    );
  });
});

describe("storiesFor", () => {
  it("property: always a whole number of stories between 1 and 7", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...MATERIALS),
        fc.double({ min: 0, max: 1e5, noNaN: true }),
        fc.integer(),
        (m, a, s) => {
          const n = storiesFor(m, a, s);
          expect(Number.isInteger(n)).toBe(true);
          expect(n).toBeGreaterThanOrEqual(1);
          expect(n).toBeLessThanOrEqual(7);
        },
      ),
    );
  });
});

describe("openSpot and lampSpots", () => {
  // 100 px = 50 m; a brick block fills the middle 20 m x 20 m.
  const img = paint(100, [[30, 30, 40, 40, [222, 172, 171]]]);
  const { grid } = reconstruct(img, 100, 50, 1);

  it("never starts the viewer inside a building", () => {
    const [e, n] = openSpot(grid, 50)!;
    expect(Math.abs(e) > 10 || Math.abs(n) > 10).toBe(true);
  });

  it("starts on a street beside the block rather than out in the open", () => {
    const [e, n] = openSpot(grid, 50)!;
    expect(Math.max(Math.abs(e), Math.abs(n))).toBeLessThan(10 + 8 + 1);
  });

  it("returns null when everything is built over", () => {
    const full = reconstruct(paint(20, [[0, 0, 20, 20, [222, 172, 171]]]), 20, 20, 1);
    expect(openSpot(full.grid, 20)).toBeNull();
  });

  it("puts lamps on open ground close to the block, never inside it", () => {
    const lamps = lampSpots(grid, 50, 10);
    expect(lamps.length).toBeGreaterThan(0);
    for (const [e, n] of lamps) {
      expect(Math.abs(e) > 10 || Math.abs(n) > 10).toBe(true);
      expect(Math.max(Math.abs(e), Math.abs(n))).toBeLessThan(16);
    }
  });
});

describe("splitBlock", () => {
  const block = {
    material: "brick" as const,
    stories: 3,
    area: 60 * 20,
    boxes: [
      { e0: 0, e1: 60, n0: 0, n1: 10 },
      { e0: 0, e1: 60, n0: 10, n1: 20 },
    ],
  };

  it("leaves small buildings alone", () => {
    const small = { ...block, area: SPLIT_M2, boxes: [{ e0: 0, e1: 30, n0: 0, n1: 10 }] };
    expect(splitBlock(small, 1)).toEqual([small]);
  });

  it("property: parcels keep the block's area and are 8-16 m wide along the long side", () => {
    fc.assert(
      fc.property(fc.integer(), (seed) => {
        const ps = splitBlock(block, seed);
        expect(ps.length).toBeGreaterThan(2);
        expect(ps.reduce((t, p) => t + p.area, 0)).toBeCloseTo(block.area, 6);
        for (const p of ps.slice(0, -1)) {
          const w =
            Math.max(...p.boxes.map((b) => b.e1)) - Math.min(...p.boxes.map((b) => b.e0));
          expect(w).toBeGreaterThanOrEqual(8);
          expect(w).toBeLessThanOrEqual(16);
          expect(p.material).toBe("brick");
        }
      }),
    );
  });
});
