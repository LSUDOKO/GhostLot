"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type * as THREE_NS from "three";
import type { LonLat } from "@/core/geo";
import {
  editionGroups,
  groupLabel,
  looksLikeAddress,
  parseLatLon,
  resolvePlace,
  type Place,
} from "@/core/places";
import { lampSpots, openSpot, reconstruct } from "@/core/reconstruct";
import { buildCity, buildLamps, buildSky, disposeTree } from "./city/build-city";
import { maybeInstallQuestEmulator } from "./city/emulate";
import { composeGround, type GroundSheet } from "./city/ground";
import { editText, VrPanel, type PanelAction } from "./city/panel";
import { Logo } from "./Logo";

/** Rebuilt square, metres per side, and its map raster size. */
const SIZE_M = 320;
const PX = 2048;

type Pick = { label: string; query: string };
type SheetsResponse = {
  matchedAddress: string | null;
  point: LonLat;
  overlaySheets: (GroundSheet & { year: number; title: string })[];
  nearest: { center: LonLat; distanceMeters: number } | null;
};
type Loaded = {
  point: LonLat;
  label: string;
  sheets: SheetsResponse["overlaySheets"];
  groups: number[][];
};

/** Farthest a mapped block may be to stand in for an uncovered address. */
const NEAREST_MAX_M = 2000;

export const RECONSTRUCTION_NOTE =
  "Reconstructed from Sanborn fire-insurance map colours: footprints and materials come from the map; heights, windows and lamps are estimated. Not a photograph.";

/**
 * "Walk the old city": type a city or address, and the block around it is
 * rebuilt from the real pre-1931 Sanborn sheets, on screen or in a WebXR
 * headset (Meta Quest). Works without the AI map reading.
 */
