# Kiro log

Evidence for the write-up. Only record what actually happened.

## Setup

- 2026-12-01: Foundation built in Kiro CLI. Steering (7 files), 5 hooks, 5 custom agents and workspace MCP config created. See PR #1.

## Property-test bugs caught

Format: date, feature, failing input (fast-check counterexample), cause, fix.

- 2026-12-02, F1, `nearestCovered` property. Counterexample: one sheet with `year: 1931`, point `[-66, 24]`. Cause: a bug in the test, not the code. The test returned the `expect(...)` result, and fast-check treats a returned non-`undefined` value as a property result. Fix: assert, then `return;`. The property itself was kept unchanged.

- 2026-12-02, F2, tile-corner property in `tilemath`. Counterexample: `{z:21, x:0, y:1957291}`, corner off by 1.19e-6 px against a 1e-6 px tolerance. Cause: double precision after the mercator round trip at z21, not a logic error. Fix: tolerance set to 1e-4 px with the reason in the test; the property is otherwise unchanged.

- 2026-12-02, F7, `rankPlaces` stable-order property. Counterexample: two rows for `osm:node/5` that differ only in `covered`. Cause: no tie-break on coverage, and the generator allowed duplicate places that a real sweep never produces. Fix: covered places sort first on ties; the generator now gives one row per place, matching `placesIn`.

- 2026-12-02, F8, `normalizeDeg` property. Counterexample: heading `-5e-324`. Cause: `-5e-324 % 360` is a tiny negative, and adding 360 rounds to exactly 360, outside [0, 360). Fix: wrap twice and map 360 to 0.
- 2026-12-02, merge chain: CI runs properties at 500 runs and found an F3 bug that 200 local runs missed (an evidence region 40 px past the image edge when a model box lies off the image). Fixed with clamping and skipping; then a squash-merge pitfall: merging squashed `main` into the next stacked branch with `-X ours` resolved `reading.ts` to the branch's old version and silently dropped the fix from `main` (#26). Fixed by cherry-picking the fix onto every remaining branch before merging.

## Findings while building

- 2026-12-02, F1: the OIM catalogue API needs a key, but each public map page (`/map/<volume>`) embeds every georeferenced layer with its TileJSON, bounds and ground control points. `scripts/build-sheet-index.mjs` reads that public data. The page also embeds OIM's own API key; GhostLot does not use it.
- 2026-12-02, F1: the PR #1 plan listed Columbus editions 1887, 1901 and 1930. On OIM, 1887 and the three 1901 volumes have no georeferenced sheets, and "1930" is an FHA block map, not a Sanborn volume. Usable editions: 1891 (4 sheets), 1921 (53), 1922 (86).
- 2026-12-02, F1: key maps cover a whole volume at small scale. Counting them as coverage made almost every Columbus point look covered, so the index keeps only main-content layers.

- 2026-12-02, F2: an affine fit to three control points is exact, so its residual is always 0. Reporting that as "0 m alignment error" would be false precision. `rmsResidualMeters` returns null for three points and the UI says the error cannot be estimated.
- 2026-12-02, F2: Sanborn colours encode building material (pink brick, yellow frame). A strong sepia tint would hide that, so the tint is mild and can be turned off.

- 2026-12-02, F2: the e2e test for the overlay found zero OIM tile requests. Cause: Turbopack does not emit MapLibre 6's module worker, so `Worker failed to load` and no tiles of any kind loaded in the production build (the F1 basemap was blank too; F1's tests did not look at the map). Fix: `scripts/copy-maplibre-worker.mjs` (predev/prebuild) and `setWorkerUrl`.
- 2026-12-02, F2: OIM layer COGs include each sheet's paper margins, so neighbouring sheets covered each other. OIM's public map page carries a per-layer trim mask; the index now stores it and tiles are clipped to it client-side through a MapLibre custom protocol. Only 56 of 143 Columbus sheets have a mask on OIM; the others show unclipped.

- 2026-12-02, F3: the machine's AWS CLI profile holds root credentials. The Bedrock adapter passes credentials from env vars explicitly, so the SDK cannot fall back to that profile. F3 was built and tested on the unconfigured path; the live model run is blocked until an IAM user limited to `bedrock:InvokeModel` exists.
- 2026-12-02, F3: a sheet's bbox can contain the lot while its image does not (1921 p22: the lot maps to pixel y = -12). `lotCrop` returns null for those and they are skipped, instead of sending an empty crop to the model.

- 2026-12-02, F5: the first "every factor is listed" property only checked reasons it found, so it could never fail. Rewritten to require that the reasons are exactly the confident hazards within 400 m. It passed at 1000 runs.
- 2026-12-02, F5: epa.ohio.gov returned 404 to every automated request, so it could not be verified. The score card links EPA's state agency directory (HTTP 200) instead.

