import type * as THREE_NS from "three";
import { STORY_HEIGHT_M } from "@/core/extrude";
import type { Building, Material } from "@/core/reconstruct";

type Three = typeof THREE_NS;

/** One facade texture covers 4 windows across and 4 stories up. */
const TEX_W_M = 12;
const TEX_H_M = 4 * STORY_HEIGHT_M;

type Look = { wall: string; mortar: string | null; trim: string; roof: string };
const LOOKS: Record<Material, Look> = {
  brick: { wall: "#a65a43", mortar: "#7a3e2e", trim: "#d8cbb0", roof: "#2b2622" },
  frame: { wall: "#e2d8bd", mortar: "#b5a98b", trim: "#f2ead8", roof: "#3a3430" },
  stone: { wall: "#aaa69c", mortar: "#86827a", trim: "#c9c4b8", roof: "#34322f" },
  fireproof: { wall: "#8c8175", mortar: "#6c6257", trim: "#bdb3a4", roof: "#2a2724" },
};

/** Seeded so a rebuild of the same block looks the same. */
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

/** Procedural facade (colour + lit-window emissive) for one material. */
function facade(THREE: Three, m: Material, seed: number) {
  const W = 512;
  const H = 512;
  const look = LOOKS[m];
  const color = document.createElement("canvas");
  const glow = document.createElement("canvas");
  color.width = glow.width = W;
  color.height = glow.height = H;
  const c = color.getContext("2d")!;
  const g = glow.getContext("2d")!;
  const rand = rng(seed);
  c.fillStyle = look.wall;
  c.fillRect(0, 0, W, H);
  g.fillStyle = "#000";
  g.fillRect(0, 0, W, H);
  // Courses: brick rows, clapboard boards or stone blocks.
  if (look.mortar) {
    c.strokeStyle = look.mortar;
    c.lineWidth = m === "frame" ? 2 : 1;
    const row = m === "frame" ? 7 : m === "brick" ? 4 : 14;
    for (let y = 0; y < H; y += row) {
      c.beginPath();
      c.moveTo(0, y + 0.5);
      c.lineTo(W, y + 0.5);
      c.stroke();
      if (m === "stone" || m === "brick") {
        const step = m === "stone" ? 28 : 10;
        const off = (y / row) % 2 ? step / 2 : 0;
        for (let x = off; x < W; x += step) {
          c.beginPath();
          c.moveTo(x + 0.5, y);
          c.lineTo(x + 0.5, y + row);
          c.stroke();
        }
      }
    }
  }
  // Grime towards the ground.
  const grime = c.createLinearGradient(0, 0, 0, H);
  grime.addColorStop(0, "rgba(0,0,0,0)");
  grime.addColorStop(1, "rgba(0,0,0,0.25)");
  c.fillStyle = grime;
  c.fillRect(0, 0, W, H);
  // Windows: 4 per row, one row per story; tall sash windows of the period.
  const cw = W / 4;
  const ch = H / 4;
  for (let row = 0; row < 4; row++)
    for (let col = 0; col < 4; col++) {
      const ww = cw * (m === "fireproof" ? 0.5 : 0.34);
      const wh = ch * 0.5;
      const x = col * cw + (cw - ww) / 2;
      const y = row * ch + ch * 0.22;
      c.fillStyle = look.trim;
      c.fillRect(x - 4, y - 5, ww + 8, wh + 10);
      const lit = rand() < 0.38;
      c.fillStyle = lit ? "#f6c46a" : "#1c2228";
      c.fillRect(x, y, ww, wh);
      c.fillStyle = look.trim;
      c.fillRect(x, y + wh / 2 - 2, ww, 4); // sash bar
      if (lit) {
        g.fillStyle = rand() < 0.5 ? "#ffcf7a" : "#e8a54b";
        g.fillRect(x, y, ww, wh);
      }
    }
  const tex = (cv: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  return { map: tex(color), emissiveMap: tex(glow) };
}

/** Growable typed geometry buffers. */
class Buf {
  p: number[] = [];
  n: number[] = [];
  uv: number[] = [];
  /** A quad a-b-c-d (counter-clockwise from outside) with its normal. */
  quad(
    a: number[],
    b: number[],
    c: number[],
    d: number[],
    nrm: number[],
    uvs: number[][],
  ) {
    for (const [v, t] of [
      [a, uvs[0]],
      [b, uvs[1]],
      [c, uvs[2]],
      [a, uvs[0]],
      [c, uvs[2]],
      [d, uvs[3]],
    ] as const) {
      this.p.push(...v);
      this.n.push(...nrm);
      this.uv.push(...t);
    }
  }
  tri(a: number[], b: number[], c: number[], nrm: number[], uvs: number[][]) {
    for (const [v, t] of [
      [a, uvs[0]],
      [b, uvs[1]],
      [c, uvs[2]],
    ] as const) {
      this.p.push(...v);
      this.n.push(...nrm);
      this.uv.push(...t);
    }
  }
  geometry(THREE: Three) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    return g;
  }
}

