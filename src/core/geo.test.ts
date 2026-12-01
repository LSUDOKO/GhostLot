import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { boundsCenter, distanceToBounds, haversineMeters, pointInBounds } from "./geo";
import { bounds, lonLat } from "@/test/arbitraries";

describe("haversineMeters", () => {
  it("measures a known distance (Columbus Statehouse to Ohio Stadium, about 4.6 km)", () => {
    const d = haversineMeters([-82.9988, 39.9612], [-83.0197, 40.0017]);
    expect(d).toBeGreaterThan(4_500);
    expect(d).toBeLessThan(4_900);
  });

  it("property: symmetric and non-negative", () => {
    fc.assert(
      fc.property(lonLat(), lonLat(), (a, b) => {
        const ab = haversineMeters(a, b);
        expect(ab).toBeGreaterThanOrEqual(0);
        expect(Math.abs(ab - haversineMeters(b, a))).toBeLessThan(1e-6);
      }),
    );
  });

  it("property: zero exactly for identical points", () => {
    fc.assert(
      fc.property(lonLat(), (a) => {
        expect(haversineMeters(a, a)).toBe(0);
      }),
    );
    fc.assert(
      fc.property(lonLat(), lonLat(), (a, b) => {
        fc.pre(a[0] !== b[0] || a[1] !== b[1]);
        expect(haversineMeters(a, b)).toBeGreaterThan(0);
      }),
    );
  });
});

describe("bounds", () => {
  it("property: the center of a box is inside it, and its distance to the box is 0", () => {
    fc.assert(
      fc.property(bounds(), (b) => {
        const c = boundsCenter(b);
        expect(pointInBounds(c, b)).toBe(true);
        expect(distanceToBounds(c, b)).toBe(0);
      }),
    );
  });

  it("property: a point outside a box is at positive distance from it", () => {
    fc.assert(
      fc.property(bounds(), lonLat(), (b, p) => {
        if (!pointInBounds(p, b)) expect(distanceToBounds(p, b)).toBeGreaterThan(0);
      }),
    );
  });
});
