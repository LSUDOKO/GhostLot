"use client";

import { useEffect, useRef, useState } from "react";
import type * as THREE_NS from "three";
import { ghostBuildings, type GhostInput } from "@/core/extrude";
import type { LonLat } from "@/core/geo";
import { applyNudge, toLocal, type Nudge } from "@/core/local";

export type SceneMode = "preview" | "ar" | "vr";

type Props = {
  mode: SceneMode;
  uses: GhostInput[];
  /** Local origin: the lot (preview, VR) or the phone's GPS position (AR). */
  origin: LonLat;
  nudge: Nudge;
  /** Compass heading of the device when the AR session started (degrees, clockwise from north). */
  deviceHeadingDeg?: number;
  /** DOM overlay root for AR (nudge controls, evidence card). */
  overlay?: HTMLElement | null;
  onSelect: (index: number) => void;
  onEnd: () => void;
  onError: (message: string) => void;
  ambientSound: boolean;
};

/**
 * One scene graph for F8 (AR), F9 (VR) and the desktop preview, built with
 * three.js and the WebXR Device API. Buildings come from F3 footprints via
 * `ghostBuildings` (F6), placed in local east/north metres (north = -Z).
 */
export function GhostScene(p: Props) {
  const host = useRef<HTMLDivElement>(null);
  const latest = useRef(p);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    latest.current = p;
  });

  useEffect(() => {
    let disposed = false;
    let cleanup = () => {};
    (async () => {
      const THREE = await import("three");
      const { OrbitControls } =
        await import("three/examples/jsm/controls/OrbitControls.js");
      if (disposed || !host.current) return;
      const el = host.current;
      const { mode } = latest.current;

      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: mode === "ar" });
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
      renderer.setSize(el.clientWidth, el.clientHeight);
      renderer.xr.enabled = mode !== "preview";
      el.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      if (mode !== "ar") {
        scene.background = new THREE.Color("#0d0b0a");
        scene.fog = new THREE.FogExp2("#1a1512", mode === "vr" ? 0.035 : 0.005);
      }
      const camera = new THREE.PerspectiveCamera(
        60,
        el.clientWidth / el.clientHeight,
        0.05,
        600,
      );
      camera.position.set(0, mode === "preview" ? 45 : 1.6, mode === "preview" ? 70 : 6);
      scene.add(camera);
      scene.add(
        new THREE.HemisphereLight("#efe6d2", "#1d1916", mode === "ar" ? 1.2 : 0.9),
      );
      // Cold moonlight from the north-west so walls read in the preview and VR.
      const moon = new THREE.DirectionalLight("#bcd0e6", mode === "ar" ? 0 : 1.1);
      moon.position.set(-40, 80, -30);
      scene.add(moon);
      // The lantern follows the viewer (VR and preview).
      const lantern = new THREE.PointLight("#fde68a", mode === "ar" ? 0 : 40, 40, 1.6);
      camera.add(lantern);

      const ground = new THREE.Mesh(
        new THREE.CircleGeometry(220, 48),
        new THREE.MeshStandardMaterial({
          color: "#221d19",
          transparent: true,
          opacity: mode === "ar" ? 0 : 1,
        }),
      );
      ground.rotation.x = -Math.PI / 2;
      ground.name = "ground";
      scene.add(ground);
      // Faint 10 m survey grid, like the plate lines on a Sanborn sheet.
      if (mode !== "ar") {
        const grid = new THREE.GridHelper(200, 20, "#5a5144", "#3b342c");
        grid.position.y = 0.02;
        scene.add(grid);
      }

      const group = new THREE.Group();
      scene.add(group);
      const meshes: THREE_NS.Mesh[] = [];
      const build = () => {
        for (const m of meshes) {
          group.remove(m);
          m.geometry.dispose();
          (m.material as THREE_NS.Material).dispose();
        }
        meshes.length = 0;
        const { uses, origin, nudge } = latest.current;
        for (const f of ghostBuildings(uses).features) {
          const ring = f.geometry.coordinates[0].map((c) =>
            applyNudge(toLocal(origin, c), nudge),
          );
          const shape = new THREE.Shape(ring.map(([e, n]) => new THREE.Vector2(e, n)));
          const geom = new THREE.ExtrudeGeometry(shape, {
            depth: f.properties.height,
            bevelEnabled: false,
          });
          geom.rotateX(-Math.PI / 2); // shape y (north) -> -Z, extrusion -> +Y
          const mat = new THREE.MeshStandardMaterial({
            color: f.properties.color,
            emissive: f.properties.hazard ? "#be123c" : "#e8c66a",
            emissiveIntensity: f.properties.hazard ? 0.6 : 0.15,
            transparent: true,
            opacity: 0.75,
            depthWrite: false,
          });
          const mesh = new THREE.Mesh(geom, mat);
          mesh.userData.index = f.properties.index;
          mesh.userData.hazard = f.properties.hazard;
          meshes.push(mesh);
          group.add(mesh);
        }
      };
      build();
      // AR: rotate so that scene north matches compass north; the phone is ~1.5 m above ground.
      const placeGroup = () => {
        const h = latest.current.deviceHeadingDeg ?? 0;
        group.rotation.y = mode === "ar" ? (h * Math.PI) / 180 : 0;
        group.position.y = mode === "ar" ? -1.5 : 0;
      };
      placeGroup();

      const ray = new THREE.Raycaster();
      const pick = (origin: THREE_NS.Vector3, dir: THREE_NS.Vector3) => {
        ray.set(origin, dir);
        const hit = ray.intersectObjects([...meshes, ground], false)[0];
        return hit;
      };

      let controls: { update: () => void; dispose: () => void } | null = null;
      const onClick = (ev: MouseEvent) => {
        const r = renderer.domElement.getBoundingClientRect();
        const v = new THREE.Vector2(
          ((ev.clientX - r.left) / r.width) * 2 - 1,
          -((ev.clientY - r.top) / r.height) * 2 + 1,
        );
        ray.setFromCamera(v, camera);
        const hit = ray.intersectObjects(meshes, false)[0];
        if (hit) latest.current.onSelect(hit.object.userData.index);
      };
      if (mode === "preview") {
        const oc = new OrbitControls(camera, renderer.domElement);
        oc.target.set(0, 0, 0);
        oc.maxPolarAngle = Math.PI / 2.1;
        controls = oc;
        renderer.domElement.addEventListener("click", onClick);
      }

      // Ambient sound: soft procedural wind (no recording, no copyright). Captioned in the UI.
      let audio: AudioContext | null = null;
      const startSound = () => {
        if (!latest.current.ambientSound || audio) return;
        audio = new AudioContext();
        const len = audio.sampleRate * 2;
        const buf = audio.createBuffer(1, len, audio.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        const src = audio.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const filter = audio.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 380;
        const gain = audio.createGain();
        gain.gain.value = 0.05;
        src.connect(filter).connect(gain).connect(audio.destination);
        src.start();
      };

      let session: XRSession | null = null;
      if (mode !== "preview") {
        const xr = navigator.xr;
        if (!xr) {
          latest.current.onError("WebXR is not available in this browser.");
          return;
        }
        try {
          session =
            mode === "ar"
              ? await xr.requestSession("immersive-ar", {
                  requiredFeatures: ["local"],
                  optionalFeatures: ["dom-overlay"],
                  ...(latest.current.overlay
                    ? { domOverlay: { root: latest.current.overlay } }
                    : {}),
                })
              : await xr.requestSession("immersive-vr", {
                  optionalFeatures: ["local-floor"],
                });
        } catch (e) {
          latest.current.onError(
            e instanceof Error ? e.message : "Could not start the XR session.",
          );
          return;
        }
        if (disposed) {
          session.end();
          return;
        }
        renderer.xr.setReferenceSpaceType(mode === "ar" ? "local" : "local-floor");
        await renderer.xr.setSession(session);
        session.addEventListener("end", () => latest.current.onEnd());
        startSound();
        // Select (tap in AR, trigger in VR): open a ghost's card, or teleport in VR.
        const controller = renderer.xr.getController(0);
        scene.add(controller);
        controller.addEventListener("select", () => {
          const o = new THREE.Vector3().setFromMatrixPosition(controller.matrixWorld);
          const d = new THREE.Vector3(0, 0, -1).applyQuaternion(
            new THREE.Quaternion().setFromRotationMatrix(controller.matrixWorld),
          );
          const hit = pick(o, d);
          if (!hit) return;
          if (hit.object.name === "ground" && mode === "vr") {
            const base = renderer.xr.getReferenceSpace();
            if (base)
              renderer.xr.setReferenceSpace(
                base.getOffsetReferenceSpace(
                  new XRRigidTransform({ x: -hit.point.x, y: 0, z: -hit.point.z }),
                ),
              );
          } else if (typeof hit.object.userData.index === "number") {
            latest.current.onSelect(hit.object.userData.index);
          }
        });
      } else {
        renderer.domElement.addEventListener("pointerdown", startSound, { once: true });
      }

      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const t0 = performance.now();
      let lastNudge = JSON.stringify(latest.current.nudge);
      renderer.setAnimationLoop((t) => {
        const n = JSON.stringify(latest.current.nudge);
        if (n !== lastNudge) {
          lastNudge = n;
          build();
          placeGroup();
        }
        if (!reduce)
          for (const m of meshes)
            if (m.userData.hazard)
              (m.material as THREE_NS.MeshStandardMaterial).emissiveIntensity =
                0.45 + 0.3 * Math.sin(((t - t0) / 1600) * Math.PI);
        controls?.update();
        renderer.render(scene, camera);
      });
      const onResize = () => {
        if (renderer.xr.isPresenting) return;
        camera.aspect = el.clientWidth / el.clientHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(el.clientWidth, el.clientHeight);
      };
      window.addEventListener("resize", onResize);
      setReady(true);

      cleanup = () => {
        window.removeEventListener("resize", onResize);
        renderer.domElement.removeEventListener("click", onClick);
        renderer.setAnimationLoop(null);
        session?.end().catch(() => {});
        controls?.dispose();
        audio?.close().catch(() => {});
        for (const m of meshes) {
          m.geometry.dispose();
          (m.material as THREE_NS.Material).dispose();
        }
        renderer.dispose();
        renderer.domElement.remove();
      };
    })().catch((e) =>
      latest.current.onError(e instanceof Error ? e.message : "3D scene failed."),
    );
    return () => {
      disposed = true;
      cleanup();
    };
  }, []);

  return (
    <div
      ref={host}
      className="h-full w-full"
      role="img"
      aria-label={`3D ghost buildings around the lot${ready ? "" : " (loading)"}. Use the list in the sidebar for the same information.`}
      data-testid="ghost-scene"
    />
  );
}
