import type { LonLat } from "@/core/geo";
import { fromLocal, toLocal } from "@/core/local";
import { tileBounds, type TileId } from "@/core/tilemath";

export type GroundSheet = {
  id: string;
  tileUrl: string;
  bounds: [number, number, number, number];
  mask: LonLat[] | null;
};

/** OIM tile zoom: 512 px tiles at z18 are ~0.23 m per pixel at 40° N. */
const ZOOM = 18;

const tileX = (lon: number, z: number) => Math.floor(((lon + 180) / 360) * 2 ** z);
const tileY = (lat: number, z: number) => {
  const r = (lat * Math.PI) / 180;
  return Math.floor(
    ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z,
  );
};

/**
 * Draw the Sanborn sheets around `origin` into a `px`-square canvas covering
 * `sizeM` metres, north up. Each sheet is clipped to its OIM mask so margins
 * and neighbouring sheets do not overlap. Missing tiles are skipped; the
 * canvas stays transparent where no sheet covers the ground.
 */
export async function composeGround(
  sheets: GroundSheet[],
  origin: LonLat,
  sizeM: number,
  px: number,
  signal?: AbortSignal,
): Promise<HTMLCanvasElement> {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = px;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("2D canvas unavailable");
  const half = sizeM / 2;
  const toPx = (p: LonLat): [number, number] => {
    const [e, n] = toLocal(origin, p);
    return [((e + half) / sizeM) * px, ((half - n) / sizeM) * px];
  };
  const [rw, rs] = fromLocal(origin, [-half, -half]);
  const [re, rn] = fromLocal(origin, [half, half]);
  const region = [rw, rs, re, rn];

  for (const s of sheets) {
    const w = Math.max(region[0], s.bounds[0]);
    const south = Math.max(region[1], s.bounds[1]);
    const e = Math.min(region[2], s.bounds[2]);
    const north = Math.min(region[3], s.bounds[3]);
    if (w >= e || south >= north) continue;
    const tiles: TileId[] = [];
    for (let x = tileX(w, ZOOM); x <= tileX(e, ZOOM); x++)
      for (let y = tileY(north, ZOOM); y <= tileY(south, ZOOM); y++)
        tiles.push({ z: ZOOM, x, y });
    const images = await Promise.all(
      tiles.map(async (t) => {
        const url = s.tileUrl
          .replace("{z}", String(t.z))
          .replace("{x}", String(t.x))
          .replace("{y}", String(t.y));
        try {
          const res = await fetch(url, { signal });
          if (!res.ok) return null;
          return { t, img: await createImageBitmap(await res.blob()) };
        } catch (err) {
          if (signal?.aborted) throw err;
          return null;
        }
      }),
    );
    ctx.save();
    if (s.mask && s.mask.length >= 3) {
      ctx.beginPath();
      s.mask.forEach((p, i) => {
        const [x, y] = toPx(p);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.clip();
    }
    for (const it of images) {
      if (!it) continue;
      const [bw, bs, be, bn] = tileBounds(it.t);
      const [x0, y0] = toPx([bw, bn]);
      const [x1, y1] = toPx([be, bs]);
      ctx.drawImage(it.img, x0, y0, x1 - x0, y1 - y0);
      it.img.close();
    }
    ctx.restore();
  }
  return canvas;
}