/** Scene x = east, z = -north, y = up. */
const P = (e: number, n: number, y: number) => [e, y, -n];

function walls(
  b: Buf,
  e0: number,
  n0: number,
  e1: number,
  n1: number,
  h: number,
  vOff: number,
) {
  const u = (m: number) => m / TEX_W_M;
  const v0 = vOff;
  const v1 = vOff + h / TEX_H_M;
  const dE = e1 - e0;
  const dN = n1 - n0;
  // south, east, north, west faces
  b.quad(
    P(e0, n0, 0),
    P(e1, n0, 0),
    P(e1, n0, h),
    P(e0, n0, h),
    [0, 0, 1],
    [
      [0, v0],
      [u(dE), v0],
      [u(dE), v1],
      [0, v1],
    ],
  );
  b.quad(
    P(e1, n0, 0),
    P(e1, n1, 0),
    P(e1, n1, h),
    P(e1, n0, h),
    [1, 0, 0],
    [
      [0, v0],
      [u(dN), v0],
      [u(dN), v1],
      [0, v1],
    ],
  );
  b.quad(
    P(e1, n1, 0),
    P(e0, n1, 0),
    P(e0, n1, h),
    P(e1, n1, h),
    [0, 0, -1],
    [
      [0, v0],
      [u(dE), v0],
      [u(dE), v1],
      [0, v1],
    ],
  );
  b.quad(
    P(e0, n1, 0),
    P(e0, n0, 0),
    P(e0, n0, h),
    P(e0, n1, h),
    [-1, 0, 0],
    [
      [0, v0],
      [u(dN), v0],
      [u(dN), v1],
      [0, v1],
    ],
  );
}

const ZERO_UV = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];

/** Gable roof over one box, ridge along the long side. Gable ends use the wall material. */
function gable(
  roof: Buf,
  wall: Buf,
  e0: number,
  n0: number,
  e1: number,
  n1: number,
  h: number,
) {
  const alongE = e1 - e0 >= n1 - n0;
  const span = alongE ? n1 - n0 : e1 - e0;
  const rise = Math.min(3, span * 0.4);
  const top = h + rise;
  if (alongE) {
    const nm = (n0 + n1) / 2;
    const s = Math.hypot(rise, span / 2);
    roof.quad(
      P(e0, n0, h),
      P(e1, n0, h),
      P(e1, nm, top),
      P(e0, nm, top),
      [0, span / 2 / s, rise / s],
      ZERO_UV,
    );
    roof.quad(
      P(e1, n1, h),
      P(e0, n1, h),
      P(e0, nm, top),
      P(e1, nm, top),
      [0, span / 2 / s, -rise / s],
      ZERO_UV,
    );
    wall.tri(
      P(e1, n0, h),
      P(e1, n1, h),
      P(e1, nm, top),
      [1, 0, 0],
      [
        [0, 0],
        [0.1, 0],
        [0.05, 0.1],
      ],
    );
    wall.tri(
      P(e0, n1, h),
      P(e0, n0, h),
      P(e0, nm, top),
      [-1, 0, 0],
      [
        [0, 0],
        [0.1, 0],
        [0.05, 0.1],
      ],
    );
  } else {
    const em = (e0 + e1) / 2;
    const s = Math.hypot(rise, span / 2);
    roof.quad(
      P(e1, n0, h),
      P(e1, n1, h),
      P(em, n1, top),
      P(em, n0, top),
      [rise / s, span / 2 / s, 0],
      ZERO_UV,
    );
    roof.quad(
      P(e0, n1, h),
      P(e0, n0, h),
      P(em, n0, top),
      P(em, n1, top),
      [-rise / s, span / 2 / s, 0],
      ZERO_UV,
    );
    wall.tri(
      P(e0, n0, h),
      P(e1, n0, h),
      P(em, n0, top),
      [0, 0, 1],
      [
        [0, 0],
        [0.1, 0],
        [0.05, 0.1],
      ],
    );
    wall.tri(
      P(e1, n1, h),
      P(e0, n1, h),
      P(em, n1, top),
      [0, 0, -1],
      [
        [0, 0],
        [0.1, 0],
        [0.05, 0.1],
      ],
    );
  }
}

function flat(roof: Buf, e0: number, n0: number, e1: number, n1: number, h: number) {
  roof.quad(P(e0, n0, h), P(e1, n0, h), P(e1, n1, h), P(e0, n1, h), [0, 1, 0], ZERO_UV);
}

