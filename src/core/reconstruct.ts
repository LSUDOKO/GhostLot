/**
 * Rebuild a city block from a Sanborn sheet's legend colours: pink = brick,
 * yellow = frame (wood), blue = stone, brown = fireproof. Footprints and
 * materials come from the map; story counts are estimated (the digits printed
 * on each building are not read), so callers must label heights as estimates.
 */

export type Material = "brick" | "frame" | "stone" | "fireproof";

/** Cell codes: 0 = open ground, 1..4 = MATERIALS[code - 1], INK = text and lines. */
export const MATERIALS: readonly Material[] = ["brick", "frame", "stone", "fireproof"];
export const NONE = 0;
export const INK = 255;

/**
 * Classify one map pixel. Thresholds were sampled from 1921-22 Columbus
 * sheets on OldInsuranceMaps.net: paper is hue ~38 with saturation ~0.1, so
 * frame yellow is told apart by saturation.
 */
export function classifyRgb(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const v = max / 255;
  const s = max === 0 ? 0 : (max - min) / max;
  if (v < 0.3) return INK;
  if (s < 0.1) return v < 0.6 ? INK : NONE;
  let h: number;
  const d = max - min;
  if (max === r) h = (((g - b) / d) % 6) * 60;
  else if (max === g) h = ((b - r) / d + 2) * 60;
  else h = ((r - g) / d + 4) * 60;
  if (h < 0) h += 360;

  if ((h >= 335 || h < 15) && s >= 0.14 && v >= 0.5) return 1; // brick
  if (h >= 38 && h < 62 && s >= 0.22 && v >= 0.6) return 2; // frame
  if (h >= 175 && h < 260 && v >= 0.4) return 3; // stone
  if (h >= 15 && h < 45 && s >= 0.2 && v < 0.6) return 4; // fireproof
  return NONE;
}

export type Grid = { cols: number; rows: number; cells: Uint8Array };

/**
 * Vote each `cellPx`-square block of an RGBA image into one cell code. Ink is
 * left out of the vote, so lettering inside a building does not punch holes.
 */
export function cellGrid(
  rgba: ArrayLike<number>,
  w: number,
  h: number,
  cellPx: number,
): Grid {
  const cols = Math.floor(w / cellPx);
  const rows = Math.floor(h / cellPx);
  const cells = new Uint8Array(cols * rows);
  const counts = new Uint32Array(5);
  for (let cy = 0; cy < rows; cy++)
    for (let cx = 0; cx < cols; cx++) {
      counts.fill(0);
      let ink = 0;
      for (let y = Math.floor(cy * cellPx); y < Math.floor((cy + 1) * cellPx); y++)
        for (let x = Math.floor(cx * cellPx); x < Math.floor((cx + 1) * cellPx); x++) {
          const i = (y * w + x) * 4;
          if (rgba[i + 3] < 128) continue; // outside the sheet mask
          const c = classifyRgb(rgba[i], rgba[i + 1], rgba[i + 2]);
          if (c === INK) ink++;
          else counts[c]++;
        }
      let best = 0;
      for (let c = 1; c <= 4; c++) if (counts[c] > counts[best]) best = c;
      const voters = counts[0] + counts[1] + counts[2] + counts[3] + counts[4];
      cells[cy * cols + cx] =
        best !== 0 && counts[best] >= 0.4 * voters && voters > 0
          ? best
          : voters === 0 && ink > 0
            ? INK
            : NONE;
    }
  return { cols, rows, cells: closeGaps({ cols, rows, cells }) };
}

/** One pass: an empty or ink cell with 3+ same-material side neighbours takes that material; leftover ink becomes open ground. */
function closeGaps({ cols, rows, cells }: Grid): Uint8Array {
  const out = cells.slice();
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      if (cells[i] !== NONE && cells[i] !== INK) continue;
      const n = [
        x > 0 ? cells[i - 1] : NONE,
        x < cols - 1 ? cells[i + 1] : NONE,
        y > 0 ? cells[i - cols] : NONE,
        y < rows - 1 ? cells[i + cols] : NONE,
      ];
      let fill = NONE;
      for (let c = 1; c <= 4; c++) if (n.filter((m) => m === c).length >= 3) fill = c;
      out[i] = fill;
    }
  return out;
}

export type Components = {
  /** Component id per cell, -1 for open ground. */
  labels: Int32Array;
  material: number[];
  size: number[];
};

