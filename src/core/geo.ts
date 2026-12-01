/** [longitude, latitude] in degrees (WGS84). */
export type LonLat = [number, number];
/** [west, south, east, north] in degrees. */
export type Bounds = [number, number, number, number];

const EARTH_RADIUS_M = 6_371_008.8;
const rad = (d: number) => (d * Math.PI) / 180;

/** Great-circle distance in metres. Symmetric, non-negative, 0 only for identical points. */
export function haversineMeters(a: LonLat, b: LonLat): number {
  if (a[0] === b[0] && a[1] === b[1]) return 0;
  const dLat = rad(b[1] - a[1]);
  const dLon = rad(b[0] - a[0]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
  const d = 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
  // Distinct points closer than float precision still count as apart.
  return d > 0 ? d : Number.MIN_VALUE;
}

export function pointInBounds(p: LonLat, b: Bounds): boolean {
  return p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3];
}

export function boundsCenter(b: Bounds): LonLat {
  return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
}

/** Distance in metres from a point to the nearest point of a box (0 inside). */
export function distanceToBounds(p: LonLat, b: Bounds): number {
  if (pointInBounds(p, b)) return 0;
  const nearest: LonLat = [
    Math.min(Math.max(p[0], b[0]), b[2]),
    Math.min(Math.max(p[1], b[1]), b[3]),
  ];
  return haversineMeters(p, nearest);
}

export function unionBounds(list: Bounds[]): Bounds | null {
  if (list.length === 0) return null;
  return list.reduce<Bounds>(
    (acc, b) => [
      Math.min(acc[0], b[0]),
      Math.min(acc[1], b[1]),
      Math.max(acc[2], b[2]),
      Math.max(acc[3], b[3]),
    ],
    list[0],
  );
}
