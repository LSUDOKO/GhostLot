#!/usr/bin/env -S node --experimental-strip-types --no-warnings
// F12 Night Shift worker commands. The Kiro Crew conductor (crew/night-shift/conductor.md)
// calls these; each run takes one ledger item, does it, validates it, and records the result.
//
//   node --experimental-strip-types scripts/night-shift/run.ts status
//   node --experimental-strip-types scripts/night-shift/run.ts enqueue <kind> <target>
//   node --experimental-strip-types scripts/night-shift/run.ts run <kind>
//
// Needs a running GhostLot API for read_sheets and epa_recheck (GHOSTLOT_API_URL).
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import path from "node:path";
import {
  nextItem,
  transition,
  type Ledger,
  type LedgerItem,
  type LedgerKind,
} from "../../src/core/ledger.ts";

const ROOT = path.resolve(import.meta.dirname, "../..");
const LEDGER = path.join(ROOT, "crew/ledger.json");
const STATE = path.join(ROOT, "crew/state");
const REPORTS = path.join(ROOT, "crew/reports");
const API = (process.env.GHOSTLOT_API_URL ?? "http://localhost:3000").replace(/\/$/, "");
const UA = "GhostLot-NightShift/0.1.0 (+https://github.com/LSUDOKO/GhostLot)";
const KINDS: LedgerKind[] = ["city_index", "read_sheets", "epa_recheck"];

const now = () => new Date().toISOString();
const load = async (): Promise<Ledger> => JSON.parse(await readFile(LEDGER, "utf8"));
const save = (l: Ledger) => writeFile(LEDGER, JSON.stringify(l, null, 2) + "\n");

async function api(p: string): Promise<unknown> {
  const res = await fetch(`${API}${p}`, {
    headers: { "User-Agent": UA, Accept: "application/json" },
    signal: AbortSignal.timeout(300_000),
  });
  if (!res.ok) throw new Error(`${p}: HTTP ${res.status}`);
  return res.json();
}

const latLon = (target: string) => {
  const [lat, lon] = target.split(",").map(Number);
  if (!Number.isFinite(lat) || !Number.isFinite(lon))
    throw new Error(`target must be "lat,lon": ${target}`);
  return { lat, lon };
};

/** Each worker returns a note for the ledger or throws (the item is marked failed). */
const WORKERS: Record<LedgerKind, (item: LedgerItem) => Promise<string>> = {
  // Reader: rebuild a city's sheet index from OIM public pages. Target "locale:vol1,vol2".
  city_index: async (item) => {
    const [locale, vols] = item.target.split(":");
    const volumes = (vols ?? "").split(",").filter(Boolean);
    if (!locale || volumes.length === 0)
      throw new Error('target must be "locale:volume,volume"');
    const r = spawnSync(
      process.execPath,
      ["scripts/build-sheet-index.mjs", locale, ...volumes],
      {
        cwd: ROOT,
        encoding: "utf8",
      },
    );
    if (r.status !== 0)
      throw new Error(`build-sheet-index failed: ${r.stderr.trim().split("\n").at(-1)}`);
    // Validator: the index must parse and hold only public-domain editions.
    const index = JSON.parse(
      await readFile(path.join(ROOT, `src/lib/data/${locale}.sheets.json`), "utf8"),
    );
    const late = index.sheets.filter((s: { year: number }) => s.year > 1930);
    if (late.length) throw new Error(`validator: ${late.length} sheets after 1930`);
    return `${index.sheets.length} sheets indexed`;
  },
  // Reader + validator: read every covering sheet at a lot (needs Bedrock on the API).
  read_sheets: async (item) => {
    const { lat, lon } = latLon(item.target);
    const h = (await api(`/api/v1/history?lat=${lat}&lon=${lon}`)) as {
      aiConfigured: boolean;
      sheets: { status: string }[];
      uses: unknown[];
    };
    if (!h.aiConfigured) throw new Error("Bedrock is not configured on the API");
    const bad = h.sheets.filter((s) => s.status !== "read" && s.status !== "cached");
    if (bad.length)
      throw new Error(`validator: ${bad.length} of ${h.sheets.length} sheets not read`);
    return `${h.sheets.length} sheets read, ${h.uses.length} uses`;
  },
  // EPA matcher: compare today's EPA records at a lot with the last snapshot; report changes.
  epa_recheck: async (item) => {
    const { lat, lon } = latLon(item.target);
    const e = (await api(`/api/v1/epa?lat=${lat}&lon=${lon}&radius=250`)) as {
      records: {
        id: string;
        program: string;
        name: string;
        status: string;
        distanceMeters: number;
        url: string;
        locationApproximate: boolean;
      }[];
      sources: { program: string; status: string }[];
    };
    const down = e.sources.filter((s) => s.status !== "ok");
    if (down.length === e.sources.length) throw new Error("all EPA sources unavailable");
    const file = path.join(STATE, `epa-${item.target.replace(/[^0-9.,-]/g, "")}.json`);
    const before: string[] = await readFile(file, "utf8")
      .then(JSON.parse)
      .catch(() => []);
    const ids = e.records.map((r) => r.id);
    const added = e.records.filter((r) => !before.includes(r.id));
    const gone = before.filter((id) => !ids.includes(id));
    await mkdir(STATE, { recursive: true });
    await writeFile(file, JSON.stringify(ids.sort(), null, 2) + "\n");
    await mkdir(REPORTS, { recursive: true });
    const day = now().slice(0, 10);
    const lines = [
      `## EPA recheck ${day}: ${item.target}`,
      "",
      before.length === 0
        ? "First snapshot."
        : `${added.length} new, ${gone.length} no longer listed.`,
      ...added.map(
        (r) =>
          `- New: ${r.name} (${r.program}, ${r.status}, ${r.locationApproximate ? "location uncertain: EPA placeholder point" : `${Math.round(r.distanceMeters)} m`}) ${r.url}`,
      ),
      ...gone.map((id) => `- No longer listed: ${id}`),
      down.length
        ? `\nUnavailable or partial: ${down.map((s) => s.program).join(", ")}.`
        : "",
      "\nEPA UST Finder data is a 2018-2021 snapshot. A record is not proof of contamination.",
      "",
    ];
    await writeFile(path.join(REPORTS, `epa-${day}.md`), lines.join("\n"), { flag: "a" });
    return `${e.records.length} records, ${added.length} new, ${gone.length} gone`;
  },
};

