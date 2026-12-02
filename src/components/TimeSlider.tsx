"use client";

import { useId } from "react";
import { snapToEdition } from "@/core/timeline";

type Props = {
  years: number[];
  value: number;
  onChange: (year: number) => void;
};

/** Range input over edition indices: every position is an existing year. */
export function TimeSlider({ years, value, onChange }: Props) {
  const id = useId();
  const listId = useId();
  const index = Math.max(0, years.indexOf(snapToEdition(value, years)));
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-medium text-zinc-200">
        Edition year
      </label>
      <input
        id={id}
        type="range"
        min={0}
        max={Math.max(0, years.length - 1)}
        step={1}
        value={index}
        list={listId}
        disabled={years.length < 2}
        aria-valuetext={String(years[index])}
        onChange={(e) => onChange(years[Number(e.target.value)] ?? years[0])}
        className="w-full accent-amber-300 focus:outline-2 focus:outline-offset-4 focus:outline-amber-300"
      />
      <datalist id={listId}>
        {years.map((y, i) => (
          <option key={y} value={i} label={String(y)} />
        ))}
      </datalist>
      <div
        aria-hidden="true"
        className="flex justify-between font-mono text-xs text-zinc-300"
      >
        {years.map((y) => (
          <span key={y} className={y === years[index] ? "text-amber-200" : undefined}>
            {y}
          </span>
        ))}
      </div>
    </div>
  );
}
