import type { Bounds, LonLat } from "./geo";

/** A Web Mercator (XYZ) tile address. */
export type TileId = { z: number; x: number; y: number };

const mercY = (lat: number) => {
  const r = (lat * Math.PI) / 180;
  return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2;
};
const latOf = (my: number) =>
  (Math.atan(Math.sinh(Math.PI * (1 - 2 * my))) * 180) / Math.PI;

/** Pixel position of a lon/lat inside tile `t` (origin top-left, `size` px per tile). */
export function lonLatToTilePixel(t: TileId, p: LonLat, size: number): [number, number] {
  const n = 2 ** t.z;
  return [(((p[0] + 180) / 360) * n - t.x) * size, (mercY(p[1]) * n - t.y) * size];
}

/** Inverse of `lonLatToTilePixel`. */
export function tilePixelToLonLat(t: TileId, px: [number, number], size: number): LonLat {
  const n = 2 ** t.z;
  return [((px[0] / size + t.x) / n) * 360 - 180, latOf((px[1] / size + t.y) / n)];
}

/** [west, south, east, north] of a tile. */
export function tileBounds(t: TileId): Bounds {
  const n = 2 ** t.z;
  return [
    (t.x / n) * 360 - 180,
    latOf((t.y + 1) / n),
    ((t.x + 1) / n) * 360 - 180,
    latOf(t.y / n),
  ];
}
