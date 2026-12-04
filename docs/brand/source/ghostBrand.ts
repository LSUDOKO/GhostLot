import type { Ctx, Env, P } from "./core";
import type { Film } from "./film";
import { FELL, GEIST } from "./ghostFonts";
import { B, castShadow, drawGhost, drawLot, fillPath, grain, rect, roundRect } from "./ghostKit";

// GHOSTLOT BRAND · flat vector (pen-tool fills, no strokes, one upper-left light, grain on shade sides only).
// The idea in one sentence: a ghost made of an old fire-insurance map, hovering over the gold dashed lot line
// it used to stand on. Focal subject: the ghost. Light: upper left; its shadow falls down and right on the lot.
// Type is the site's own: IM Fell English (display, a 17th-century face, the "old map" voice) and Geist (text).

const FACES: [string, { data: string }][] = [["IM Fell English", { data: FELL }], ["Geist", { data: GEIST }]];
(() => {
  const g = globalThis as unknown as { FontFace?: new (f: string, s: ArrayBuffer, d?: Record<string, string>) => { load(): Promise<unknown> }; document?: { fonts: { add(f: unknown): void } } };
  if (!g.FontFace || !g.document) return;
  for (const [family, file] of FACES) {
    const bin = atob(file.data), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const face = new g.FontFace(family, u8.buffer, { weight: "1 1000" }); g.document.fonts.add(face); void face.load();
  }
})();

const begin = (ctx: Ctx, env: Env, W: number, H: number) => { ctx.setTransform(env.scale * (env.W / W), 0, 0, env.scale * (env.W / W), 0, 0); void H; };

/** A faint Sanborn block plan in the dark: streets are the ground, blocks a shade lighter, lots ruled inside. */
const blockPlan = (c: Ctx, x0: number, y0: number, x1: number, y1: number, cell: number, street: number, seed: number) => {
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let y = y0; y < y1; y += cell + street) for (let x = x0; x < x1; x += cell * 1.6 + street) {
    const w = cell * 1.6;
    fillPath(c, rect(x, y, w, cell), B.night2);
    // lots: a row along each long side of the block, divided by hairline gaps of ground
    const n = 4 + Math.floor(r() * 3), lw = w / n;
    for (let i = 0; i < n; i++) for (const row of [0, 1]) {
      const fill = r() < 0.16 ? "#2f2722" : r() < 0.3 ? "#27221c" : B.night2;
      fillPath(c, rect(x + i * lw + 1.5, y + row * (cell / 2) + 1.5, lw - 3, cell / 2 - 3), fill);
    }
  }
};

// ---------------------------------------------------------------- the mark (app-icon tile)
const drawMarkAt = (c: Ctx, x: number, y: number, s: number, tile = true) => {
  const k = s / 1000;
  if (tile) {
    fillPath(c, roundRect(x, y, s, s, 210 * k, 10), B.ink);
    c.save(); c.beginPath(); const rr = roundRect(x, y, s, s, 210 * k, 10); c.moveTo(rr[0][0], rr[0][1]); rr.forEach((p) => c.lineTo(p[0], p[1])); c.closePath(); c.clip();
    blockPlan(c, x - 40 * k, y - 30 * k, x + s + 40 * k, y + s + 40 * k, 150 * k, 34 * k, 11);
    // a vignette plane: the far corners sink into the ink so the lot reads as lit
    const g = c.createRadialGradient(x + s * 0.45, y + s * 0.45, s * 0.15, x + s * 0.5, y + s * 0.5, s * 0.72);
    g.addColorStop(0, "rgba(20,17,15,0)"); g.addColorStop(1, "rgba(20,17,15,0.92)"); c.fillStyle = g; c.fillRect(x, y, s, s);
    c.restore();
  }
  // the lot: gold dashed property line, seen from above, the ghost hovering over its back half
  drawLot(c, x + 190 * k, y + 600 * k, x + 810 * k, y + 870 * k, 34 * k, 18 * k, 12 * k);
  castShadow(c, x + 560 * k, y + 800 * k, 210 * k, 40 * k, 0.55);
  drawGhost(c, x + 170 * k, y + 70 * k, 660 * k, -6, 7);
};

const LOGO_W = 1024;
export const ghostLogo: Film = {
  meta: { title: "ghostLogo", W: LOGO_W, H: LOGO_W, fps: 30, bpm: 60, durationFrames: 1 },
  assets: { images: {} },
  shots: [{ id: "logo", start: 0, end: 1, draw: (ctx: Ctx, _f: number, env: Env) => { begin(ctx, env, LOGO_W, LOGO_W); ctx.clearRect(0, 0, LOGO_W, LOGO_W); drawMarkAt(ctx, 12, 12, 1000); } }],
};

