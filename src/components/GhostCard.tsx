"use client";

import { useEffect, useRef } from "react";
import { HAZARD_LABELS, isHazard } from "@/core/hazard";
import type { UseItem } from "./HistoryPanel";

/** Evidence card for a clicked ghost building (F6, F8). */
export function GhostCard({ use, onClose }: { use: UseItem; onClose: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), [use]);
  return (
    <div
      role="dialog"
      aria-labelledby="ghost-card-h"
      className="absolute bottom-10 left-3 z-10 flex w-80 max-w-[calc(100%-1.5rem)] flex-col gap-2 rounded border border-zinc-600 bg-zinc-950/95 p-3 text-sm shadow-lg"
      onKeyDown={(e) => e.key === "Escape" && onClose()}
    >
      <div className="flex items-start justify-between gap-2">
        <h2
          id="ghost-card-h"
          ref={heading}
          tabIndex={-1}
          className="font-mono text-base text-zinc-50 focus:outline-2 focus:outline-amber-300"
        >
          “{use.label}”, {use.year}
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="rounded px-2 text-zinc-200 hover:bg-zinc-800 focus:outline-2 focus:outline-amber-300"
          aria-label="Close evidence card"
        >
          ×
        </button>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={use.evidenceCropUrl}
        alt={`Map crop from the ${use.year} sheet showing "${use.label}"`}
        className="max-h-48 w-full rounded object-contain"
      />
      <p
        className={
          isHazard(use.category) && !use.uncertain ? "text-amber-200" : "text-zinc-300"
        }
      >
        {isHazard(use.category)
          ? `Historically used for: ${HAZARD_LABELS[use.category].toLowerCase()}`
          : "No listed hazard"}
        {use.uncertain && " (uncertain reading, not scored)"}
      </p>
      <p className="text-zinc-300">
        Confidence {use.confidence.toFixed(2)}
        {use.material !== "unknown" && ` · ${use.material}`}
        {use.stories !== null &&
          ` · ${use.stories} ${use.stories === 1 ? "story" : "stories"}`}
      </p>
      <a
        className="text-amber-200 underline underline-offset-2"
        href={use.evidenceCropUrl}
        target="_blank"
        rel="noreferrer"
      >
        Open the crop (Library of Congress)
      </a>
    </div>
  );
}
