# Deployment

GhostLot is one Next.js 16 app (`next` 16.4.6 in `package.json`) deployed on Vercel, plus an optional MCP server in `mcp/`. There is no database. Live: https://ghostlot-nu.vercel.app

## Requirements

| Tool    | Version                                                                                  |
| ------- | ---------------------------------------------------------------------------------------- |
| Node.js | `>=22` (`package.json` engines); CI uses 22; `mcp/` needs `>=22.18` (`mcp/package.json`) |
| npm     | ships with Node; lockfiles are `package-lock.json` and `mcp/package-lock.json`           |

## Environment variables

Copy `.env.example` to `.env.local` and fill in what you need. Never commit real values. Everything is optional: with no keys set, the app still shows sheets, crops and EPA records, and says that map reading is not configured.

| Name                                                                                                                | Used by                            | Default / notes                                                                                   |
| ------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------- |
| `GROQ_API_KEY`                                                                                                      | `src/lib/bedrock.ts`               | When set, Groq reads map crops (takes precedence over Bedrock)                                    |
| `GROQ_MODEL_ID`                                                                                                     | `src/lib/bedrock.ts`               | Default `qwen/qwen3.8-27b`                                                                        |
| `BEDROCK_MODEL_ID`                                                                                                  | `src/lib/bedrock.ts`               | Bedrock model or inference profile with vision; Bedrock is used only when `GROQ_API_KEY` is unset |
| `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_SESSION_TOKEN`                                     | `awsEnv()` in `src/lib/bedrock.ts` | Bedrock and Polly credentials, local use                                                          |
| `GHOSTLOT_AWS_REGION`, `GHOSTLOT_AWS_ACCESS_KEY_ID`, `GHOSTLOT_AWS_SECRET_ACCESS_KEY`, `GHOSTLOT_AWS_SESSION_TOKEN` | `awsEnv()`                         | Use these on Vercel (it reserves `AWS_*`); they win when both are set                             |
| `POLLY_DAILY_CHARS`                                                                                                 | `src/lib/polly.ts`                 | Default 100000 per UTC day per instance                                                           |
| `MODEL_DAILY_BUDGET`                                                                                                | `src/lib/bedrock.ts`               | Model calls per UTC day per instance, default 300 (applies to Groq and Bedrock)                   |
| `BLOB_STORE_ID`                                                                                                     | `src/lib/cache.ts`                 | Set by Vercel when a private Blob store is connected (OIDC, no token)                             |
| `BLOB_READ_WRITE_TOKEN`                                                                                             | `src/lib/cache.ts`                 | Blob access from local or other hosts                                                             |
| `GHOSTLOT_CACHE_DIR`                                                                                                | `src/lib/cache.ts`                 | File cache when no Blob store; default `.cache/ghostlot`                                          |
| `GHOSTLOT_CONTACT`                                                                                                  | `src/lib/http.ts`                  | Contact in the upstream User-Agent; default the GitHub repo URL                                   |
| `GHOSTLOT_TRUSTED_PROXY_HOPS`                                                                                       | `src/lib/ratelimit.ts`             | Proxies appending to `x-forwarded-for`; default 1; 0 means every request shares one bucket        |
| `OIM_API_KEY`                                                                                                       | none                               | In `.env.example` but not read by any code yet                                                    |
| `GHOSTLOT_API_URL`                                                                                                  | `mcp/src/tools.ts`, Kiro Crew      | API base for the MCP server and Night Shift; default `http://localhost:3000`                      |
| `GHOSTLOT_OFFLINE`                                                                                                  | `src/lib/epa.test.ts`              | `1` skips the live EPA test                                                                       |
| `FC_RUNS`                                                                                                           | property tests                     | fast-check runs; CI sets 500                                                                      |
| `PORT`, `E2E_BASE_URL`, `CI`                                                                                        | `playwright.config.ts`             | e2e server port (3000), or test an existing deployment                                            |

The README says secrets live in Doppler and Vercel, never in the repo. With Doppler set up, `doppler run -- npm run dev` injects them; a plain `.env.local` works the same.

## Local setup

```sh
git clone https://github.com/LSUDOKO/GhostLot.git
cd GhostLot
npm install
cp .env.example .env.local   # optional: add GROQ_API_KEY or AWS vars
npm run dev                   # http://localhost:3000
```

