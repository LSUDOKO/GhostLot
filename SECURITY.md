# Security

GhostLot is a hackathon project (Kiroween 2026). **It has not had a third-party security audit.** This page describes
how it is built to fail safely, what was checked by the team, and what is still open. Every claim below points at the
code that does it.

## Reporting a vulnerability

Use GitHub's private vulnerability reporting (Security tab, "Report a vulnerability"). Do not open a public issue.
Expect a first reply within 7 days.

## Architecture in one paragraph

A Next.js 16 app on Vercel. The browser calls six read-mostly API routes under `src/app/api/v1/`. Those routes call
public upstreams (US Census Geocoder, Library of Congress IIIF tiles, EPA, OpenStreetMap Overpass), a vision model
(Groq, else Amazon Bedrock) and Amazon Polly. Model readings are cached in a private Vercel Blob store (or a local file
cache). There are no user accounts, no database of users and no cookies set by the app. A separate MCP server
(`mcp/`) is a thin client of the same public API.

## Protected assets

| Asset                                                                        | Where it lives                                                                                                                    | Protection                                                                                                                                                              |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GROQ_API_KEY`                                                               | Vercel environment variables                                                                                                      | Read server-side only (`src/lib/bedrock.ts`); never sent to the browser or logged                                                                                       |
| AWS keys for Bedrock and Polly (`GHOSTLOT_AWS_*` on Vercel, `AWS_*` locally) | Vercel environment variables                                                                                                      | `.env.example` asks for an IAM user limited to `bedrock:InvokeModel` and `polly:SynthesizeSpeech`; credentials are read explicitly, never from a local `~/.aws` profile |
| Blob cache of model readings                                                 | Private Vercel Blob store (`src/lib/cache.ts`, `access: "private"`)                                                               | OIDC on Vercel (`BLOB_STORE_ID`), no token in code; `BLOB_READ_WRITE_TOKEN` only for local use                                                                          |
| Paid model and voice budget                                                  | `MODEL_DAILY_BUDGET` (default 300 calls/day) in `src/lib/bedrock.ts`; `POLLY_DAILY_CHARS` (default 100,000) in `src/lib/polly.ts` | Per server instance, per UTC day                                                                                                                                        |
| Privacy of residents in EPA data                                             | `src/core/epa.ts` `redactPrivate`                                                                                                 | Names and addresses of private homes and people are replaced with "withheld" before they leave the server (see below)                                                   |

## Trust boundaries

| Input                                      | Trusted? | How it is handled                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Query parameters and JSON bodies           | No       | zod at every route: `LatLonQuery` (`src/lib/api.ts`), `Radius` 10–1000 m (`epa`), `BboxQuery` with `west < east`, `south < north` (`sweep`), `isValidAddress` ≤ 200 chars (`src/core/address.ts`), voice `text` 1–`MAX_VOICE_CHARS` (`voice`). Invalid input returns `400 invalid_input`                                                                                                   |
| Model output (Groq / Bedrock)              | No       | Parsed with `parseModelOutput` and `ModelOutputSchema` (`src/extract/schema.ts`): enum categories and materials, label ≤ 160 chars, ≤ 80 items, confidence 0–1. Anything that fails the schema is retried once, then shown as "could not be read", never guessed (`src/lib/history-service.ts` `readCrop`). Items below `MIN_CONFIDENCE` (0.6, `src/core/reading.ts`) are marked uncertain |
| Upstream JSON (Census, EPA, Overpass)      | No       | `fetchJson` (`src/lib/http.ts`) validates every response with a zod schema, adds an 8 s default timeout and maps failures to `503 <upstream>_unavailable`                                                                                                                                                                                                                                  |
| IIIF images (Library of Congress)          | Partly   | `fetchIiifJpeg` (`src/lib/iiif.ts`) refuses any URL not starting with `https://tile.loc.gov/` and times out after 20 s                                                                                                                                                                                                                                                                     |
| Sheet index (`src/lib/data/*.sheets.json`) | Yes      | Built offline from OldInsuranceMaps.net pages and committed; only editions ≤ 1930 are served (`filterPublicDomainEditions`, `src/core/disclaimer.ts`)                                                                                                                                                                                                                                      |

## Prompt and tool boundaries

- The model never sees user text. The only prompt is `extractionPrompt(width, height)` (`src/extract/prompt.ts`): a
  fixed legend plus the crop size in pixels. The image comes from LoC, not from the user. So a user cannot inject
  instructions into the model; the remaining risk is text printed on a 100-year-old map.
- Model output is data. It is schema-checked and only fills fields of a fixed shape; it never chooses a URL, a tool or
  a file path.
- The MCP server (`mcp/src/tools.ts`) exposes four read-only tools. Inputs are zod-checked (lat/lon ranges, address ≤
  200 chars) and sent as query parameters to the fixed `GHOSTLOT_API_URL`; it has no write tools and no shell.

## Server-side request forgery (SSRF)

Reviewed every `fetch` in `src/` on 2026-12-05. No route builds a host or path from user input:

