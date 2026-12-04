# Testing

GhostLot's rule: pure logic lives in `src/core/` and is property-tested; I/O lives in `src/lib/` and is tested with
examples; the UI is tested end to end in a real browser. Results below were run on 2026-12-05 on branch
`docs/kiro-specs-detail`.

## Layers

| Layer                | Tool                                                                | Where                        | What it covers                                                                                                            |
| -------------------- | ------------------------------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Unit and property    | [Vitest](https://vitest.dev) + [fast-check](https://fast-check.dev) | `src/**/*.test.{ts,tsx}`     | Scoring, hazard classification, geo maths, redaction, rate-limit buckets, schema parsing, reconstruction from map colours |
| Live upstream        | Vitest                                                              | `src/lib/epa.test.ts`        | Real EPA services; skipped when `GHOSTLOT_OFFLINE=1`                                                                      |
| Golden model samples | Vitest                                                              | `src/extract/golden.test.ts` | Two Columbus sample crops (1891, 1921) against live Bedrock; skipped unless Bedrock credentials are set                   |
| End to end           | [Playwright](https://playwright.dev) (Chromium) + axe               | `e2e/*.spec.ts`              | Real pages on a production build, accessibility, WebXR in Meta's Quest 3 emulator                                         |
| MCP server           | `node --test`                                                       | `mcp/src/*.test.ts`          | MCP handshake and tool list                                                                                               |

## Property-based tests

Correctness properties are written in each feature's Kiro spec (`.kiro/specs/*/design.md`) and become `fc.property`
calls. Count, from `grep -ro "fc\.property(" src | wc -l`:

- **73 `fc.property` calls in 22 files** (20 in `src/core/`, plus `src/extract/schema.test.ts` and
  `src/lib/jpeg.test.ts`).
- Each property runs 200 cases by default (`src/test/setup.ts`); CI raises it to 500 with `FC_RUNS=500`.
- Bugs the properties found are logged with their counterexamples in `docs/KIRO_LOG.md`.

## Results

```text
$ npx vitest run            # 2026-12-05
 Test Files  28 passed | 1 skipped (29)
      Tests  185 passed | 2 skipped (187)

$ npm run test:pbt          # 2026-12-05 (src/core, src/extract, src/lib/jpeg)
 Test Files  23 passed | 1 skipped (24)
      Tests  168 passed | 2 skipped (170)
```

The 2 skipped tests are the golden samples (no Bedrock credentials locally). In one of five local full runs on
2026-12-05, one test failed and passed on rerun; the failing test was not captured. The live EPA test is the likely
candidate, which is why CI runs it in a separate job that cannot block a merge.

`npm run test:pbt` was broken before 2026-12-05 (it named a vitest project that does not exist); it now runs the
property-tested folders directly.

## End-to-end specs

16 tests in 10 files. Run with `npm run e2e` (builds and starts the app) or against a deployment with
`E2E_BASE_URL=https://... npx playwright test`.

| Spec                     | Tests | Covers                                                                                                                                                    |
| ------------------------ | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `smoke.spec.ts`          | 2     | Home page renders with the disclaimer; no axe accessibility violations                                                                                    |
| `address-search.spec.ts` | 2     | F1 address search and sheet coverage                                                                                                                      |
| `time-slider.spec.ts`    | 1     | F2 old-map overlay, edition slider, swipe compare                                                                                                         |
| `history.spec.ts`        | 1     | F3 without a model: real map crops shown, no claims                                                                                                       |
| `epa.spec.ts`            | 2     | F4 EPA source links; EPA down is labelled unavailable (mocked)                                                                                            |
| `ghosts.spec.ts`         | 1     | F6 3D ghost buildings and evidence card (history API mocked)                                                                                              |
| `sweep.spec.ts`          | 1     | F7 area sweep and CSV export                                                                                                                              |
| `xr.spec.ts`             | 1     | F8/F9 AR and VR fall back without errors (history API mocked with a test reading)                                                                         |
| `caretaker.spec.ts`      | 1     | F10 spoken guide with captions                                                                                                                            |
| `time-machine.spec.ts`   | 4     | `/vr` rebuilds 1921 Columbus; unmapped places; **enters immersive VR in the Quest 3 emulator** (IWER, `?emulate=quest3`); no far-away block for Anchorage |

The e2e suite was not run for this document (it builds the app and takes minutes). It runs in CI.

## Continuous integration

`.github/workflows/ci.yml`, on every pull request and on pushes to `main`:

| Job              | Steps                                                                                                                          | Blocks merge             |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------ |
| `check`          | `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm test` (`FC_RUNS=500`, `GHOSTLOT_OFFLINE=1`), `npm run build` | Yes                      |
| `e2e`            | After `check`: `npx playwright install --with-deps chromium`, `npx playwright test`; uploads the report on failure             | Yes                      |
| `mcp`            | `npm ci`, typecheck and `npm test` in `mcp/`                                                                                   | Yes                      |
| `live-upstreams` | `npx vitest run src/lib/epa.test.ts` against the real EPA                                                                      | No (`continue-on-error`) |

## Gaps

- No real-device AR (ARCore phone) or VR (headset) run; only the emulator and desktop fallbacks.
- The production Groq model has not been scored against a golden set of hand-labelled crops (F3 task 7); the two golden
  samples above are the start of that set.
- No load test of the rate limits.
