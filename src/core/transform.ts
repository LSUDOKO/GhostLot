import { haversineMeters, type LonLat } from "./geo";

/**
 * Affine map [a, b, c, d, e, f]:
 *   X = a*x + b*y + c
 *   Y = d*x + e*y + f
 * Used pixel -> lon/lat for a sheet, or the inverse.
 */
export type Affine = [number, number, number, number, number, number];

export type ControlPoint = { px: [number, number]; geo: [number, number] };

export function applyAffine(t: Affine, p: [number, number]): [number, number] {
  return [t[0] * p[0] + t[1] * p[1] + t[2], t[3] * p[0] + t[4] * p[1] + t[5]];
}

export function invertAffine(t: Affine): Affine | null {
  const [a, b, c, d, e, f] = t;
  const det = a * e - b * d;
  if (!Number.isFinite(det) || det === 0) return null;
  const ia = e / det;
  const ib = -b / det;
  const id = -d / det;
  const ie = a / det;
  return [ia, ib, -(ia * c + ib * f), id, ie, -(id * c + ie * f)];
}

/**
 * Least-squares affine fit pixel -> lon/lat. Null with fewer than 3 points or
 * when the points are (nearly) collinear. Coordinates are centred before the
 * fit so that degree-scale values keep their precision.
 */
export function fitAffine(gcps: ControlPoint[]): Affine | null {
  const n = gcps.length;
  if (n < 3) return null;
  let mx = 0;
  let my = 0;
  let mX = 0;
  let mY = 0;
  for (const g of gcps) {
    mx += g.px[0];
    my += g.px[1];
    mX += g.geo[0];
    mY += g.geo[1];
  }
  mx /= n;
  my /= n;
  mX /= n;
  mY /= n;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  let sxX = 0;
  let syX = 0;
  let sxY = 0;
  let syY = 0;
  for (const g of gcps) {
    const x = g.px[0] - mx;
    const y = g.px[1] - my;
    const X = g.geo[0] - mX;
    const Y = g.geo[1] - mY;
    sxx += x * x;
    sxy += x * y;
    syy += y * y;
    sxX += x * X;
    syX += y * X;
    sxY += x * Y;
    syY += y * Y;
  }
  const det = sxx * syy - sxy * sxy;
  // Relative test: det is 0 for collinear points, sxx*syy for orthogonal spread.
  if (!(det > 1e-9 * sxx * syy) || sxx === 0 || syy === 0) return null;
  const a = (sxX * syy - syX * sxy) / det;
  const b = (syX * sxx - sxX * sxy) / det;
  const d = (sxY * syy - syY * sxy) / det;
  const e = (syY * sxx - sxY * sxy) / det;
  return [a, b, mX - a * mx - b * my, d, e, mY - d * mx - e * my];
}

/**
 * RMS distance in metres between each control point's geo position and the
 * affine fit's prediction. Null when there is no redundancy (3 points fit
 * exactly, so the residual says nothing) or the fit fails.
 */
export function rmsResidualMeters(gcps: ControlPoint[]): number | null {
  if (gcps.length <= 3) return null;
  const t = fitAffine(gcps);
  if (!t) return null;
  let sum = 0;
  for (const g of gcps) {
    const d = haversineMeters(applyAffine(t, g.px) as LonLat, g.geo as LonLat);
    sum += d * d;
  }
  return Math.sqrt(sum / gcps.length);
}