/** 4-connected groups of cells with the same material. */
export function components({ cols, rows, cells }: Grid): Components {
  const labels = new Int32Array(cols * rows).fill(-1);
  const material: number[] = [];
  const size: number[] = [];
  const stack: number[] = [];
  for (let start = 0; start < cells.length; start++) {
    const m = cells[start];
    if (m === NONE || m === INK || labels[start] !== -1) continue;
    const id = material.length;
    material.push(m);
    size.push(0);
    labels[start] = id;
    stack.push(start);
    while (stack.length) {
      const i = stack.pop()!;
      size[id]++;
      const x = i % cols;
      const near = [x > 0 ? i - 1 : -1, x < cols - 1 ? i + 1 : -1, i - cols, i + cols];
      for (const j of near)
        if (j >= 0 && j < cells.length && labels[j] === -1 && cells[j] === m) {
          labels[j] = id;
          stack.push(j);
        }
    }
  }
  return { labels, material, size };
}

export type Rect = { x: number; y: number; w: number; h: number; label: number };

/** Cover every labelled cell with axis-aligned rectangles, each inside one component. */
export function greedyRects(labels: Int32Array, cols: number, rows: number): Rect[] {
  const used = new Uint8Array(labels.length);
  const out: Rect[] = [];
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      const l = labels[i];
      if (l < 0 || used[i]) continue;
      let w = 1;
      while (x + w < cols && labels[i + w] === l && !used[i + w]) w++;
      let h = 1;
      grow: while (y + h < rows) {
        for (let k = 0; k < w; k++) {
          const j = (y + h) * cols + x + k;
          if (labels[j] !== l || used[j]) break grow;
        }
        h++;
      }
      for (let dy = 0; dy < h; dy++)
        used.fill(1, (y + dy) * cols + x, (y + dy) * cols + x + w);
      out.push({ x, y, w, h, label: l });
    }
  return out;
}

/**
 * Estimated story count. ponytail: heuristic from material and footprint size,
 * varied by a stable seed; reading the printed story digits would replace it.
 */
export function storiesFor(material: Material, areaM2: number, seed: number): number {
  const v = Math.abs(seed) % 4;
  switch (material) {
    case "frame":
      return areaM2 < 35 ? 1 : v === 0 ? 1 : 2;
    case "brick":
      return areaM2 < 35 ? 1 : areaM2 < 160 ? 2 : 2 + (v % 3);
    case "stone":
      return areaM2 < 60 ? 1 : 2 + (v % 2);
    case "fireproof":
      return 4 + v;
  }
}

/** Local east/north metres: e0 < e1, n0 < n1. */
export type Box = { e0: number; n0: number; e1: number; n1: number };

export type Building = {
  material: Material;
  stories: number;
  /** Ground area in m². */
  area: number;
  boxes: Box[];
};

/** Components smaller than this (m²) are symbols or noise, not buildings. */
export const MIN_BUILDING_M2 = 8;

/**
 * Buildings from an RGBA raster that covers a `sizeM`-metre square centred on
 * the origin, north up (row 0 = north edge). Cells are `cellM` metres.
 */
export function reconstruct(
  rgba: ArrayLike<number>,
  px: number,
  sizeM: number,
  cellM = 1,
): { buildings: Building[]; grid: Grid } {
  const grid = cellGrid(rgba, px, px, (px / sizeM) * cellM);
  const comp = components(grid);
  const half = sizeM / 2;
  const buildings: (Building | null)[] = comp.material.map((m, id) => {
    const area = comp.size[id] * cellM * cellM;
    if (area < MIN_BUILDING_M2) return null;
    const material = MATERIALS[m - 1];
    return { material, stories: storiesFor(material, area, id * 7919), area, boxes: [] };
  });
  for (const r of greedyRects(comp.labels, grid.cols, grid.rows)) {
    const b = buildings[r.label];
    if (!b) continue;
    b.boxes.push({
      e0: -half + r.x * cellM,
      e1: -half + (r.x + r.w) * cellM,
      n1: half - r.y * cellM,
      n0: half - (r.y + r.h) * cellM,
    });
  }
  const kept = buildings.filter((b): b is Building => b !== null);
  return { buildings: kept.flatMap((b, i) => splitBlock(b, i * 7919 + 1)), grid };
}

/** Blocks larger than this (m²) are split into lot-sized parcels. */
export const SPLIT_M2 = 300;

/**
 * Party walls are thinner than a map cell, so a row of brick stores reads as
 * one block. Cut such a block across its long side every 8-16 m (typical lot
 * frontage) and give each parcel its own estimated height. ponytail: frontage
 * is a guess; reading the sheet's lot lines would replace it.
 */