export function TimeMachine({ places, picks }: { places: Place[]; picks: Pick[] }) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{
    show: (l: Loaded, yearIdx: number, signal: AbortSignal) => Promise<string>;
    enterVr: () => Promise<void>;
    exitVr: () => void;
    view: (street: boolean) => void;
    panel: (patch: Parameters<VrPanel["set"]>[0]) => void;
  } | null>(null);
  const loaded = useRef<Loaded | null>(null);
  const abort = useRef<AbortController | null>(null);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("Loading the 1921 city…");
  const [years, setYears] = useState<string[]>([]);
  const [yearIdx, setYearIdx] = useState(0);
  const [vr, setVr] = useState<boolean | null>(null);
  const [ready, setReady] = useState(false);
  const [street, setStreet] = useState(false);
  const [inVr, setInVr] = useState(false);

  const say = (m: string, b = false) => {
    setMessage(m);
    setBusy(b);
    api.current?.panel({ message: m, busy: b });
  };

  /** Rebuild `l` for edition group `idx` (default: the latest). */
  const show = async (l: Loaded, idx: number) => {
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    loaded.current = l;
    const labels = l.groups.map(groupLabel);
    setYears(labels);
    setYearIdx(idx);
    api.current?.panel({ years: labels, year: idx });
    say(`Rebuilding ${l.label} in ${labels[idx]}…`, true);
    try {
      const done = await api.current!.show(l, idx, ctrl.signal);
      if (!ctrl.signal.aborted) say(done);
    } catch (e) {
      if (!ctrl.signal.aborted)
        say(e instanceof Error ? e.message : "Could not rebuild this block.");
    }
  };

  /** Resolve a typed city or address to a point, then rebuild around it. */
  const go = async (raw: string) => {
    const q = raw.trim();
    if (!q) return;
    const place = resolvePlace(q, places);
    const coords = parseLatLon(q);
    let point: LonLat;
    let label: string;
    if (coords) {
      point = coords;
      label = `The block at ${q}`;
    } else if (place) {
      point = place.center;
      label = place.name;
    } else if (looksLikeAddress(q)) {
      say(`Finding ${q}…`, true);
      const res = await fetch(`/api/v1/sheets?address=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (!res.ok) return say(data.message ?? "Address not found.");
      point = data.point;
      label = data.matchedAddress ?? q;
    } else {
      return say(
        `"${q}" is not mapped yet. GhostLot has old maps for ${places.map((p) => p.name).join(", ")}.`,
      );
    }
    let res = await fetch(`/api/v1/sheets?lat=${point[1]}&lon=${point[0]}`);
    let data: SheetsResponse = await res.json();
    // Only stand in for a nearby block; a block in another city is not this street.
    if (
      res.ok &&
      data.overlaySheets.length === 0 &&
      data.nearest &&
      data.nearest.distanceMeters > NEAREST_MAX_M
    )
      return say(
        `No old maps cover ${label} yet. GhostLot has old maps for ${places.map((p) => p.name).join(", ")}.`,
      );
    if (res.ok && data.overlaySheets.length === 0 && data.nearest) {
      point = data.nearest.center;
      label = `${label} (nearest mapped block, ${Math.round(data.nearest.distanceMeters)} m away)`;
      res = await fetch(`/api/v1/sheets?lat=${point[1]}&lon=${point[0]}`);
      data = await res.json();
    }
    if (!res.ok || data.overlaySheets.length === 0)
      return say(`No old maps cover ${label}.`);
    const groups = editionGroups(data.overlaySheets.map((s) => s.year));
    await show({ point, label, sheets: data.overlaySheets, groups }, groups.length - 1);
  };
  const goRef = useRef(go);
  const showRef = useRef(show);
  useEffect(() => {
    goRef.current = go;
    showRef.current = show;
  });

  useEffect(() => {
    let disposed = false;
    let cleanup = () => {};
    (async () => {
      await maybeInstallQuestEmulator();
      const THREE = await import("three");
      const { OrbitControls } =
        await import("three/examples/jsm/controls/OrbitControls.js");
      if (disposed || !host.current) return;
      const el = host.current;
      const renderer = new THREE.WebGLRenderer({ antialias: true });
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
      renderer.setSize(el.clientWidth, el.clientHeight);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.35;
      renderer.xr.enabled = true;
      renderer.xr.setFoveation(1);
      el.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.fog = new THREE.FogExp2("#2a211c", 0.011);
      scene.add(buildSky(THREE));
      scene.add(new THREE.HemisphereLight("#a9b8d6", "#4a382a", 1.9));
      const moon = new THREE.DirectionalLight("#c8d4ea", 2.2);
      moon.position.set(-60, 120, 40);
      scene.add(moon);
      const earth = new THREE.Mesh(
        new THREE.CircleGeometry(900, 48),
        new THREE.MeshStandardMaterial({ color: "#1f1a16", roughness: 1 }),
      );
      earth.rotation.x = -Math.PI / 2;
      earth.position.y = -0.02;
      scene.add(earth);
      const groundMat = new THREE.MeshStandardMaterial({
        color: "#6a6355",
        roughness: 1,
        transparent: true,
      });
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(SIZE_M, SIZE_M), groundMat);
      ground.rotation.x = -Math.PI / 2;
      ground.name = "ground";
      scene.add(ground);

      // The viewer rides a dolly: walking and turning move the dolly, the headset moves the camera inside it.
      const dolly = new THREE.Group();
      scene.add(dolly);
      const camera = new THREE.PerspectiveCamera(
        65,
        el.clientWidth / el.clientHeight,
        0.05,
        2000,
      );
      dolly.add(camera);
      const controls = new OrbitControls(camera, renderer.domElement);
      controls.maxPolarAngle = Math.PI / 2.05;
      controls.minDistance = 2;
      controls.maxDistance = 260;

      const panel = new VrPanel(THREE, {
        text: "",
        message: "",
        busy: false,
        picks: picks.map((p) => ({ label: p.label, query: p.query })),
        years: [],
        year: 0,
      });
      panel.mesh.visible = false;
      scene.add(panel.mesh);

      let city: THREE_NS.Object3D | null = null;
      let spot: [number, number] = [0, 0];
      /** Street-level gaze target: the nearest building. */
      let look: [number, number] = [0, -6];

      let street = false;
      const placeViewer = () => {
        dolly.position.set(spot[0], 0, -spot[1]);
        // In VR, face the nearest building; desktop orbits around the dolly instead.
        const yaw = Math.atan2(-(look[0] - spot[0]), look[1] - spot[1]);
        dolly.rotation.set(0, renderer.xr.isPresenting ? yaw : 0, 0);
        if (!renderer.xr.isPresenting) {
          if (street) {
            camera.position.set(0, 1.7, 0);
            controls.target.set(look[0] - spot[0], 4, -(look[1] - spot[1]));
          } else {
            camera.position.set(-80, 75, 120);
            controls.target.set(0, 0, 0);
          }
          controls.update();
        }
      };

      const showBlock = async (l: Loaded, idx: number, signal: AbortSignal) => {
        const years = new Set(l.groups[idx]);
        const sheets = l.sheets.filter((s) => years.has(s.year));
        const canvas = await composeGround(sheets, l.point, SIZE_M, PX, signal);
        if (signal.aborted) return "";
        const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
        const { buildings, grid } = reconstruct(
          ctx.getImageData(0, 0, PX, PX).data,
          PX,
          SIZE_M,
          1,
        );
        if (city) {
          scene.remove(city);
          disposeTree(city);
        }
        city = new THREE.Group();
        city.add(
          buildCity(THREE, buildings, Math.round(l.point[0] * 1e5)),
          buildLamps(THREE, lampSpots(grid, SIZE_M)),
        );
        scene.add(city);
        groundMat.map?.dispose();
        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
        groundMat.map = tex;
        groundMat.needsUpdate = true;
        spot = openSpot(grid, SIZE_M) ?? [0, 0];
        let best = Infinity;
        for (const b of buildings)
          for (const x of b.boxes) {
            const c: [number, number] = [(x.e0 + x.e1) / 2, (x.n0 + x.n1) / 2];
            const d = Math.hypot(c[0] - spot[0], c[1] - spot[1]);
            if (d < best) [best, look] = [d, c];
          }
        placeViewer();
        const pages = sheets.map((s) => s.title.split("|").pop()!.trim()).join(", ");
        return `${l.label} in ${groupLabel(l.groups[idx])}: ${buildings.length} buildings rebuilt from Sanborn sheets (${pages}). Heights are estimates.`;
      };

      // --- VR input -------------------------------------------------------
      const ray = new THREE.Raycaster();
      const tmpM = new THREE.Matrix4();
      const controllers = [0, 1].map((i) => {
        const c = renderer.xr.getController(i);
        const line = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(0, 0, -1),
          ]),
          new THREE.LineBasicMaterial({ color: "#e8c66a" }),
        );
        line.scale.z = 8;
        c.add(line);
        dolly.add(c);
        return c;
      });
      const aim = (c: THREE_NS.Object3D) => {
        tmpM.identity().extractRotation(c.matrixWorld);
        ray.ray.origin.setFromMatrixPosition(c.matrixWorld);
        ray.ray.direction.set(0, 0, -1).applyMatrix4(tmpM);
        return ray;
      };
      const showPanel = (visible: boolean) => {
        panel.mesh.visible = visible;
        if (!visible) return;
        const head = renderer.xr.getCamera();
        const pos = new THREE.Vector3().setFromMatrixPosition(head.matrixWorld);
        const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(
          head.getWorldQuaternion(new THREE.Quaternion()),
        );
        fwd.y = 0;
        fwd.normalize();
        panel.mesh.position.copy(pos).addScaledVector(fwd, 1.1);
        panel.mesh.position.y = pos.y - 0.2;
        panel.mesh.lookAt(pos.x, pos.y - 0.2, pos.z);
      };
      const onPanel = (a: PanelAction) => {
        if (a.kind === "hide") return showPanel(false);
        if (a.kind === "exit") return renderer.xr.getSession()?.end();
        if (a.kind === "go") return void goRef.current(panel.text);
        if (a.kind === "pick") {
          panel.set({ text: a.query });
          return void goRef.current(a.query);
        }
        if (a.kind === "year") {
          if (loaded.current) void showRef.current(loaded.current, a.index);
          return;
        }
        panel.set({ text: editText(panel.text, a) });
      };
      for (const c of controllers) {
        c.addEventListener("select", () => {
          aim(c);
          if (panel.mesh.visible) {
            const hit = ray.intersectObject(panel.mesh, false)[0];
            if (hit?.uv) {
              const a = panel.hit(hit.uv);
              if (a) onPanel(a);
              return;
            }
          }
          // Teleport to open ground (not onto a roof).
          const hit = ray.intersectObjects([ground, ...(city ? [city] : [])], true)[0];
          if (hit && hit.object === ground)
            dolly.position.set(hit.point.x, 0, hit.point.z);
        });
        c.addEventListener("squeeze", () => showPanel(!panel.mesh.visible));
      }

      let snapReady = true;
      const fwd = new THREE.Vector3();
      let last = performance.now();
      renderer.setAnimationLoop((t) => {
        const dt = Math.min(0.1, (t - last) / 1000);
        last = t;
        const session = renderer.xr.getSession();
        if (session) {
          let hovered: { x: number; y: number } | null = null;
          for (const c of controllers) {
            if (!panel.mesh.visible) break;
            const hit = aim(c).intersectObject(panel.mesh, false)[0];
            if (hit?.uv) hovered = hit.uv;
          }
          panel.setHover(hovered);
          for (const src of session.inputSources) {
            const ax = src.gamepad?.axes;
            if (!ax || ax.length < 4) continue;
            if (src.handedness === "left" && Math.hypot(ax[2], ax[3]) > 0.15) {
              renderer.xr.getCamera().getWorldDirection(fwd);
              fwd.y = 0;
              fwd.normalize();
              const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
              dolly.position
                .addScaledVector(fwd, -ax[3] * 3 * dt)
                .addScaledVector(right, ax[2] * 3 * dt);
            }
            if (src.handedness === "right") {
              if (Math.abs(ax[2]) > 0.7 && snapReady) {
                dolly.rotation.y -= Math.sign(ax[2]) * (Math.PI / 6);
                snapReady = false;
              } else if (Math.abs(ax[2]) < 0.3) snapReady = true;
            }
          }
        } else controls.update();
        renderer.render(scene, camera);
      });

      renderer.xr.addEventListener("sessionstart", () => {
        controls.enabled = false;
        setInVr(true);
        camera.position.set(0, 0, 0);
        camera.rotation.set(0, 0, 0);
        placeViewer();
        setTimeout(() => showPanel(true), 300);
      });
      renderer.xr.addEventListener("sessionend", () => {
        controls.enabled = true;
        setInVr(false);
        panel.mesh.visible = false;
        placeViewer();
      });

      const onResize = () => {
        if (renderer.xr.isPresenting) return;
        camera.aspect = el.clientWidth / el.clientHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(el.clientWidth, el.clientHeight);
      };
      window.addEventListener("resize", onResize);

      api.current = {
        show: showBlock,
        panel: (p) => panel.set(p),
        enterVr: async () => {
          const session = await navigator.xr!.requestSession("immersive-vr", {
            optionalFeatures: ["local-floor", "bounded-floor"],
          });
          renderer.xr.setReferenceSpaceType("local-floor");
          await renderer.xr.setSession(session);
        },
        exitVr: () => void renderer.xr.getSession()?.end(),
        view: (s) => {
          street = s;
          controls.minDistance = s ? 0.5 : 2;
          placeViewer();
        },
      };
      const supported = await navigator.xr
        ?.isSessionSupported("immersive-vr")
        .catch(() => false);
      if (disposed) return;
      setVr(!!supported);
      setReady(true);

      const qs = new URLSearchParams(window.location.search);
      void goRef.current(qs.get("q") ?? picks[0]?.query ?? places[0]?.name ?? "");

      cleanup = () => {
        abort.current?.abort();
        window.removeEventListener("resize", onResize);
        renderer.setAnimationLoop(null);
        void renderer.xr
          .getSession()
          ?.end()
          .catch(() => {});
        controls.dispose();
        panel.dispose();
        disposeTree(scene);
        renderer.dispose();
        renderer.domElement.remove();
      };
    })().catch((e) => say(e instanceof Error ? e.message : "3D failed to start."));
    return () => {
      disposed = true;
      cleanup();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="relative h-screen w-full overflow-hidden bg-zinc-950">
      <div
        ref={host}
        className="absolute inset-0"
        role="img"
        aria-label={`3D reconstruction of the old city block. ${message}`}
        data-testid="city-scene"
        data-ready={ready && !busy ? "true" : "false"}
        data-xr={inVr ? "presenting" : "off"}
      />
      <section
        aria-labelledby="tm-h"
        className="panel absolute top-4 left-4 w-[min(26rem,calc(100%-2rem))] backdrop-blur-md"
      >
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/"
            className="flex items-center gap-2 text-sm text-zinc-300 hover:text-amber-100"
          >
            <Logo className="h-6 w-6" /> GhostLot
          </Link>
          <p className="eyebrow">Time machine</p>
        </div>
        <h1 id="tm-h" className="font-display text-3xl leading-tight text-zinc-50">
          Walk the old city
        </h1>
        <form
          role="search"
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void go(query);
          }}
        >
          <label htmlFor="tm-q" className="sr-only">
            City or US street address
          </label>
          <input
            id="tm-q"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Columbus, or 1 S High St, Columbus, OH"
            className="min-w-0 flex-1 rounded-lg border border-zinc-600 bg-zinc-950 px-3 py-2 text-zinc-100 placeholder:text-zinc-400 focus:outline-2 focus:outline-offset-2 focus:outline-amber-300"
          />
          <button type="submit" className="btn-lamp" disabled={busy}>
            Go
          </button>
        </form>
        <div className="flex flex-wrap gap-2 text-sm">
          {picks.map((p) => (
            <button
              key={p.query}
              type="button"
              disabled={busy}
              onClick={() => {
                setQuery(p.query);
                void go(p.query);
              }}
              className="rounded-full border border-zinc-600 bg-zinc-900/70 px-3 py-1 text-zinc-100 hover:border-amber-300/70 focus:outline-2 focus:outline-amber-300 disabled:opacity-60"
            >
              {p.label}
            </button>
          ))}
        </div>
        {years.length > 1 && (
          <div role="group" aria-label="Map edition" className="flex gap-2">
            {years.map((y, i) => (
              <button
                key={y}
                type="button"
                aria-pressed={i === yearIdx}
                disabled={busy}
                onClick={() => loaded.current && void show(loaded.current, i)}
                className={i === yearIdx ? "btn-lamp py-1" : "btn-ghost"}
              >
                {y}
              </button>
            ))}
          </div>
        )}
        <p
          role="status"
          className={busy ? "text-sm text-amber-200" : "text-sm text-zinc-300"}
        >
          {message}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="btn-ghost"
            aria-pressed={street}
            onClick={() => {
              setStreet(!street);
              api.current?.view(!street);
            }}
          >
            {street ? "Bird's-eye view" : "Street level"}
          </button>
          <button
            type="button"
            className="btn-lamp"
            disabled={!vr || busy}
            onClick={() => api.current?.enterVr().catch((e) => say(e.message))}
          >
            Enter VR
          </button>
          <span className="text-xs text-zinc-400">
            {vr === null
              ? "Checking for a headset…"
              : vr
                ? "Headset ready."
                : "Open this page in the Meta Quest browser, or add ?emulate=quest3 to try Meta's emulator."}
          </span>
        </div>
        <p role="note" className="text-xs leading-relaxed text-zinc-400">
          {RECONSTRUCTION_NOTE} Drag to orbit, scroll to zoom. Maps: Library of Congress
          via OldInsuranceMaps.net.
        </p>
      </section>
    </div>
  );
}
