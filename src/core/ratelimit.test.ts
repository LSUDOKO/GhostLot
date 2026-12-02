import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { take, type Bucket } from "./ratelimit";

describe("token bucket", () => {
  it("property: over any window, allowed requests <= capacity + refill x window", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 50 }),
        fc.double({ min: 0.01, max: 10, noNaN: true }),
        fc.array(fc.integer({ min: 0, max: 5000 }), { minLength: 1, maxLength: 200 }),
        (capacity, perSec, gaps) => {
          let b: Bucket | null = null;
          let now = 1_000_000;
          const allowedAt: number[] = [];
          for (const g of gaps) {
            now += g;
            const r = take(b, now, capacity, perSec);
            b = r.bucket;
            if (r.allowed) allowedAt.push(now);
          }
          for (let i = 0; i < allowedAt.length; i++)
            for (let j = i; j < allowedAt.length; j++) {
              const windowSec = (allowedAt[j] - allowedAt[i]) / 1000;
              expect(j - i + 1).toBeLessThanOrEqual(capacity + perSec * windowSec + 1e-9);
            }
        },
      ),
    );
  });

  it("property: a fresh bucket allows exactly `capacity` requests at one instant", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 100 }), (capacity) => {
        let b: Bucket | null = null;
        let n = 0;
        for (let i = 0; i < capacity + 5; i++) {
          const r = take(b, 0, capacity, 1);
          b = r.bucket;
          if (r.allowed) n++;
        }
        expect(n).toBe(capacity);
      }),
    );
  });

  it("refills over time and reports when to retry", () => {
    let r = take(null, 0, 1, 0.5);
    expect(r.allowed).toBe(true);
    r = take(r.bucket, 100, 1, 0.5);
    expect(r.allowed).toBe(false);
    expect(r.retryAfterSec).toBe(2);
    expect(take(r.bucket, 2100, 1, 0.5).allowed).toBe(true);
  });
});