| Call                              | URL                                                              | User input reaches it as                             |
| --------------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------- |
| `geocode` (`src/lib/geocoder.ts`) | fixed `https://geocoding.geo.census.gov/...`                     | `address` query parameter, set via `URLSearchParams` |
| `fetchIiifJpeg`                   | from the committed sheet index, prefix-checked to `tile.loc.gov` | lat/lon only choose a crop rectangle (numbers)       |
| EPA (`src/lib/epa.ts`)            | fixed EPA and ArcGIS hosts                                       | validated numbers (lat, lon, radius)                 |
| Overpass (`src/lib/overpass.ts`)  | two fixed public instances                                       | validated bbox numbers                               |
| Groq (`src/lib/bedrock.ts`)       | fixed `https://api.groq.com/...`                                 | none                                                 |

## Rate limiting

`src/lib/ratelimit.ts`, token buckets from `src/core/ratelimit.ts` (property-tested):

| Route              | Limit per client                                           |
| ------------------ | ---------------------------------------------------------- |
| `sheets`, `epa`    | 60 burst, 1/s (`LIMITS.default`)                           |
| `history`, `score` | 10 burst, 10/min (`LIMITS.model`, they can call the model) |
| `sweep`            | 1 per 2 minutes                                            |
| `voice`            | 30 burst, 0.5/s                                            |

The client key is the `x-forwarded-for` entry `GHOSTLOT_TRUSTED_PROXY_HOPS` (default 1) from the right, so a client
cannot spoof it by prepending addresses. Buckets live in memory per server instance (at most 10,000 keys, least
recently used evicted).

## Private-name redaction

EPA records can name private people. `redactPrivate` (`src/core/epa.ts`) withholds the name and address when the name
or address says "residence", "private", "homeowner" and similar, or when the name looks like "SMITH, JOHN" and has no
organisation word (Inc, Co, school, oil, ...). Unit and property tests: `src/core/epa.test.ts`.

## Secret handling

- `.env*` is gitignored except `.env.example`, which holds names only.
- Error responses use fixed text (`apiError`, `handleError` in `src/lib/api.ts`); logs record the upstream name and
  HTTP status, not request bodies or keys.
- CI (`.github/workflows/ci.yml`) runs with `permissions: contents: read` and needs no secrets; tests run with
  `GHOSTLOT_OFFLINE=1`.

## Checks run on 2026-12-05

| Command                | Result                                                                                                                                                                                                                                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm audit --omit=dev` | **4 high**: all one advisory, [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) (zod < 4.6.6 memory exhaustion), in a nested copy under `@vercel/blob` → `@vercel/oidc` → `@vercel/cli-config`. The app's own zod is `^4.6.7`. The suggested fix downgrades `@vercel/blob` (breaking) |
| `npx eslint .`         | 0 problems                                                                                                                                                                                                                                                                                                   |
| `npx vitest run`       | 28 files passed, 1 skipped; 185 tests passed, 2 skipped                                                                                                                                                                                                                                                      |

## Findings from the manual review

| #   | Severity | Finding                                                                                                                                              | File                                                             | Status                                                                                                     |
| --- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| 1   | Medium   | Rate limits and daily model/voice budgets are per server instance and in memory. Many serverless instances, or a cold start, multiply the real limit | `src/lib/ratelimit.ts`, `src/lib/bedrock.ts`, `src/lib/polly.ts` | Open. Upgrade path: a shared store (e.g. Upstash Redis) or Vercel Firewall rate rules                      |
| 2   | Low      | Vulnerable nested zod (see audit above). It is used by Vercel's OIDC config loader, which does not validate request input                            | `package-lock.json`                                              | Open. Wait for an `@vercel/blob` release with a fixed chain, or add an npm `overrides` entry after testing |
| 3   | Low      | No security headers (Content-Security-Policy, `X-Frame-Options`) are set                                                                             | `next.config.ts`                                                 | Open. The app sets no cookies and has no login, which limits clickjacking and XSS impact                   |
| 4   | Low      | `/api/v1/voice` spends Polly characters for any caller within its limit                                                                              | `src/app/api/v1/voice/route.ts`                                  | Mitigated by the 30-burst limit and `POLLY_DAILY_CHARS`                                                    |
| 5   | Info     | `fetchIiifJpeg` follows HTTP redirects (fetch default) after the `tile.loc.gov` prefix check                                                         | `src/lib/iiif.ts`                                                | Accepted: URLs come from the committed index, not users                                                    |
| 6   | Info     | An EPA record's own `FAC_URL` is shown as its source link when it starts with `https://`; it is a link for the user, never fetched by the server     | `src/lib/epa.ts`                                                 | Accepted                                                                                                   |
| 7   | Info     | `npm run test:pbt` pointed at a vitest project `core` that does not exist, so it failed to start                                                     | `package.json`                                                   | **Fixed** on 2026-12-05: now `vitest run src/core src/extract src/lib/jpeg`                                |

## Not covered

No penetration test, no fuzzing of the deployed site, no review of the `crew/` bot scripts beyond reading them, and no
audit of `mcp/`'s own dependencies. GhostLot is a screening tool, not a Phase I ESA or legal advice.
