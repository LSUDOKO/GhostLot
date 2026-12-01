import { DISCLAIMER } from "@/core/disclaimer";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center gap-6 px-6 py-16">
      <h1 className="text-4xl font-semibold tracking-tight">GhostLot</h1>
      <p className="text-xl text-zinc-300">What lies beneath your address.</p>
      <p className="text-zinc-400">
        GhostLot reads Library of Congress Sanborn fire-insurance maps (published 1930 or
        earlier) to show what stood on a lot a century ago, then cross-checks EPA records.
        The address search is under construction and will ship with feature F1.
      </p>
      <p role="note" className="rounded border border-zinc-700 p-3 text-sm text-zinc-400">
        {DISCLAIMER}
      </p>
    </main>
  );
}