/**
 * All buildings as one wall mesh and one roof mesh per material, so a dense
 * downtown block stays at a handful of draw calls (Quest budget).
 */
export function buildCity(
  THREE: Three,
  buildings: Building[],
  seed: number,
): THREE_NS.Group {
  const group = new THREE.Group();
  group.name = "city";
  for (const m of ["brick", "frame", "stone", "fireproof"] as const) {
    const wall = new Buf();
    const roof = new Buf();
    buildings.forEach((bd, i) => {
      if (bd.material !== m) return;
      const h = bd.stories * STORY_HEIGHT_M;
      // Shift each building's texture rows so windows do not line up across a block.
      const vOff = ((i * 37) % 4) / 4;
      for (const x of bd.boxes) {
        walls(wall, x.e0, x.n0, x.e1, x.n1, h, vOff);
        const small = Math.min(x.e1 - x.e0, x.n1 - x.n0) <= 12;
        if (m === "frame" && small) gable(roof, wall, x.e0, x.n0, x.e1, x.n1, h);
        else flat(roof, x.e0, x.n0, x.e1, x.n1, h);
      }
    });
    if (wall.p.length === 0) continue;
    const { map, emissiveMap } = facade(THREE, m, seed + m.length);
    group.add(
      new THREE.Mesh(
        wall.geometry(THREE),
        new THREE.MeshStandardMaterial({
          map,
          emissiveMap,
          emissive: "#ffd28a",
          emissiveIntensity: 1.1,
          roughness: 0.9,
          side: THREE.DoubleSide,
        }),
      ),
      new THREE.Mesh(
        roof.geometry(THREE),
        new THREE.MeshStandardMaterial({
          color: LOOKS[m].roof,
          roughness: 1,
          side: THREE.DoubleSide,
        }),
      ),
    );
  }
  return group;
}

/** Gas street lamps: iron posts with glowing globes. Decorative, not from the map. */
export function buildLamps(THREE: Three, spots: [number, number][]): THREE_NS.Group {
  const group = new THREE.Group();
  group.name = "lamps";
  if (spots.length === 0) return group;
  const post = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.06, 0.09, 3.6, 6),
    new THREE.MeshStandardMaterial({ color: "#1b1a19", roughness: 0.6, metalness: 0.4 }),
    spots.length,
  );
  const globe = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.2, 10, 8),
    new THREE.MeshStandardMaterial({
      color: "#fff1c4",
      emissive: "#ffcc70",
      emissiveIntensity: 2.4,
    }),
    spots.length,
  );
  const halo = document.createElement("canvas");
  halo.width = halo.height = 64;
  const hc = halo.getContext("2d")!;
  const grad = hc.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,210,120,0.9)");
  grad.addColorStop(1, "rgba(255,210,120,0)");
  hc.fillStyle = grad;
  hc.fillRect(0, 0, 64, 64);
  const haloMat = new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(halo),
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
  });
  const m = new THREE.Matrix4();
  spots.forEach(([e, n], i) => {
    post.setMatrixAt(i, m.makeTranslation(e, 1.8, -n));
    globe.setMatrixAt(i, m.makeTranslation(e, 3.75, -n));
    const s = new THREE.Sprite(haloMat);
    s.position.set(e, 3.75, -n);
    s.scale.setScalar(2.4);
    group.add(s);
  });
  group.add(post, globe);
  return group;
}

/** Dusk sky dome: deep blue overhead fading to a smoky amber horizon. */
export function buildSky(THREE: Three): THREE_NS.Mesh {
  const cv = document.createElement("canvas");
  cv.width = 4;
  cv.height = 256;
  const c = cv.getContext("2d")!;
  const g = c.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, "#0b1020");
  g.addColorStop(0.45, "#1d2236");
  g.addColorStop(0.5, "#4a3a35");
  g.addColorStop(0.55, "#6b4a35");
  g.addColorStop(1, "#2a211c");
  c.fillStyle = g;
  c.fillRect(0, 0, 4, 256);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(900, 24, 16),
    new THREE.MeshBasicMaterial({
      map: tex,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    }),
  );
  sky.name = "sky";
  return sky;
}

/** Free every geometry, material and texture under `root`. */
export function disposeTree(root: THREE_NS.Object3D) {
  root.traverse((o) => {
    const mesh = o as THREE_NS.Mesh;
    mesh.geometry?.dispose();
    const mats = Array.isArray(mesh.material)
      ? mesh.material
      : mesh.material
        ? [mesh.material]
        : [];
    for (const mat of mats) {
      for (const v of Object.values(mat))
        if ((v as THREE_NS.Texture)?.isTexture) (v as THREE_NS.Texture).dispose();
      mat.dispose();
    }
  });
}