- 2026-12-02, F4: UST Finder places many Columbus records at one point (39.9611, -82.9988) whatever their address (4 of 8 facilities and 7 of 12 leaking-tank records near High & Broad). Pinned as-is they would put tanks on the Statehouse lawn. `flagSharedCoordinates` marks them as uncertain location; they are listed but not pinned or matched.
- 2026-12-02, F4: a leaking-tank record was named "UNKNOWN (<surname> RESIDENCE)". `redactPrivate` withholds names and addresses of private residences.

- 2026-12-02, F11: Node 22.22 does not strip TypeScript types by default, so the MCP server runs with `--experimental-strip-types`. The root `tsconfig` excluded `mcp/`, which has its own (`allowImportingTsExtensions`).
- 2026-12-02, F11: smoke run of all three MCP tools through the SDK client against a production build: real geocoding and EPA data, `haunting_score` returned `result: null` with the reason, as there is no Bedrock. The rate limit returned 429 on the 11th `history` request with `Retry-After: 6`.

- 2026-12-02, F6: the simple-polygon check first computed the shoelace area on absolute lon/lat (~-83, 40). For a one-pixel footprint the rounding error (~7e-13 deg^2) is the size of the area, so a valid ring could test as degenerate. Area is now computed relative to the first vertex.
- 2026-12-02, F6: headless Chromium (SwiftShader, 1400x850) ran the pulsing 3D view at 6.5-35.5 fps depending on parallel load. The 30 fps target is for a laptop GPU, so the test only checks the render loop is alive (> 1 fps) and logs the number. Nine parallel workers also timed out F2 and F4 tests; workers are now capped (4 local, 2 CI).

- 2026-12-02, F7: the sweep e2e test failed twice on Overpass: once with a real HTTP 502, then with timeouts. Node fetch to the public Overpass instance took 37-39 s at that time (queueing). The adapter now waits up to 60 s and retries once only on 5xx; the UI says "OpenStreetMap or EPA is busy right now".

- 2026-12-02, F10: the evidence-only property first scanned every year in a line. Real labels can contain years (the 1921 High & Broad crop reads "BR. ARCHED CEIL'GS 1895"), so years inside a narrated quoted label are treated as evidence. The first script draft also said "maps from 1930 or earlier", a year not in the evidence; reworded.

- 2026-12-02, F10 (bug from F4): axe `landmark-unique` failed with about ten copies of the "What the old maps show" panel. Cause: HistoryPanel, EpaPanel and (new) CaretakerPanel are siblings with the same `key` (the point), so React duplicated them; each copy fetched `/api/v1/history` and hit the rate limit. Fix: one key prefix per panel.

- 2026-12-02, review (semantic_reviewer standing in for `pr-reviewer`): blocker B1, a failed map reading (Bedrock or LoC outage, schema failure twice) gave `hauntingScore([])` = 0 "Calm", a false all-clear in the UI, API, MCP and sweep. Fixed with `readingOutcome` (only read/cached sheets allow a score) and its properties. Ten should-fix findings fixed in the same branch: spoofable rate-limit key, sweep cost, EPA corner gaps and truncation, incomplete redaction, Caretaker wording and false negatives, stale search race, CSV formula injection, duplicate model calls.

- 2026-12-02, F12: Kiro Crew keeps cron jobs in `~/.kiro/crew/crons.json` on the Gateway machine (introspect agent, kiro.dev/docs/crew/features/cron.md), so the repo holds the conductor instructions, worker commands, ledger and an install script. First live `epa_recheck` at High & Broad: 19 records, first snapshot written; the report marks UST Finder placeholder-coordinate records as "location uncertain".
- 2026-12-02, F12: the ledger property first used `return expect(...)`, the same test bug as F1 (fast-check reads the returned value as the property result). Fixed the test.

## Hooks that fired and what they caught

None yet.

## Specs

- F1: `.kiro/specs/f01-address-search/` (EARS requirements, design with properties, tasks).
- F2: `.kiro/specs/f02-time-slider/`.
- F3: `.kiro/specs/f03-ai-medium/`.
- F5: `.kiro/specs/f05-haunting-score/`.
- F4: `.kiro/specs/f04-epa-crosscheck/`.
- F11: `.kiro/specs/f11-mcp-api/`.
- F6: `.kiro/specs/f06-ghost-buildings/`.
- F7: `.kiro/specs/f07-area-sweep/`.
- F10: `.kiro/specs/f10-caretaker/`.
- F8, F9: `.kiro/specs/f08-ghost-lens/`, `.kiro/specs/f09-vr-walk/`.
- F12: `.kiro/specs/f12-crew-bots/`.

## Powers, skills, MCP servers used

None yet.

## Kiro IDE vs CLI vs Crew

Observations will go here.
