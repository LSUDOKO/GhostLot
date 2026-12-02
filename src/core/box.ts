/** Pixel box [x, y, width, height], origin top-left. */
export type PxBox = [number, number, number, number];

/** Clamp a box to a w x h crop. Null when nothing of it is inside or input is not finite. */
export function clampBox(b: PxBox, w: number, h: number): PxBox | null {
  if (!b.every(Number.isFinite) || !(w > 0) || !(h > 0)) return null;
  let [x, y, bw, bh] = b;
  // Accept negative sizes by normalising to a positive box.
  if (bw < 0) [x, bw] = [x + bw, -bw];
  if (bh < 0) [y, bh] = [y + bh, -bh];
  const x0 = Math.min(Math.max(x, 0), w);
  const y0 = Math.min(Math.max(y, 0), h);
  const x1 = Math.min(Math.max(x + bw, 0), w);
  const y1 = Math.min(Math.max(y + bh, 0), h);
  if (x1 - x0 <= 0 || y1 - y0 <= 0) return null;
  return [x0, y0, x1 - x0, y1 - y0];
}

/**
 * Integer crop of up to 2*half pixels around point p, inside a w x h image.
 * Null when p is not on the image.
 */
export function cropAround(
  p: [number, number],
  half: number,
  w: number,
  h: number,
): PxBox | null {
  if (!p.every(Number.isFinite) || p[0] < 0 || p[1] < 0 || p[0] >= w || p[1] >= h)
    return null;
  const x0 = Math.max(0, Math.floor(p[0] - half));
  const y0 = Math.max(0, Math.floor(p[1] - half));
  const x1 = Math.min(w, Math.ceil(p[0] + half));
  const y1 = Math.min(h, Math.ceil(p[1] + half));
  return [x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0)];
}
