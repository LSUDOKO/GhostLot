import { rng, type Ctx, type P } from "./core";
import { smooth } from "./gallery";

// GHOSTLOT BRAND KIT · flat vector, built the way it is built in a vector app: closed pen-tool paths, each
// filled with ONE flat colour the instant it closes, no strokes anywhere (an edge is where two fills meet),
// depth from overlapping planes, a crisp shade shape on the side away from the light, and a grain brush
// over that shade only. LIGHT: upper left, so every shade side is the right-hand side.
//
// The palette is the site's own (src/app/globals.css): ink, paper, lamp gold, and the Sanborn legend
// colours the site already uses for brick (pink) and stone (blue), plus Sanborn's yellow for frame.

export const B = {
  ink: "#14110f", night: "#1c1814", night2: "#241f1a", ground: "#2b251f",
  paper: "#efe6d2", paperS: "#d9cdb3",
  lamp: "#e8c66a", lampS: "#c9a44a",
  brick: "#d98c8c", brickS: "#c07474",
  frame: "#ecd27a", frameS: "#d6b95e",
  stone: "#7fa7c9", stoneS: "#6890b3",
  hazard: "#f08a7e",
};

export type Shape = P[];
export const fillPath = (c: Ctx, pts: P[], fill: string | CanvasGradient) => {
  c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.closePath(); c.fillStyle = fill; c.fill();
};
export const clipTo = (c: Ctx, pts: P[]) => { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.closePath(); c.clip(); };
export const rect = (x: number, y: number, w: number, h: number): P[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
export const roundRect = (x: number, y: number, w: number, h: number, r: number, n = 6): P[] => {
  const out: P[] = []; const cs: [number, number, number][] = [[x + w - r, y + r, -Math.PI / 2], [x + w - r, y + h - r, 0], [x + r, y + h - r, Math.PI / 2], [x + r, y + r, Math.PI]];
  for (const [cx, cy, a0] of cs) for (let i = 0; i <= n; i++) { const a = a0 + (i / n) * (Math.PI / 2); out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  return out;
};
export const xf = (pts: P[], o: P, deg: number, s = 1): P[] => { const a = (deg * Math.PI) / 180, c = Math.cos(a), n = Math.sin(a); return pts.map(([x, y]) => [o[0] + (x * c - y * n) * s, o[1] + (x * n + y * c) * s] as P); };

/** The grain brush: a raster speckle painted in a broad pass, clipped by the caller to a shade shape. */
export const grain = (c: Ctx, x0: number, y0: number, x1: number, y1: number, seed: number, density: number, colour: string, alpha: number) => {
  const r = rng(seed), n = Math.round((x1 - x0) * (y1 - y0) * density);
  c.fillStyle = colour;
  for (let i = 0; i < n; i++) { c.globalAlpha = alpha * (0.4 + r() * 0.6); const s = 0.8 + r() * 1.6; c.fillRect(x0 + r() * (x1 - x0), y0 + r() * (y1 - y0), s, s); }
  c.globalAlpha = 1;
};

// ---------------------------------------------------------------- the ghost, in its own 0..1000 box
// Anchors placed by eye over a draped sheet: a dome head a little narrower than the hem, the cloth falling
// almost straight and flaring at the bottom, and a hem that hangs in three soft folds with the cusps
// pulled up between them. The centre of the box is (500, 500); the head crown is at y 90, the hem at y 900.
const HEAD: P[] = [[262, 470], [268, 352], [306, 246], [380, 158], [500, 118], [620, 158], [694, 246], [732, 352], [738, 470]];
const HEM: P[] = [[770, 870], [738, 918], [690, 922], [652, 872], [616, 928], [552, 936], [510, 880], [470, 932], [404, 930], [364, 872], [322, 920], [268, 914], [232, 866]];
export const ghostOutline = (): P[] => {
  const right = smooth([...HEAD.slice(4), [748, 600], [760, 760], [770, 870]], false, 10);
  const left = smooth([[232, 866], [242, 760], [254, 600], ...HEAD.slice(0, 5)], false, 10);
  const hem = smooth(HEM, false, 8);
  return [...right, ...hem.slice(1), ...left.slice(1)];
};
// the shade: the right-hand third of the cloth, its edge a long curve following the form
export const ghostShade = (): P[] => smooth([[560, 130], [640, 190], [700, 300], [718, 470], [728, 650], [736, 820], [700, 940], [820, 940], [820, 100]], true, 10);
export const EYES: [number, number, number, number][] = [[418, 392, 34, 50], [560, 392, 34, 50]];

/**
 * Draws the ghost made of an old map into box (x, y, size), tilted by `deg`. The lower cloth is a Sanborn
 * block plan seen from above: lots in the legend colours, the paper showing through as property lines and
 * one street. `ground` is the colour the cast shadow is laid on.
 */
export const drawGhost = (c: Ctx, x: number, y: number, size: number, deg = -6, seed = 7) => {
  const k = size / 1000, o: P = [x + size / 2, y + size / 2];
  const T = (pts: P[]) => xf(pts.map(([px, py]) => [px - 500, py - 500] as P), o, deg, k);
  const body = T(ghostOutline());
  // 1. the cloth, one flat paper fill
  fillPath(c, body, B.paper);
  // 2. the map in the lower cloth, clipped to the cloth: lots in legend colours, paper gaps between them
  c.save(); clipTo(c, body);
  const lots: [number, number, number, number, string][] = [
    [190, 600, 150, 120, B.brick], [352, 600, 118, 120, B.frame], [482, 600, 96, 120, B.frame], [590, 600, 230, 120, B.stone],
    [190, 784, 210, 200, B.frame], [412, 784, 150, 200, B.brick], [574, 784, 120, 200, B.brick], [706, 784, 120, 200, B.frame],
  ];
  for (const [lx, ly, lw, lh, col] of lots) fillPath(c, T(rect(lx, ly, lw, lh)), col);
  // a frame dwelling's porch and a brick building's light well: the small notches a Sanborn plan is full of
  fillPath(c, T(rect(392, 600, 40, 26)), B.paper);
  fillPath(c, T(rect(612, 784, 44, 40)), B.paper);
  // 3. the shade side: a crisp darker plane over everything on the right, then grain on that plane only
  const shade = T(ghostShade());
  c.save(); clipTo(c, shade); c.fillStyle = "rgba(20,17,15,0.16)"; c.fillRect(x - size, y - size, size * 3, size * 3);
  grain(c, x + size * 0.45, y, x + size * 0.95, y + size, seed, 0.012 / Math.max(k, 0.2), B.ink, 0.22);
  c.restore();
  c.restore();
  // 4. the eyes: two tall ink ovals, each with one small catchlight toward the light
  for (const [ex, ey, rx, ry] of EYES) {
    const ov: P[] = Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * Math.PI * 2; return [ex + Math.cos(a) * rx, ey + Math.sin(a) * ry] as P; });
    fillPath(c, T(ov), B.ink);
    const cl: P[] = Array.from({ length: 20 }, (_, i) => { const a = (i / 20) * Math.PI * 2; return [ex - rx * 0.32 + Math.cos(a) * rx * 0.26, ey - ry * 0.38 + Math.sin(a) * ry * 0.2] as P; });
    fillPath(c, T(cl), B.paper);
  }
};