`predev` and `prebuild` run `scripts/copy-maplibre-worker.mjs` to copy the MapLibre worker into `public/`.

Pages: `/` (map app), `/vr` (walkable city; add `?emulate=quest3` for the Quest 3 emulator).

MCP server against your local app:

```sh
cd mcp && npm ci && GHOSTLOT_API_URL=http://localhost:3000 npm start
```

## Checks and build

| Command                | What it runs                                                          |
| ---------------------- | --------------------------------------------------------------------- |
| `npm run lint`         | `eslint .`                                                            |
| `npm run typecheck`    | `next typegen && tsc --noEmit && tsc -p scripts/night-shift`          |
| `npm run format:check` | `prettier --check .`                                                  |
| `npm test`             | `vitest run` (unit + property tests)                                  |
| `npm run test:pbt`     | property tests in `src/core` only                                     |
| `npm run e2e`          | Playwright; builds and starts the app on `PORT` unless `E2E_BASE_URL` |
| `npm run build`        | `next build`                                                          |
| `npm run ci`           | lint, typecheck, format:check, test, build                            |

## CI

`.github/workflows/ci.yml` runs on every pull request and on pushes to `main`. Permissions are read-only; a newer run on the same ref cancels the old one.

| Job              | Steps                                                                                            | Blocks merge             |
| ---------------- | ------------------------------------------------------------------------------------------------ | ------------------------ |
| `check`          | `npm ci`, lint, typecheck, format:check, `npm test` (`FC_RUNS=500`, `GHOSTLOT_OFFLINE=1`), build | yes                      |
| `e2e`            | after `check`: install Chromium, `npx playwright test`; uploads the report on failure            | yes                      |
| `mcp`            | in `mcp/`: `npm ci`, typecheck, `npm test` (handshake and tool list)                             | yes                      |
| `live-upstreams` | `npx vitest run src/lib/epa.test.ts` against the real EPA services                               | no (`continue-on-error`) |

No secrets are used in CI; tests run without model keys.

## Vercel

`vercel.json` pins functions to region `iad1`. Next.js is detected automatically; there is no custom build command.

1. Import the GitHub repo in Vercel (or `vercel link` from the repo root).
2. Set env vars for Production (and Preview if wanted): at least `GROQ_API_KEY`, or `BEDROCK_MODEL_ID` plus the `GHOSTLOT_AWS_*` names. Add `GHOSTLOT_AWS_*` too if you want Polly voice.
3. Storage: create a private Blob store and connect it to the project. Vercel sets `BLOB_STORE_ID`; `src/lib/cache.ts` then keeps model readings there across deploys.
4. Leave `GHOSTLOT_TRUSTED_PROXY_HOPS` at its default 1 for Vercel.
5. Deploy with the Git integration (pushes to the production branch) or `vercel --prod`. How the live project is wired to Git was not verified.

`/api/v1/sweep` sets `maxDuration = 300` seconds; the plan must allow 300 s functions for long sweeps. Which Vercel plan the live deployment uses was not verified.

## Verify a deployment

```sh
BASE=https://ghostlot-nu.vercel.app
curl -s "$BASE/api/v1/sheets?lat=39.962161&lon=-83.000705" | head -c 200   # editions [1891,1921]
curl -s "$BASE/api/v1/epa?lat=39.962161&lon=-83.000705" | grep -o '"sources":.*'
curl -s "$BASE/api/v1/history?lat=39.962161&lon=-83.000705" | grep -o '"aiConfigured":[a-z]*,"readBy":"[^"]*"'
curl -s "$BASE/api/v1/score?lat=39.962161&lon=-83.000705" | head -c 300
```

Results on 2026-12-05: all four returned HTTP 200 in 2.5 to 7.5 s; `editions` was `[1891, 1921]`; all five EPA sources were `ok`; `readBy` was `qwen3.8-27b on Groq`; the score was 0 (`calm`) with the note that 1 of 2 sheets could not be read.

Then open `/` and search "1 N High St, Columbus, OH", and `/vr?emulate=quest3`. A second `/history` call for the same point should show `"status":"cached"` for read sheets, which confirms the Blob cache.

To run the e2e suite against the live site instead of a local build:

```sh
E2E_BASE_URL=https://ghostlot-nu.vercel.app npx playwright test
```
