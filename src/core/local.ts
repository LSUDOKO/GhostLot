import type { LonLat } from "./geo";

const R = 6_371_008.8;
const rad = (d: number) => (d * Math.PI) / 180;

/** Local east/north metres around `origin` (equirectangular; exact enough within a few km). */
export function toLocal(origin: LonLat, p: LonLat): [number, number] {
  return [
    rad(p[0] - origin[0]) * R * Math.cos(rad(origin[1])),
    rad(p[1] - origin[1]) * R,
  ];
}

export function fromLocal(origin: LonLat, [e, n]: [number, number]): LonLat {
  return [
    origin[0] + ((e / (R * Math.cos(rad(origin[1])))) * 180) / Math.PI,
    origin[1] + ((n / R) * 180) / Math.PI,
  ];
}

/** Manual alignment for AR (F8): GPS and compass drift several metres and degrees. */
export type Nudge = { headingDeg: number; east: number; north: number };
export const NO_NUDGE: Nudge = { headingDeg: 0, east: 0, north: 0 };

export function normalizeDeg(d: number): number {
  // A tiny negative plus 360 rounds to 360 (fast-check: -5e-324), so wrap twice.
  const r = ((d % 360) + 360) % 360;
  return r === 360 ? 0 : r;
}

/** Rotate clockwise by headingDeg (compass sense) about the origin, then shift. */
export function applyNudge([e, n]: [number, number], nudge: Nudge): [number, number] {
  const t = rad(nudge.headingDeg);
  const c = Math.cos(t);
  const s = Math.sin(t);
  return [e * c + n * s + nudge.east, -e * s + n * c + nudge.north];
}

/** The nudge that undoes `n`. */
export function inverseNudge(n: Nudge): Nudge {
  const t = rad(-n.headingDeg);
  const c = Math.cos(t);
  const s = Math.sin(t);
  // Undo the shift first, then the rotation: -R^-1 * shift.
  return {
    headingDeg: -n.headingDeg,
    east: -(n.east * c + n.north * s),
    north: -(-n.east * s + n.north * c),
  };
}
