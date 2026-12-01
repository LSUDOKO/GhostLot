# Kiro log

Evidence for the write-up. Only record what actually happened.

## Setup

- 2026-12-01: Foundation built in Kiro CLI. Steering (7 files), 5 hooks, 5 custom agents and workspace MCP config created. See PR #1.

## Property-test bugs caught

Format: date, feature, failing input (fast-check counterexample), cause, fix.

- 2026-12-02, F1, `nearestCovered` property. Counterexample: one sheet with `year: 1931`, point `[-66, 24]`. Cause: a bug in the test, not the code. The test returned the `expect(...)` result, and fast-check treats a returned non-`undefined` value as a property result. Fix: assert, then `return;`. The property itself was kept unchanged.

## Findings while building

- 2026-12-02, F1: the OIM catalogue API needs a key, but each public map page (`/map/<volume>`) embeds every georeferenced layer with its TileJSON, bounds and ground control points. `scripts/build-sheet-index.mjs` reads that public data. The page also embeds OIM's own API key; GhostLot does not use it.
- 2026-12-02, F1: the PR #1 plan listed Columbus editions 1887, 1901 and 1930. On OIM, 1887 and the three 1901 volumes have no georeferenced sheets, and "1930" is an FHA block map, not a Sanborn volume. Usable editions: 1891 (4 sheets), 1921 (53), 1922 (86).
- 2026-12-02, F1: key maps cover a whole volume at small scale. Counting them as coverage made almost every Columbus point look covered, so the index keeps only main-content layers.

## Hooks that fired and what they caught

None yet.

## Specs

- F1: `.kiro/specs/f01-address-search/` (EARS requirements, design with properties, tasks).

## Powers, skills, MCP servers used

None yet.

## Kiro IDE vs CLI vs Crew

Observations will go here.
