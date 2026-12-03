"use client";

import { useId, useState } from "react";

type Props = {
  onSubmit: (address: string) => void;
  busy: boolean;
  error: string | null;
  /** Large landing-page version with one-click example addresses. */
  hero?: boolean;
  examples?: { label: string; address: string }[];
};

export function AddressSearch({ onSubmit, busy, error, hero, examples = [] }: Props) {
  const [value, setValue] = useState("");
  const inputId = useId();
  const errorId = useId();
  return (
    <form
      role="search"
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (value.trim()) onSubmit(value);
      }}
    >
      <label
        htmlFor={inputId}
        className={hero ? "eyebrow" : "text-sm font-medium text-zinc-200"}
      >
        US street address
      </label>
      <div
        className={
          hero
            ? "flex gap-2 rounded-2xl border border-zinc-600/80 bg-zinc-950/80 p-2 shadow-[0_20px_60px_-20px_rgba(0,0,0,0.9)] backdrop-blur-md focus-within:border-amber-300/80"
            : "flex gap-2"
        }
      >
        <input
          id={inputId}
          name="address"
          type="text"
          autoComplete="street-address"
          maxLength={200}
          required
          placeholder="1 S High St, Columbus, OH"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={
            hero
              ? "min-w-0 flex-1 bg-transparent px-3 py-3 text-lg text-zinc-50 placeholder:text-zinc-400 focus:outline-none"
              : "min-w-0 flex-1 rounded-lg border border-zinc-600 bg-zinc-950 px-3 py-2 text-zinc-100 placeholder:text-zinc-400 focus:outline-2 focus:outline-offset-2 focus:outline-amber-300"
          }
        />
        <button
          type="submit"
          disabled={busy}
          className={hero ? "btn-lamp px-6 text-base" : "btn-lamp"}
        >
          {busy ? "Searching…" : "Travel back"}
        </button>
      </div>
      {examples.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-zinc-300">
          <span>Try:</span>
          {examples.map((x) => (
            <button
              key={x.address}
              type="button"
              disabled={busy}
              onClick={() => {
                setValue(x.address);
                onSubmit(x.address);
              }}
              className="rounded-full border border-zinc-600 bg-zinc-900/70 px-3 py-1 text-zinc-100 transition hover:border-amber-300/70 hover:text-amber-100 focus:outline-2 focus:outline-offset-2 focus:outline-amber-300 disabled:opacity-60"
            >
              {x.label}
            </button>
          ))}
        </div>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-sm text-rose-300">
          {error}
        </p>
      )}
    </form>
  );
}
