import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { lonLatToTilePixel, tileBounds, tilePixelToLonLat } from "./tilemath";
import { pointInBounds } from "./geo";
import { lonLat } from "@/test/arbitraries";

const tile = () =>
  fc.integer({ min: 0, max: 21 }).chain((z) =>
    fc.record({
      z: fc.constant(z),
      x: fc.integer({ min: 0, max: 2 ** z - 1 }),
      y: fc.integer({ min: 0, max: 2 ** z - 1 }),
    }),
  );

describe("tilemath", () => {
  it("property: lon/lat -> tile pixel -> lon/lat round trip (under 1e-9 degrees)", () => {
    fc.assert(
      fc.property(lonLat(), fc.integer({ min: 0, max: 21 }), (p, z) => {
        const t = { z, x: 0, y: 0 };
        const back = tilePixelToLonLat(t, lonLatToTilePixel(t, p, 512), 512);
        expect(Math.abs(back[0] - p[0])).toBeLessThan(1e-9);
        expect(Math.abs(back[1] - p[1])).toBeLessThan(1e-9);
      }),
    );
  });

  it("property: a point inside a tile's bounds lands inside [0, size] pixels", () => {
    fc.assert(
      fc.property(lonLat(), fc.integer({ min: 0, max: 21 }), (p, z) => {
        const n = 2 ** z;
        const x = Math.min(n - 1, Math.floor(((p[0] + 180) / 360) * n));
        const r = (p[1] * Math.PI) / 180;
        const y = Math.min(
          n - 1,
          Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n),
        );
        const t = { z, x, y };
        expect(pointInBounds(p, tileBounds(t))).toBe(true);
        const [px, py] = lonLatToTilePixel(t, p, 512);
        expect(px).toBeGreaterThanOrEqual(-1e-6);
        expect(px).toBeLessThanOrEqual(512 + 1e-6);
        expect(py).toBeGreaterThanOrEqual(-1e-6);
        expect(py).toBeLessThanOrEqual(512 + 1e-6);
      }),
    );
  });

  // Tolerance: at z21 a tile row index is ~2e6, so double precision leaves
  // ~1e-6 px of error after the mercator round trip (fast-check found 1.19e-6
  // at {z:21,x:0,y:1957291}). 1e-4 px is still far below one screen pixel.
  const CORNER_EPS_PX = 1e-4;
  it("property: tile corners map to pixel corners", () => {
    fc.assert(
      fc.property(tile(), (t) => {
        const [w, s, e, n] = tileBounds(t);
        const nw = lonLatToTilePixel(t, [w, n], 256);
        const se = lonLatToTilePixel(t, [e, s], 256);
        expect(Math.abs(nw[0])).toBeLessThan(CORNER_EPS_PX);
        expect(Math.abs(nw[1])).toBeLessThan(CORNER_EPS_PX);
        expect(Math.abs(se[0] - 256)).toBeLessThan(CORNER_EPS_PX);
        expect(Math.abs(se[1] - 256)).toBeLessThan(CORNER_EPS_PX);
      }),
    );
  });
});
