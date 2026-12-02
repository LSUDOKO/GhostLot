import fc from "fast-check";
import type { Bounds, LonLat } from "@/core/geo";

/** Longitude/latitude inside the contiguous US, where Sanborn coverage exists. */
export const lonLat = (): fc.Arbitrary<LonLat> =>
  fc.tuple(
    fc.double({ min: -125, max: -66, noNaN: true }),
    fc.double({ min: 24, max: 50, noNaN: true }),
  );

/** A small bounding box (up to about 2 km), like a Sanborn sheet. */
export const bounds = (): fc.Arbitrary<Bounds> =>
  fc
    .tuple(
      lonLat(),
      fc.double({ min: 0.0001, max: 0.02, noNaN: true }),
      fc.double({ min: 0.0001, max: 0.02, noNaN: true }),
    )
    .map(([[w, s], dx, dy]) => [w, s, w + dx, s + dy] as Bounds);

export const editionYear = () => fc.integer({ min: 1867, max: 1970 });
