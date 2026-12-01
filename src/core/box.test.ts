import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { clampBox, cropAround, type PxBox } from "./box";

const anyBox = (): fc.Arbitrary<PxBox> =>
  fc.tuple(
    fc.double({ min: -5000, max: 5000 }),
    fc.double({ min: -5000, max: 5000 }),
    fc.double({ min: -5000, max: 5000 }),
    fc.double({ min: -5000, max: 5000 }),
  );
const size = () =>
  fc.tuple(fc.integer({ min: 1, max: 4000 }), fc.integer({ min: 1, max: 4000 }));

describe("clampBox", () => {
  it("property: after clamping, a box always lies inside the crop (or is null)", () => {
    fc.assert(
      fc.property(anyBox(), size(), (b, [w, h]) => {
        const c = clampBox(b, w, h);
        if (c === null) return;
        const [x, y, bw, bh] = c;
        expect(x).toBeGreaterThanOrEqual(0);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(bw).toBeGreaterThan(0);
        expect(bh).toBeGreaterThan(0);
        expect(x + bw).toBeLessThanOrEqual(w);
        expect(y + bh).toBeLessThanOrEqual(h);
      }),
    );
  });

  it("property: a box already inside the crop is unchanged", () => {
    fc.assert(
      fc.property(
        size().chain(([w, h]) =>
          fc
            .tuple(fc.integer({ min: 0, max: w - 1 }), fc.integer({ min: 0, max: h - 1 }))
            .chain(([x, y]) =>
              fc.tuple(
                fc.constant([w, h] as const),
                fc.constant(x),
                fc.constant(y),
                fc.integer({ min: 1, max: w - x }),
                fc.integer({ min: 1, max: h - y }),
              ),
            ),
        ),
        ([[w, h], x, y, bw, bh]) => {
          expect(clampBox([x, y, bw, bh], w, h)).toEqual([x, y, bw, bh]);
        },
      ),
    );
  });

  it("rejects non-finite input", () => {
    expect(clampBox([Number.NaN, 0, 10, 10], 100, 100)).toBeNull();
    expect(clampBox([0, 0, Infinity, 10], 100, 100)).toBeNull();
  });
});

describe("cropAround", () => {
  it("property: the crop lies inside the image, or is null when the point is off the image", () => {
    fc.assert(
      fc.property(
        size(),
        fc.tuple(
          fc.double({ min: -6000, max: 10000 }),
          fc.double({ min: -6000, max: 10000 }),
        ),
        fc.integer({ min: 16, max: 2000 }),
        ([w, h], p, half) => {
          const c = cropAround(p, half, w, h);
          const inside = p[0] >= 0 && p[1] >= 0 && p[0] < w && p[1] < h;
          if (!inside) {
            expect(c).toBeNull();
            return;
          }
          expect(c).not.toBeNull();
          const [x, y, cw, ch] = c!;
          expect(x).toBeGreaterThanOrEqual(0);
          expect(y).toBeGreaterThanOrEqual(0);
          expect(x + cw).toBeLessThanOrEqual(w);
          expect(y + ch).toBeLessThanOrEqual(h);
          expect(Number.isInteger(x) && Number.isInteger(y)).toBe(true);
          expect(Number.isInteger(cw) && Number.isInteger(ch)).toBe(true);
          // The point stays inside its crop.
          expect(p[0]).toBeGreaterThanOrEqual(x);
          expect(p[0]).toBeLessThanOrEqual(x + cw);
          expect(p[1]).toBeGreaterThanOrEqual(y);
          expect(p[1]).toBeLessThanOrEqual(y + ch);
        },
      ),
    );
  });
});
