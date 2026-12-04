"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { narrationScript, type NarrationInput } from "@/core/narration";

/**
 * F10 "The Caretaker": a spoken tour built only from the evidence on screen.
 * Voice: Amazon Polly via /api/v1/voice; if the server has no Polly (503) or a
 * line fails, the browser's speechSynthesis reads the rest. Captions are always shown.
 */
export function CaretakerPanel({ input }: { input: NarrationInput }) {
  const lines = narrationScript(input);
  const [current, setCurrent] = useState<number | null>(null);
  const [supported, setSupported] = useState<boolean | null>(null);
  const run = useRef(0);
  const audio = useRef<HTMLAudioElement | null>(null);
  const [voice, setVoice] = useState<"polly" | "browser">("polly");
  const usePolly = useRef(true);

  useEffect(() => {
    // Feature detection must run in the browser after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSupported(typeof window !== "undefined" && "speechSynthesis" in window);
    return () => {
      run.current += 1;
      audio.current?.pause();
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
    if (usePolly.current) {
      void speakPolly(i, id);
      return;
    }
    if (!("speechSynthesis" in window)) {
      setCurrent(null);
      return;
    }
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

  const speakPolly = async (i: number, id: number) => {
    try {
      const res = await fetch("/api/v1/voice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: lines[i].text }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const url = URL.createObjectURL(await res.blob());
      if (id !== run.current) return URL.revokeObjectURL(url);
      const a = new Audio(url);
      audio.current = a;
      a.onended = () => {
        URL.revokeObjectURL(url);
        speakFrom(i + 1, id);
      };
      a.onerror = () => {
        URL.revokeObjectURL(url);
        if (id === run.current) setCurrent(null);
      };
      await a.play();
    } catch {
      // No Polly on this server (or it failed): the browser voice reads from here on.
      usePolly.current = false;
      setVoice("browser");
      speakFrom(i, id);
    }
  };

  const play = () => {
    audio.current?.pause();
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    run.current += 1;
    speakFrom(0, run.current);
  };
  const stop = () => {
    run.current += 1;
    audio.current?.pause();
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    setCurrent(null);
  };

  return (
    <section id="tour" aria-labelledby="caretaker-h" className="panel scroll-mt-24">
      <div className="relative -mx-5 -mt-5 mb-1 aspect-[16/8] overflow-hidden rounded-t-xl">
        {/* AI-painted narrator (fictional), not a real person. */}
        <Image
          src="/art/caretaker.webp"
          alt=""
          fill
          sizes="26rem"
          className="object-cover object-[60%_30%]"
        />
        <span
          aria-hidden="true"
          data-speaking={current !== null}
          className="lantern-glow pointer-events-none absolute top-[46%] left-[25%] h-40 w-40 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(255,196,92,0.55),transparent_65%)] mix-blend-screen"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-zinc-900 via-transparent to-transparent" />
      </div>
      <p className="eyebrow">The tour</p>
      <h2 id="caretaker-h">The Caretaker</h2>
      <p className="text-sm text-zinc-300">
        A short spoken tour, built only from the records shown here.
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={play}
          disabled={supported === null}
          className="btn-lamp text-sm"
        >
          {current === null ? "Play the tour" : "Restart"}
        </button>
        <button
          type="button"
          onClick={stop}
          disabled={current === null}
          className="rounded-lg border border-zinc-500 px-3 py-1.5 text-sm text-zinc-100 hover:bg-zinc-800 focus:outline-2 focus:outline-offset-2 focus:outline-amber-300 disabled:opacity-60"
        >
          Stop
        </button>
      </div>
      {supported === false && voice === "browser" && (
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
                ? "rounded-md border-l-2 border-amber-300 bg-amber-300/10 px-2 py-1 font-display text-base text-amber-100"
                : "px-2 py-1 text-zinc-200"
            }
          >
            {l.text}
          </li>
        ))}
      </ol>
      <p aria-live="polite" className="sr-only">
        {current !== null ? lines[current].text : ""}
      </p>
      <p className="text-xs text-zinc-400">
        Voice:{" "}
        {voice === "polly" ? "Amazon Polly (Matthew)" : "your browser's built-in speech"}.
      </p>
    </section>
  );
}