/** The lot: a gold dashed property line seen from above, as on the map, made of filled dash shapes. */
export const drawLot = (c: Ctx, x0: number, y0: number, x1: number, y1: number, dash: number, gap: number, t: number, colour = B.lamp) => {
  const runs: [P, P][] = [[[x0, y0], [x1, y0]], [[x1, y0], [x1, y1]], [[x1, y1], [x0, y1]], [[x0, y1], [x0, y0]]];
  for (const [a, b] of runs) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
    for (let s = 0; s < L; s += dash + gap) {
      const e = Math.min(L, s + dash), nx = -uy * t / 2, ny = ux * t / 2;
      const p: P = [a[0] + ux * s, a[1] + uy * s], q: P = [a[0] + ux * e, a[1] + uy * e];
      fillPath(c, [[p[0] + nx, p[1] + ny], [q[0] + nx, q[1] + ny], [q[0] - nx, q[1] - ny], [p[0] - nx, p[1] - ny]], colour);
    }
  }
};

/** A long soft shadow thrown right by the upper-left light: an ellipse ramped from its foot to nothing. */
export const castShadow = (c: Ctx, cx: number, cy: number, rx: number, ry: number, alpha: number) => {
  const g = c.createLinearGradient(cx - rx, cy, cx + rx, cy);
  g.addColorStop(0, `rgba(8,6,5,${alpha})`); g.addColorStop(1, "rgba(8,6,5,0)");
  const pts: P[] = Array.from({ length: 48 }, (_, i) => { const a = (i / 48) * Math.PI * 2; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry] as P; });
  fillPath(c, pts, g);
};
