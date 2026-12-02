import { clampBox, type PxBox } from "./box";
import { distanceToBounds, type Bounds, type LonLat } from "./geo";
import { classifyLabel, type HazardCategory } from "./hazard";
import { applyAffine, fitAffine, type ControlPoint } from "./transform";

/** Below this the item is "uncertain": shown, but never scored (F3, F5). */
export const MIN_CONFIDENCE = 0.6;

export type RawItem = {
  label: string;
  category: HazardCategory;
  material: "brick" | "frame" | "stone" | "iron" | "unknown";
  stories: number | null;
  bbox: PxBox; // in pixels of the image the model saw
  confidence: number;
};

export type ReadingInput = {
  sheet: {
    id: string;
    year: number;
    regionOffset: [number, number];
    regionSize: [number, number];
    controlPoints: ControlPoint[];
  };
  /** The crop, in full-image pixels. */
  crop: PxBox;
  /** Size of the image the model saw (the crop, scaled down). */
  seen: [number, number];
  items: RawItem[];
  /** The searched lot. */
  point: LonLat;
};

export type HistoricUse = {
  sheetId: string;
  year: number;
  label: string;
  category: HazardCategory;
  material: RawItem["material"];
  stories: number | null;
  confidence: number;
  uncertain: boolean;
  /** Closed lon/lat ring of the footprint. */
  footprint: LonLat[];
  distanceMeters: number;
  /** Full-image pixel region to show as evidence (item box plus margin). */
  evidenceRegion: PxBox;
};

/**
 * The legend classifier is deterministic, so a hazard it finds in the printed
 * label wins. Otherwise keep the model's category (it may read a tank symbol).
 */
export function reconcileCategory(label: string, model: HazardCategory): HazardCategory {
  const c = classifyLabel(label);
  return c !== "none" ? c : model;
}

export function toHistoricUses(input: ReadingInput): HistoricUse[] {
  const { sheet, crop, seen, items, point } = input;
  const t = fitAffine(sheet.controlPoints);
  if (!t) return [];
  const sx = crop[2] / seen[0];
  const sy = crop[3] / seen[1];
  const [imgW, imgH] = [
    sheet.regionOffset[0] + sheet.regionSize[0],
    sheet.regionOffset[1] + sheet.regionSize[1],
  ];
  const out: HistoricUse[] = [];
  for (const it of items) {
    const b = clampBox(it.bbox, seen[0], seen[1]);
    if (!b) continue;
    // A box off the sheet image has no evidence crop, so it makes no claim.
    const full = clampBox(
      [crop[0] + b[0] * sx, crop[1] + b[1] * sy, b[2] * sx, b[3] * sy],
      imgW,
      imgH,
    );
    if (!full) continue;
    const corners: [number, number][] = [
      [full[0], full[1]],
      [full[0] + full[2], full[1]],
      [full[0] + full[2], full[1] + full[3]],
      [full[0], full[1] + full[3]],
    ];
    const ring = corners.map(
      (c) =>
        applyAffine(t, [
          c[0] - sheet.regionOffset[0],
          c[1] - sheet.regionOffset[1],
        ]) as LonLat,
    );
    ring.push(ring[0]);
    const lons = ring.map((p) => p[0]);
    const lats = ring.map((p) => p[1]);
    const bounds: Bounds = [
      Math.min(...lons),
      Math.min(...lats),
      Math.max(...lons),
      Math.max(...lats),
    ];
    const pad = Math.max(40, 0.25 * Math.max(full[2], full[3]));
    const ev =
      clampBox(
        [full[0] - pad, full[1] - pad, full[2] + 2 * pad, full[3] + 2 * pad],
        imgW,
        imgH,
      ) ?? full;
    out.push({
      sheetId: sheet.id,
      year: sheet.year,
      label: it.label,
      category: reconcileCategory(it.label, it.category),
      material: it.material,
      stories: it.stories,
      confidence: it.confidence,
      uncertain: it.confidence < MIN_CONFIDENCE,
      footprint: ring,
      distanceMeters: distanceToBounds(point, bounds),
      evidenceRegion: roundInside(ev, imgW, imgH),
    });
  }
  return out;
}

/** Integer pixel box that still lies inside a w x h image (floor the start, ceil the end). */
function roundInside([x, y, w, h]: PxBox, imgW: number, imgH: number): PxBox {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(imgW, Math.ceil(x + w));
  const y1 = Math.min(imgH, Math.ceil(y + h));
  return [x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0)];
}
