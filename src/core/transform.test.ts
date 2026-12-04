import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  applyAffine,
  fitAffine,
  invertAffine,
  rmsResidualMeters,
  type Affine,
  type ControlPoint,
} from "./transform";
import { loadSheetIndex } from "@/lib/sheet-index";

const px = () =>
  fc.tuple(
    fc.double({ min: 0, max: 9000, noNaN: true }),
    fc.double({ min: 0, max: 9000, noNaN: true }),
  );

/** A sheet-like affine map: ~0.05-1 m per pixel, any rotation, Columbus-ish origin. */
const sheetAffine = (): fc.Arbitrary<Affine> =>
  fc
    .tuple(
      fc.double({ min: 0, max: 2 * Math.PI, noNaN: true }),
      fc.double({ min: 5e-7, max: 1e-5, noNaN: true }),
      fc.double({ min: 0.8, max: 1.25, noNaN: true }),
      fc.double({ min: -83.1, max: -82.9, noNaN: true }),
      fc.double({ min: 39.9, max: 40.1, noNaN: true }),
    )
    .map(([theta, s, aspect, lon0, lat0]) => {
      const c = Math.cos(theta) * s;
      const n = Math.sin(theta) * s;
      // Pixel y grows downward; latitude grows upward.
      return [c, n * aspect, lon0, n, -c * aspect, lat0] as Affine;
    });

/** Triangle area in px^2, to skip near-collinear control point sets. */
function spread(points: [number, number][]): number {
  let best = 0;
  for (let i = 0; i < points.length; i++)
    for (let j = i + 1; j < points.length; j++)
      for (let k = j + 1; k < points.length; k++) {
        const [a, b, c] = [points[i], points[j], points[k]];
        const area = Math.abs(
          (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]),
        );
        best = Math.max(best, area / 2);
      }
  return best;
}

const gcpSet = () =>
  fc
    .tuple(
      sheetAffine(),
      fc.array(px(), { minLength: 3, maxLength: 12 }),
      fc.array(
        fc.tuple(
          fc.double({ min: -2e-5, max: 2e-5, noNaN: true }),
          fc.double({ min: -2e-5, max: 2e-5, noNaN: true }),
        ),
        { minLength: 12, maxLength: 12 },
      ),
    )
    .filter(([, pts]) => spread(pts) > 250_000)
    .map(([t, pts, noise]) => ({
      truth: t,
      exact: pts.map((p) => ({ px: p, geo: applyAffine(t, p) })) as ControlPoint[],
      noisy: pts.map((p, i) => {
        const g = applyAffine(t, p);
        return { px: p, geo: [g[0] + noise[i][0], g[1] + noise[i][1]] };
      }) as ControlPoint[],
    }));

describe("fitAffine", () => {
  it("property: pixel -> geo -> pixel round trip error is under 1 px", () => {
    fc.assert(
      fc.property(gcpSet(), px(), ({ exact, noisy }, p) => {
        for (const gcps of [exact, noisy]) {
          const t = fitAffine(gcps);
          expect(t).not.toBeNull();
          const inv = invertAffine(t!);
          expect(inv).not.toBeNull();
          const back = applyAffine(inv!, applyAffine(t!, p));
          expect(Math.hypot(back[0] - p[0], back[1] - p[1])).toBeLessThan(1);
        }
      }),
    );
  });

  it("property: recovers an exact affine map from its own control points", () => {
    fc.assert(
      fc.property(gcpSet(), px(), ({ truth, exact }, p) => {
        const t = fitAffine(exact)!;
        const a = applyAffine(t, p);
        const b = applyAffine(truth, p);
        // 1e-7 degrees is about 1 cm.
        expect(Math.abs(a[0] - b[0])).toBeLessThan(1e-7);
        expect(Math.abs(a[1] - b[1])).toBeLessThan(1e-7);
      }),
    );
  });

  it("returns null for fewer than 3 points or collinear points", () => {
    expect(fitAffine([])).toBeNull();
    expect(
      fitAffine([
        { px: [0, 0], geo: [-83, 40] },
        { px: [10, 10], geo: [-82.99, 39.99] },
      ]),
    ).toBeNull();
    expect(
      fitAffine([
        { px: [0, 0], geo: [-83, 40] },
        { px: [10, 10], geo: [-82.99, 39.99] },
        { px: [20, 20], geo: [-82.98, 39.98] },
      ]),
    ).toBeNull();
  });

  it("round-trips under 1 px on every real sheet with a fit (all Columbus sheets have one)", () => {
    for (const s of loadSheetIndex().sheets) {
      const t = fitAffine(s.controlPoints);
      if (s.city === "Columbus") expect(t, s.id).not.toBeNull();
      if (!t) continue;
      const inv = invertAffine(t!)!;
      for (const g of s.controlPoints) {
        const back = applyAffine(inv, applyAffine(t!, g.px));
        expect(Math.hypot(back[0] - g.px[0], back[1] - g.px[1])).toBeLessThan(1);
      }
    }
  });
});

describe("rmsResidualMeters", () => {
  it("property: zero for exact affine control points (4 or more)", () => {
    fc.assert(
      fc.property(
        gcpSet().filter((g) => g.exact.length >= 4),
        ({ exact }) => {
          expect(rmsResidualMeters(exact)).toBeLessThan(0.05);
        },
      ),
    );
  });

  it("property: non-negative, and null with only 3 points (no redundancy)", () => {
    fc.assert(
      fc.property(gcpSet(), ({ noisy }) => {
        const r = rmsResidualMeters(noisy);
        if (noisy.length === 3) expect(r).toBeNull();
        else expect(r).toBeGreaterThanOrEqual(0);
      }),
    );
  });
});
