"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { LonLat } from "@/core/geo";
import { HAZARD_LABELS, isHazard } from "@/core/hazard";
import { NO_NUDGE, normalizeDeg, type Nudge } from "@/core/local";
import { GhostScene, type SceneMode } from "./GhostScene";
import type { UseItem } from "./HistoryPanel";

type Support = { ar: boolean; vr: boolean } | null;

/**
 * F8 "Ghost Lens" (phone AR) and F9 "Walk the block" (VR). Both use the same
 * scene. Without WebXR support, AR falls back to the F6 3D map view and VR to
 * an on-screen 3D preview, without errors.
 */
export function XrPanel({
  uses,
  year,
  lot,
  onFallback3d,
}: {
  /** Readings for the shown edition; null when there is no map reading. */
  uses: UseItem[] | null;
  year: number;
  lot: LonLat;
  onFallback3d: () => void;
}) {
  const [support, setSupport] = useState<Support>(null);
  const [mode, setMode] = useState<SceneMode | null>(null);
  const [origin, setOrigin] = useState<LonLat>(lot);
  const [heading, setHeading] = useState(0);
  const [nudge, setNudge] = useState<Nudge>(NO_NUDGE);
  const [message, setMessage] = useState<string | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [sound, setSound] = useState(false);
  // State, not a ref: the AR session needs the element and refs cannot be read in render.
  const [overlayEl, setOverlayEl] = useState<HTMLDivElement | null>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const xr = typeof navigator !== "undefined" ? navigator.xr : undefined;
    if (!xr) {
      // Feature detection must run in the browser after mount.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSupport({ ar: false, vr: false });
      return;
    }
    Promise.all([
      xr.isSessionSupported("immersive-ar").catch(() => false),
      xr.isSessionSupported("immersive-vr").catch(() => false),
    ]).then(([ar, vr]) => setSupport({ ar, vr }));
  }, []);

  useEffect(() => {
    if (mode) closeBtn.current?.focus();
  }, [mode]);

  const count = uses?.length ?? 0;
  const disabled = !uses || count === 0 || support === null;

  const startAr = async () => {
    setMessage(null);
    if (!support?.ar) {
      setMessage(
        "Ghost Lens needs WebXR AR (Chrome on an ARCore Android phone). Showing the 3D map view instead.",
      );
      onFallback3d();
      return;
    }
    // Place the ghosts relative to where the phone is, facing compass north.
    const pos = await new Promise<LonLat | null>((resolve) =>
      navigator.geolocation.getCurrentPosition(
        (p) => resolve([p.coords.longitude, p.coords.latitude]),
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 10_000 },
      ),
    );
    if (!pos) {
      setMessage("Location is needed to place the ghosts. Allow location and try again.");
      return;
    }
    const h = await new Promise<number | null>((resolve) => {
      const done = (v: number | null) => {
        window.removeEventListener("deviceorientationabsolute", on as EventListener);
        resolve(v);
      };
      const on = (e: DeviceOrientationEvent) =>
        done(e.alpha === null ? null : normalizeDeg(360 - e.alpha));
      window.addEventListener("deviceorientationabsolute", on as EventListener);
      setTimeout(() => done(null), 1500);
    });
    if (h === null)
      setMessage("Compass unavailable: turn the ghosts with Rotate until they line up.");
    setOrigin(pos);
    setHeading(h ?? 0);
    setNudge(NO_NUDGE);
    setMode("ar");
  };

  const startVr = () => {
    setMessage(null);
    setOrigin(lot);
    setNudge(NO_NUDGE);
    if (!support?.vr) {
      setMessage(
        "VR needs a WebXR headset browser (for example Meta Quest). Showing the 3D preview.",
      );
      setMode("preview");
      return;
    }
    setMode("vr");
  };

  const close = () => {
    setMode(null);
    setSelected(null);
  };
  const move = (de: number, dn: number, dh = 0) =>
    setNudge((n) => ({
      east: n.east + de,
      north: n.north + dn,
      headingDeg: normalizeDeg(n.headingDeg + dh),
    }));
  const use = selected !== null && uses ? uses[selected] : null;

  return (
    <section id="lens" aria-labelledby="xr-h" className="panel scroll-mt-24">
      <p className="eyebrow">Stand in the past</p>
      <h2 id="xr-h">Ghost Lens and VR</h2>
      <p className="text-sm text-zinc-300">
        {!uses
          ? "Needs the map reading, which is not available here."
          : count === 0
            ? `No labelled buildings were read on the ${year} map.`
            : `Stand on the street and see the ${year} buildings through your phone, or walk the block in a headset.`}
      </p>
      <div className="grid grid-cols-2 gap-3">
        {(
          [
            ["/art/ghost-lens.webp", "Ghost Lens (AR)", "Phone, on the street", startAr],
            [
              "/art/hero-1920-street.webp",
              `Walk the ${year} block (VR)`,
              "Headset or 3D preview",
              startVr,
            ],
          ] as const
        ).map(([src, label, sub, onClick]) => (
          <div
            key={src}
            className="group relative overflow-hidden rounded-lg border border-zinc-700 bg-zinc-950 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-amber-300"
          >
            <Image
              src={src}
              alt=""
              width={320}
              height={180}
              className="aspect-video w-full object-cover opacity-80 transition group-hover:opacity-100"
            />
            <div className="flex flex-col gap-0.5 p-2.5">
              <button
                type="button"
                onClick={onClick}
                disabled={disabled}
                className="text-left text-sm font-semibold text-amber-100 after:absolute after:inset-0 focus:outline-none disabled:opacity-60"
              >
                {label}
              </button>
              <span className="text-xs text-zinc-400">{sub}</span>
            </div>
          </div>
        ))}
      </div>
      <a
        className="btn-ghost self-start text-sm"
        href={`/vr?q=${encodeURIComponent(`${lot[1].toFixed(6)}, ${lot[0].toFixed(6)}`)}`}
      >
        Walk the whole neighbourhood in VR, rebuilt from the map colours
      </a>
      {support && !disabled && (
        <p className="text-xs text-zinc-400">
          This browser: AR {support.ar ? "supported" : "not supported"}, VR{" "}
          {support.vr ? "supported" : "not supported"}.
        </p>
      )}
      {message && (
        <p role="status" className="text-sm text-amber-200">
          {message}
        </p>
      )}

      {mode && uses && (
        <div
          ref={setOverlayEl}
          role="dialog"
          aria-modal="true"
          aria-label={mode === "ar" ? "Ghost Lens" : `The ${year} block in 3D`}
          className="fixed inset-0 z-[70] flex flex-col bg-zinc-950"
          onKeyDown={(e) => e.key === "Escape" && close()}
        >
          <div className="relative min-h-0 flex-1">
            <GhostScene
              mode={mode}
              uses={uses}
              origin={origin}
              nudge={nudge}
              deviceHeadingDeg={heading}
              overlay={overlayEl}
              ambientSound={sound}
              onSelect={setSelected}
              onEnd={close}
              onError={(m) => {
                setMessage(m);
                setMode(mode === "vr" ? "preview" : null);
              }}
            />
            {use && (
              <div className="absolute bottom-3 left-3 flex w-72 flex-col gap-1 rounded-xl border border-amber-300/30 bg-zinc-950/95 p-3 text-sm shadow-[0_0_40px_-12px_rgba(232,198,106,0.5)] backdrop-blur">
                <p className="font-mono text-zinc-50">
                  “{use.label}”, {use.year}
                </p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={use.evidenceCropUrl}
                  alt={`Map crop from the ${use.year} sheet showing "${use.label}"`}
                  className="max-h-40 w-full rounded object-contain"
                />
                <p
                  className={isHazard(use.category) ? "text-amber-200" : "text-zinc-300"}
                >
                  {isHazard(use.category)
                    ? `Historically used for: ${HAZARD_LABELS[use.category].toLowerCase()}`
                    : "No listed hazard"}
                </p>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="self-start text-amber-200 underline focus:outline-2 focus:outline-amber-300"
                >
                  Close card
                </button>
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-zinc-700 p-3 text-sm text-zinc-100">
            <span className="font-medium">Align:</span>
            {(
              [
                ["Rotate left 5°", 0, 0, -5],
                ["Rotate right 5°", 0, 0, 5],
                ["Move north 1 m", 0, 1, 0],
                ["Move south 1 m", 0, -1, 0],
                ["Move west 1 m", -1, 0, 0],
                ["Move east 1 m", 1, 0, 0],
              ] as const
            ).map(([label, de, dn, dh]) => (
              <button
                key={label}
                type="button"
                onClick={() => move(de, dn, dh)}
                className="rounded-lg border border-zinc-600 px-2.5 py-1 hover:border-amber-300/70 hover:bg-zinc-800 focus:outline-2 focus:outline-amber-300"
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setNudge(NO_NUDGE)}
              className="rounded-lg border border-zinc-600 px-2.5 py-1 hover:border-amber-300/70 hover:bg-zinc-800 focus:outline-2 focus:outline-amber-300"
            >
              Reset
            </button>
            <span role="status" className="font-mono text-zinc-300">
              Rotation {Math.round(nudge.headingDeg)}°, offset {nudge.east} m east,{" "}
              {nudge.north} m north
            </span>
            <label className="ml-auto flex items-center gap-2">
              <input
                type="checkbox"
                checked={sound}
                onChange={(e) => setSound(e.target.checked)}
                className="accent-amber-300 focus:outline-2 focus:outline-amber-300"
              />
              Ambient sound
            </label>
            <button
              ref={closeBtn}
              type="button"
              onClick={close}
              className="btn-lamp py-1"
            >
              Close (Esc)
            </button>
          </div>
          {sound && (
            <p className="px-3 pb-2 text-xs text-zinc-300" aria-live="polite">
              Caption: ambient sound, soft wind (no speech).
            </p>
          )}
          <p className="px-3 pb-3 text-xs text-zinc-400">
            Positions come from old maps and phone GPS and may be off by several metres.
            Tap or select a ghost for its evidence. Old maps show past use, not proof of
            contamination.
          </p>
        </div>
      )}
    </section>
  );
}
