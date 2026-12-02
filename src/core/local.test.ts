import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  applyNudge,
  fromLocal,
  inverseNudge,
  normalizeDeg,
  toLocal,
  type Nudge,
} from "./local";
import { haversineMeters, type LonLat } from "./geo";
import { lonLat } from "@/test/arbitraries";

const offset = () =>
  fc.tuple(
    fc.double({ min: -0.01, max: 0.01, noNaN: true }),
    fc.double({ min: -0.01, max: 0.01, noNaN: true }),
  );
const nudge = (): fc.Arbitrary<Nudge> =>
  fc.record({
    headingDeg: fc.double({ min: -720, max: 720, noNaN: true }),
    east: fc.double({ min: -50, max: 50, noNaN: true }),
    north: fc.double({ min: -50, max: 50, noNaN: true }),
  });
const enu = () =>
  fc.tuple(
    fc.double({ min: -500, max: 500, noNaN: true }),
    fc.double({ min: -500, max: 500, noNaN: true }),
  );

describe("local coordinates", () => {
  it("property: lon/lat -> local -> lon/lat round trip under 1e-9 degrees", () => {
    fc.assert(
      fc.property(lonLat(), offset(), (o, [dx, dy]) => {
        const p: LonLat = [o[0] + dx, o[1] + dy];
        const back = fromLocal(o, toLocal(o, p));
        expect(Math.abs(back[0] - p[0])).toBeLessThan(1e-9);
        expect(Math.abs(back[1] - p[1])).toBeLessThan(1e-9);
      }),
    );
  });

  it("property: local distance agrees with great-circle distance within 0.5% (block scale)", () => {
    fc.assert(
      fc.property(lonLat(), offset(), (o, [dx, dy]) => {
        const p: LonLat = [o[0] + dx, o[1] + dy];
        const [e, n] = toLocal(o, p);
        const d = haversineMeters(o, p);
        if (d < 1) return;
        expect(Math.abs(Math.hypot(e, n) - d) / d).toBeLessThan(0.005);
      }),
    );
  });
});

describe("nudge", () => {
  it("property: a nudge preserves distances between buildings", () => {
    fc.assert(
      fc.property(enu(), enu(), nudge(), (a, b, n) => {
        const a2 = applyNudge(a, n);
        const b2 = applyNudge(b, n);
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        expect(Math.abs(Math.hypot(a2[0] - b2[0], a2[1] - b2[1]) - d)).toBeLessThan(1e-6);
      }),
    );
  });

  it("property: the inverse nudge restores the original position", () => {
    fc.assert(
      fc.property(enu(), nudge(), (p, n) => {
        const back = applyNudge(applyNudge(p, n), inverseNudge(n));
        expect(Math.abs(back[0] - p[0])).toBeLessThan(1e-6);
        expect(Math.abs(back[1] - p[1])).toBeLessThan(1e-6);
      }),
    );
  });

  it("property: a full turn is the identity; headings normalise into [0, 360)", () => {
    fc.assert(
      fc.property(
        enu(),
        fc.integer({ min: -3, max: 3 }),
        fc.double({ min: -1e4, max: 1e4, noNaN: true }),
        (p, k, h) => {
          const q = applyNudge(p, { headingDeg: 360 * k, east: 0, north: 0 });
          expect(Math.abs(q[0] - p[0])).toBeLessThan(1e-6);
          expect(Math.abs(q[1] - p[1])).toBeLessThan(1e-6);
          const d = normalizeDeg(h);
          expect(d).toBeGreaterThanOrEqual(0);
          expect(d).toBeLessThan(360);
        },
      ),
    );
  });

  it("turning 90 degrees clockwise moves north to east", () => {
    const [e, n] = applyNudge([0, 10], { headingDeg: 90, east: 0, north: 0 });
    expect(e).toBeCloseTo(10, 9);
    expect(n).toBeCloseTo(0, 9);
  });
});