async function main() {
  const [cmd, a, b] = process.argv.slice(2);
  if (cmd === "status") {
    const l = await load();
    for (const k of KINDS) {
      const items = l.items.filter((i) => i.kind === k);
      const by = (s: string) => items.filter((i) => i.status === s).length;
      console.log(
        `${k}: ${by("queued")} queued, ${by("running")} running, ${by("done")} done, ${by("failed")} failed`,
      );
    }
    return;
  }
  if (cmd === "enqueue") {
    if (!KINDS.includes(a as LedgerKind) || !b)
      throw new Error("usage: enqueue <kind> <target>");
    const l = await load();
    const id = `${a}-${Date.now().toString(36)}`;
    l.items.push({
      id,
      kind: a as LedgerKind,
      target: b,
      status: "queued",
      attempts: 0,
      createdAt: now(),
      updatedAt: now(),
      note: "",
    });
    await save(l);
    console.log(`queued ${id}`);
    return;
  }
  if (cmd === "enqueue-watchlist") {
    // Weekly: one epa_recheck item per watched lot (crew/watchlist.json).
    const watch: { id: string; lat: number; lon: number }[] = JSON.parse(
      await readFile(path.join(ROOT, "crew/watchlist.json"), "utf8"),
    ).lots;
    const l = await load();
    const day = now().slice(0, 10);
    for (const w of watch) {
      const id = `epa_recheck-${w.id}-${day}`;
      if (l.items.some((i) => i.id === id)) continue;
      l.items.push({
        id,
        kind: "epa_recheck",
        target: `${w.lat},${w.lon}`,
        status: "queued",
        attempts: 0,
        createdAt: now(),
        updatedAt: now(),
        note: "",
      });
    }
    await save(l);
    console.log(`watch list queued for ${day}`);
    return;
  }
  if (cmd === "run") {
    if (!KINDS.includes(a as LedgerKind))
      throw new Error(`usage: run <${KINDS.join("|")}>`);
    let l = await load();
    const item = nextItem(l, a as LedgerKind);
    if (!item) return console.log(`nothing to do for ${a}`);
    l = transition(l, item.id, "running", now());
    await save(l);
    try {
      const note = await WORKERS[item.kind](item);
      l = transition(l, item.id, "done", now(), note);
      console.log(`done ${item.id}: ${note}`);
    } catch (e) {
      const note = e instanceof Error ? e.message : String(e);
      l = transition(l, item.id, "failed", now(), note);
      console.log(`failed ${item.id}: ${note}`);
      process.exitCode = 1;
    }
    await save(l);
    return;
  }
  throw new Error("usage: status | enqueue <kind> <target> | run <kind>");
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(2);
});
