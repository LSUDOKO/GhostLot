import type * as THREE_NS from "three";

type Three = typeof THREE_NS;

/** What a press on the panel does. */
export type PanelAction =
  | { kind: "key"; ch: string }
  | { kind: "back" }
  | { kind: "clear" }
  | { kind: "go" }
  | { kind: "pick"; query: string }
  | { kind: "year"; index: number }
  | { kind: "hide" }
  | { kind: "exit" };

export type PanelState = {
  text: string;
  message: string;
  busy: boolean;
  picks: { label: string; query: string }[];
  years: string[];
  year: number;
};

type Region = {
  x: number;
  y: number;
  w: number;
  h: number;
  id: string;
  action: PanelAction;
};

const W = 1024;
const H = 760;
const ROWS = ["1234567890", "QWERTYUIOP", "ASDFGHJKL'", "ZXCVBNM,.-"];

/**
 * In-VR search panel: one canvas texture on one plane. Immersive VR has no
 * system keyboard or DOM overlay, so the keyboard is drawn here and a press is
 * found from the ray hit's UV.
 */
export class VrPanel {
  readonly mesh: THREE_NS.Mesh;
  private ctx: CanvasRenderingContext2D;
  private tex: THREE_NS.CanvasTexture;
  private regions: Region[] = [];
  private hover: string | null = null;
  private state: PanelState;

  constructor(THREE: Three, state: PanelState) {
    const cv = document.createElement("canvas");
    cv.width = W;
    cv.height = H;
    this.ctx = cv.getContext("2d")!;
    this.tex = new THREE.CanvasTexture(cv);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.2, (1.2 * H) / W),
      new THREE.MeshBasicMaterial({
        map: this.tex,
        transparent: true,
        fog: false,
        toneMapped: false,
      }),
    );
    this.mesh.name = "vr-panel";
    this.mesh.renderOrder = 10;
    this.state = state;
    this.draw();
  }

  set(patch: Partial<PanelState>) {
    this.state = { ...this.state, ...patch };
    this.draw();
  }

  get text() {
    return this.state.text;
  }

  /** Action under a UV hit (0..1, v up), or null. */
  hit(uv: { x: number; y: number }): PanelAction | null {
    const r = this.at(uv);
    return r ? r.action : null;
  }

  setHover(uv: { x: number; y: number } | null) {
    const id = uv ? (this.at(uv)?.id ?? null) : null;
    if (id === this.hover) return;
    this.hover = id;
    this.draw();
  }

  private at(uv: { x: number; y: number }) {
    const x = uv.x * W;
    const y = (1 - uv.y) * H;
    return (
      this.regions.find(
        (r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h,
      ) ?? null
    );
  }

  private button(
    id: string,
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    action: PanelAction,
    accent = false,
  ) {
    const c = this.ctx;
    const hot = this.hover === id;
    c.save();
    c.fillStyle = accent ? (hot ? "#f5d98a" : "#e8c66a") : hot ? "#4a4036" : "#2a241f";
    c.strokeStyle = accent ? "#e8c66a" : "#5a5144";
    c.lineWidth = 2;
    c.beginPath();
    c.roundRect(x, y, w, h, 10);
    c.fill();
    c.stroke();
    c.fillStyle = accent ? "#14110f" : "#efe6d2";
    c.font = `600 ${h > 50 ? 28 : 24}px system-ui, sans-serif`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(label, x + w / 2, y + h / 2 + 1);
    c.restore();
    this.regions.push({ x, y, w, h, id, action });
  }

  private draw() {
    const c = this.ctx;
    const s = this.state;
    this.regions = [];
    c.clearRect(0, 0, W, H);
    c.fillStyle = "rgba(20,17,15,0.94)";
    c.strokeStyle = "#e8c66a";
    c.lineWidth = 3;
    c.beginPath();
    c.roundRect(2, 2, W - 4, H - 4, 24);
    c.fill();
    c.stroke();

    c.textAlign = "left";
    c.textBaseline = "alphabetic";
    c.fillStyle = "#e8c66a";
    c.font = "600 22px ui-monospace, monospace";
    c.fillText("GHOSTLOT TIME MACHINE", 32, 46);
    this.button("hide", W - 260, 18, 110, 44, "Hide", { kind: "hide" });
    this.button("exit", W - 140, 18, 110, 44, "Exit VR", { kind: "exit" });

    // Text field
    c.fillStyle = "#0d0b0a";
    c.strokeStyle = "#827763";
    c.lineWidth = 2;
    c.beginPath();
    c.roundRect(32, 74, W - 64, 64, 12);
    c.fill();
    c.stroke();
    c.font = "32px system-ui, sans-serif";
    c.fillStyle = s.text ? "#fbf7ee" : "#827763";
    c.fillText(s.text ? `${s.text}|` : "Type a city or a street address…", 50, 118);

    c.font = "22px system-ui, sans-serif";
    c.fillStyle = s.busy ? "#e8c66a" : "#cdc1a8";
    c.fillText(s.message.slice(0, 80), 34, 172);

    // Keyboard
    const kw = 86;
    const kh = 58;
    ROWS.forEach((row, r) => {
      const y = 194 + r * (kh + 8);
      const x0 = 32 + r * 14;
      [...row].forEach((ch, i) =>
        this.button(`k${ch}`, x0 + i * (kw + 8), y, kw, kh, ch, { kind: "key", ch }),
      );
    });
    const y5 = 194 + 4 * (kh + 8);
    this.button("space", 32, y5, 470, kh, "space", { kind: "key", ch: " " });
    this.button("back", 512, y5, 150, kh, "⌫", { kind: "back" });
    this.button("clear", 672, y5, 140, kh, "Clear", { kind: "clear" });
    this.button("go", 822, y5, 170, kh, s.busy ? "…" : "Go", { kind: "go" }, true);

    // Quick picks and editions
    c.fillStyle = "#ab9f88";
    c.font = "20px system-ui, sans-serif";
    const y6 = y5 + kh + 34;
    c.fillText("Try:", 34, y6 + 30);
    let x = 90;
    s.picks.forEach((p, i) => {
      const w = 24 + p.label.length * 13;
      this.button(`p${i}`, x, y6, w, 46, p.label, { kind: "pick", query: p.query });
      x += w + 10;
    });
    const y7 = y6 + 60;
    c.fillText("Year:", 34, y7 + 30);
    s.years.forEach((label, i) =>
      this.button(
        `y${i}`,
        100 + i * 140,
        y7,
        128,
        46,
        label,
        { kind: "year", index: i },
        i === s.year,
      ),
    );
    c.fillStyle = "#827763";
    c.font = "18px system-ui, sans-serif";
    c.fillText(
      "Trigger: press · Grip: show/hide · Left stick: walk · Right stick: turn",
      34,
      H - 16,
    );
    this.tex.needsUpdate = true;
  }

  dispose() {
    this.tex.dispose();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE_NS.Material).dispose();
  }
}

/** Apply a keyboard action to the typed text. */
export function editText(text: string, a: PanelAction): string {
  if (a.kind === "key") return (text + a.ch).slice(0, 80);
  if (a.kind === "back") return text.slice(0, -1);
  if (a.kind === "clear") return "";
  return text;
}
