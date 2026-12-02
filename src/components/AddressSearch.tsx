"use client";

import { useId, useState } from "react";

type Props = {
  onSubmit: (address: string) => void;
  busy: boolean;
  error: string | null;
};

export function AddressSearch({ onSubmit, busy, error }: Props) {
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
      <label htmlFor={inputId} className="text-sm font-medium text-zinc-200">
        US street address
      </label>
      <div className="flex gap-2">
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
          className="min-w-0 flex-1 rounded border border-zinc-600 bg-zinc-900 px-3 py-2 text-zinc-100 placeholder:text-zinc-400 focus:outline-2 focus:outline-offset-2 focus:outline-emerald-300"
        />
        <button
          type="submit"
          disabled={busy}
          className="rounded bg-emerald-300 px-4 py-2 font-semibold text-zinc-950 hover:bg-emerald-200 focus:outline-2 focus:outline-offset-2 focus:outline-emerald-300 disabled:opacity-60"
        >
          {busy ? "Searching…" : "Travel back"}
        </button>
      </div>
      {error && (
        <p id={errorId} role="alert" className="text-sm text-rose-300">
          {error}
        </p>
      )}
    </form>
  );
}