export function splitBlock(b: Building, seed: number): Building[] {
  if (b.area <= SPLIT_M2) return [b];
  const e0 = Math.min(...b.boxes.map((x) => x.e0));
  const e1 = Math.max(...b.boxes.map((x) => x.e1));
  const n0 = Math.min(...b.boxes.map((x) => x.n0));
  const n1 = Math.max(...b.boxes.map((x) => x.n1));
  const alongE = e1 - e0 >= n1 - n0;
  const [lo, hi] = alongE ? [e0, e1] : [n0, n1];
  let s = seed >>> 0 || 1;
  const next = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const cuts = [lo];
  while (cuts[cuts.length - 1] < hi)
    cuts.push(cuts[cuts.length - 1] + 8 + Math.round(next() * 8));
  cuts[cuts.length - 1] = hi;
  const parcels: Building[] = [];
  for (let k = 0; k < cuts.length - 1; k++) {
    const [a, z] = [cuts[k], cuts[k + 1]];
    const boxes: Box[] = [];
    for (const x of b.boxes) {
      const [p, q] = alongE ? [x.e0, x.e1] : [x.n0, x.n1];
      const from = Math.max(p, a);
      const to = Math.min(q, z);
      if (from >= to) continue;
      boxes.push(alongE ? { ...x, e0: from, e1: to } : { ...x, n0: from, n1: to });
    }
    const area = boxes.reduce((t, x) => t + (x.e1 - x.e0) * (x.n1 - x.n0), 0);
    if (area < MIN_BUILDING_M2) continue;
    parcels.push({
      material: b.material,
      stories: storiesFor(b.material, Math.max(area, SPLIT_M2 / 2), seed + k * 104729),
      area,
      boxes,
    });
  }
  return parcels;
}

/** Local east/north metres of the centre of cell (x, y). */
function cellCenter(g: Grid, sizeM: number, x: number, y: number): [number, number] {
  const cellM = sizeM / g.cols;
  return [-sizeM / 2 + (x + 0.5) * cellM, sizeM / 2 - (y + 0.5) * cellM];
}

/** Open ground; beyond the grid edge counts as open, so the edge is not mistaken for a wall. */
const isOpen = (g: Grid, x: number, y: number) =>
  x < 0 ||
  y < 0 ||
  x >= g.cols ||
  y >= g.rows ||
  g.cells[y * g.cols + x] === NONE ||
  g.cells[y * g.cols + x] === INK;

/** True when every cell within `r` cells of (x, y) is open ground. */
function clearAround(g: Grid, x: number, y: number, r: number): boolean {
  for (let dy = -r; dy <= r; dy++)
    for (let dx = -r; dx <= r; dx++) if (!isOpen(g, x + dx, y + dy)) return false;
  return true;
}

/**
 * Where a viewer starts: the open spot nearest the centre with `clearM` metres
 * of room and a building within `nearM` (a street, not the middle of a lawn).
 * Falls back to any roomy open spot; null when the whole area is built over.
 */
export function openSpot(
  g: Grid,
  sizeM: number,
  clearM = 2,
  nearM = 8,
): [number, number] | null {
  const cellM = sizeM / g.cols;
  const r = Math.ceil(clearM / cellM);
  const near = Math.ceil(nearM / cellM);
  const cx = Math.floor(g.cols / 2);
  const cy = Math.floor(g.rows / 2);
  let fallback: [number, number] | null = null;
  for (let d = 0; d < Math.max(g.cols, g.rows); d++)
    for (let y = cy - d; y <= cy + d; y++)
      for (let x = cx - d; x <= cx + d; x++) {
        if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) !== d) continue;
        if (x < 0 || y < 0 || x >= g.cols || y >= g.rows) continue;
        if (!clearAround(g, x, y, r)) continue;
        if (!clearAround(g, x, y, near)) return cellCenter(g, sizeM, x, y);
        fallback ??= cellCenter(g, sizeM, x, y);
      }
  return fallback;
}

/**
 * Street-lamp spots: on a `spacingM` lattice, the first open cell (with 1.5 m of
 * room) that lies 2-5 m from a building. Decoration only; not from the map.
 */
export function lampSpots(g: Grid, sizeM: number, spacingM = 22): [number, number][] {
  const cellM = sizeM / g.cols;
  const step = Math.max(1, Math.round(spacingM / cellM));
  const room = Math.max(1, Math.round(1.5 / cellM));
  const near = Math.max(room + 1, Math.round(5 / cellM));
  const out: [number, number][] = [];
  for (let ly = Math.floor(step / 2); ly < g.rows; ly += step)
    for (let lx = Math.floor(step / 2); lx < g.cols; lx += step) {
      search: for (let d = 0; d < step / 2; d++)
        for (let y = ly - d; y <= ly + d; y++)
          for (let x = lx - d; x <= lx + d; x++) {
            if (Math.max(Math.abs(x - lx), Math.abs(y - ly)) !== d) continue;
            if (x < 0 || y < 0 || x >= g.cols || y >= g.rows) continue;
            if (!clearAround(g, x, y, room) || clearAround(g, x, y, near)) continue;
            out.push(cellCenter(g, sizeM, x, y));
            break search;
          }
    }
  return out;
}
