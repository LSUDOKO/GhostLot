import type * as MapLibre from "maplibre-gl";
import type { LonLat } from "@/core/geo";
import { lonLatToTilePixel } from "@/core/tilemath";

/**
 * OIM layer COGs include each sheet's paper margins. OIM trims them with a
 * per-layer mask polygon; we do the same in the browser. Sources use
 * `ghostlot-masked://<sheetId>/{z}/{x}/{y}`; the handler fetches the real OIM
 * tile and clips it to the sheet's mask.
 */
export const MASKED_PROTOCOL = "ghostlot-masked";

type Entry = { tileUrl: string; mask: LonLat[] | null };
const registry = new Map<string, Entry>();
let installed = false;

export function maskedTileUrl(sheetId: string): string {
  return `${MASKED_PROTOCOL}://${encodeURIComponent(sheetId)}/{z}/{x}/{y}`;
}

export function registerMaskedSheet(
  sheetId: string,
  tileUrl: string,
  mask: LonLat[] | null,
) {
  registry.set(sheetId, { tileUrl, mask });
}

export function installMaskedProtocol(ml: typeof MapLibre) {
  if (installed) return;
  installed = true;
  ml.addProtocol(MASKED_PROTOCOL, async (params, abort) => {
    const m = params.url.match(/^ghostlot-masked:\/\/([^/]+)\/(\d+)\/(\d+)\/(\d+)$/);
    if (!m) throw new Error(`bad masked tile url: ${params.url}`);
    const entry = registry.get(decodeURIComponent(m[1]));
    if (!entry) throw new Error("unknown sheet");
    const t = { z: Number(m[2]), x: Number(m[3]), y: Number(m[4]) };
    const url = entry.tileUrl
      .replace("{z}", String(t.z))
      .replace("{x}", String(t.x))
      .replace("{y}", String(t.y));
    const res = await fetch(url, { signal: abort.signal });
    if (!res.ok) throw new Error(`OIM tile HTTP ${res.status}`);
    const bitmap = await createImageBitmap(await res.blob());
    if (!entry.mask || entry.mask.length < 3) return { data: bitmap };
    const size = bitmap.width;
    const canvas = new OffscreenCanvas(size, bitmap.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) return { data: bitmap };
    ctx.beginPath();
    entry.mask.forEach((p, i) => {
      const [x, y] = lonLatToTilePixel(t, p, size);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    return { data: await createImageBitmap(canvas) };
  });
}
