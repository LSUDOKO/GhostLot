"use client";

import { useEffect, useRef, useState } from "react";
import { narrationScript, type NarrationInput } from "@/core/narration";

/**
 * F10 "The Caretaker": a spoken tour built only from the evidence on screen.
 * Speech uses the browser's speechSynthesis (Amazon Polly needs AWS credentials
 * that are not configured). Captions are always shown.
 */
export function CaretakerPanel({ input }: { input: NarrationInput }) {
  const lines = narrationScript(input);
  const [current, setCurrent] = useState<number | null>(null);
  const [supported, setSupported] = useState<boolean | null>(null);
  const run = useRef(0);

  useEffect(() => {
    // Feature detection must run in the browser after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSupported(typeof window !== "undefined" && "speechSynthesis" in window);
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window)
        window.speechSynthesis.cancel();
    };
  }, []);

  const speakFrom = (i: number, id: number) => {
    if (id !== run.current) return;
    if (i >= lines.length) {
      setCurrent(null);
      return;
    }
    setCurrent(i);
    const u = new SpeechSynthesisUtterance(lines[i].text);
    u.lang = "en-US";
    u.rate = 0.92;
    u.pitch = 0.8;
    u.onend = () => speakFrom(i + 1, id);
    u.onerror = () => {
      if (id === run.current) setCurrent(null);
    };
    window.speechSynthesis.speak(u);
  };

  const play = () => {
    window.speechSynthesis.cancel();
    run.current += 1;
    speakFrom(0, run.current);
  };
  const stop = () => {
    run.current += 1;
    window.speechSynthesis.cancel();
    setCurrent(null);
  };

  return (
    <section
      aria-labelledby="caretaker-h"
      className="flex flex-col gap-3 rounded border border-zinc-700 p-4"
    >
      <h2 id="caretaker-h" className="text-lg font-semibold text-zinc-100">
        The Caretaker
      </h2>
      <p className="text-sm text-zinc-300">
        A short spoken tour, built only from the records shown here.
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={play}
          disabled={!supported}
          className="rounded border border-amber-300 px-3 py-1 text-sm text-amber-100 hover:bg-zinc-800 focus:outline-2 focus:outline-offset-2 focus:outline-amber-300 disabled:opacity-60"
        >
          {current === null ? "Play the tour" : "Restart"}
        </button>
        <button
          type="button"
          onClick={stop}
          disabled={current === null}
          className="rounded border border-zinc-500 px-3 py-1 text-sm text-zinc-100 hover:bg-zinc-800 focus:outline-2 focus:outline-offset-2 focus:outline-amber-300 disabled:opacity-60"
        >
          Stop
        </button>
      </div>
      {supported === false && (
        <p className="text-sm text-zinc-300">
          This browser cannot speak; the captions below are the full tour.
        </p>
      )}
      <ol aria-label="Captions" className="flex flex-col gap-1 text-sm">
        {lines.map((l, i) => (
          <li
            key={i}
            aria-current={current === i ? "true" : undefined}
            className={
              current === i
                ? "rounded bg-zinc-800 p-1 text-amber-100"
                : "p-1 text-zinc-200"
            }
          >
            {l.text}
          </li>
        ))}
      </ol>
      <p aria-live="polite" className="sr-only">
        {current !== null ? lines[current].text : ""}
      </p>
      <p className="text-xs text-zinc-400">Voice: your browser&apos;s built-in speech.</p>
    </section>
  );
}