// ---------------------------------------------------------------- the banner
const BW = 1600, BH = 520;
const drawBanner = (c: Ctx, env: Env) => {
  begin(c, env, BW, BH);
  fillPath(c, rect(0, 0, BW, BH), B.ink);
  blockPlan(c, -60, -40, BW + 80, BH + 60, 150, 34, 23);
  // one light, upper left: a soft lamp pool behind the ghost, everything else falls to ink at the right edge
  const g = c.createRadialGradient(330, 250, 40, 420, 270, 900);
  g.addColorStop(0, "rgba(232,198,106,0.10)"); g.addColorStop(0.35, "rgba(20,17,15,0.55)"); g.addColorStop(1, "rgba(20,17,15,0.94)");
  c.fillStyle = g; c.fillRect(0, 0, BW, BH);
  // the mark, untiled, standing on the scene's own plan
  drawLot(c, 120, 330, 560, 480, 26, 14, 9);
  castShadow(c, 400, 430, 160, 30, 0.6);
  drawGhost(c, 110, 20, 460, -6, 9);
  // words: name in Fell, the promise in Geist, a gold rule between them
  c.textBaseline = "alphabetic";
  c.fillStyle = B.paper; c.font = `400 148px "IM Fell English"`; c.fillText("Ghost", 640, 250);
  const gw = c.measureText("Ghost").width; c.fillStyle = B.lamp; c.fillText("Lot", 640 + gw - 6, 250);
  fillPath(c, rect(646, 284, 120, 5), B.lamp);
  c.fillStyle = B.paper; c.font = `500 34px "Geist"`; c.fillText("What stood on this lot before?", 646, 344);
  c.fillStyle = "#b9ae98"; c.font = `400 25px "Geist"`;
  c.fillText("Sanborn fire-insurance maps (1884–1929), read by AI with the map crop", 646, 392);
  c.fillText("behind every claim, cross-checked with EPA records, walkable in VR.", 646, 426);
  // the legend chips: Sanborn's own colour code, which the 3D rebuild reads
  const chips: [string, string][] = [[B.brick, "brick"], [B.frame, "frame"], [B.stone, "stone"]];
  let cx = 646; c.font = `500 20px "Geist"`;
  for (const [col, label] of chips) { fillPath(c, roundRect(cx, 452, 18, 18, 3, 3), col); c.fillStyle = "#b9ae98"; c.fillText(label, cx + 26, 468); cx += 26 + c.measureText(label).width + 26; }
};
export const ghostBanner: Film = {
  meta: { title: "ghostBanner", W: BW, H: BH, fps: 30, bpm: 60, durationFrames: 1 },
  assets: { images: {} },
  shots: [{ id: "banner", start: 0, end: 1, draw: (ctx: Ctx, _f: number, env: Env) => drawBanner(ctx, env) }],
};

// ---------------------------------------------------------------- the brand sheet
const SW = 1600, SH = 1000;
const drawSheet = (c: Ctx, env: Env) => {
  begin(c, env, SW, SH);
  fillPath(c, rect(0, 0, SW, SH), B.paper);
  grain(c, 0, 0, SW, SH, 5, 0.02, "#8a7a5c", 0.12);
  c.fillStyle = B.ink; c.font = `400 64px "IM Fell English"`; c.fillText("GhostLot brand kit", 80, 120);
  c.font = `400 22px "Geist"`; c.fillStyle = "#5c5242"; c.fillText("Mark · wordmark · palette · type. Palette and type come from the site (src/app/globals.css).", 82, 160);
  // the mark on ink and the bare mark on paper
  drawMarkAt(c, 80, 210, 360, true);
  fillPath(c, roundRect(470, 210, 360, 360, 76, 8), "#cdbf9f");
  drawLot(c, 470 + 68, 210 + 216, 470 + 292, 210 + 313, 12, 7, 4.5, B.lampS);
  castShadow(c, 470 + 202, 210 + 288, 76, 15, 0.22);
  drawGhost(c, 470 + 61, 210 + 25, 238, -6, 3);
  // wordmark lockup on ink
  fillPath(c, roundRect(860, 210, 660, 360, 40, 8), B.ink);
  c.font = `400 112px "IM Fell English"`; c.fillStyle = B.paper; c.fillText("Ghost", 920, 410);
  const gw = c.measureText("Ghost").width; c.fillStyle = B.lamp; c.fillText("Lot", 920 + gw - 5, 410);
  fillPath(c, rect(925, 440, 90, 4), B.lamp);
  c.font = `400 22px "Geist"`; c.fillStyle = "#b9ae98"; c.fillText("What stood on this lot before?", 925, 490);
  // palette
  const sw: [string, string, string][] = [[B.ink, "Ink", "#14110f"], [B.paper, "Paper", "#efe6d2"], [B.lamp, "Lamp", "#e8c66a"], [B.brick, "Brick", "#d98c8c"], [B.frame, "Frame", "#ecd27a"], [B.stone, "Stone", "#7fa7c9"], [B.hazard, "Hazard", "#f08a7e"]];
  let x = 80;
  for (const [col, name, hex] of sw) {
    if (col === B.paper) fillPath(c, roundRect(x - 2, 638, 184, 154, 17, 5), "#cdbf9f");
    fillPath(c, roundRect(x, 640, 180, 150, 16, 5), col);
    c.fillStyle = B.ink; c.font = `500 22px "Geist"`; c.fillText(name, x + 2, 826);
    c.fillStyle = "#5c5242"; c.font = `400 19px "Geist"`; c.fillText(hex, x + 2, 852);
    x += 205;
  }
  // type specimen
  c.fillStyle = B.ink; c.font = `400 44px "IM Fell English"`; c.fillText("IM Fell English — display", 80, 930);
  c.font = `400 28px "Geist"`; c.fillText("Geist — interface and body text", 860, 930);
};
export const ghostSheet: Film = {
  meta: { title: "ghostSheet", W: SW, H: SH, fps: 30, bpm: 60, durationFrames: 1 },
  assets: { images: {} },
  shots: [{ id: "sheet", start: 0, end: 1, draw: (ctx: Ctx, _f: number, env: Env) => drawSheet(ctx, env) }],
};

export type { P };
