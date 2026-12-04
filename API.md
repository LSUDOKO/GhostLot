# GhostLot API

REST API served by the Next.js app under `/api/v1`, plus the `ghostlot-mcp` server that wraps it. Base URL in production: `https://ghostlot-nu.vercel.app`. No API key is needed.

The example responses below were taken from the live deployment on 2026-12-05 at the Ohio Statehouse corner, High & Broad, Columbus (`lat=39.962161&lon=-83.000705`). Long arrays are trimmed with `...`.

| Method | Path              | Source file                       | Purpose                                               |
| ------ | ----------------- | --------------------------------- | ----------------------------------------------------- |
| GET    | `/api/v1/sheets`  | `src/app/api/v1/sheets/route.ts`  | Sanborn sheets covering a point or address            |
| GET    | `/api/v1/history` | `src/app/api/v1/history/route.ts` | What the vision model read on those sheets            |
| GET    | `/api/v1/epa`     | `src/app/api/v1/epa/route.ts`     | EPA records within a radius                           |
| GET    | `/api/v1/score`   | `src/app/api/v1/score/route.ts`   | Haunting Score with reasons                           |
| GET    | `/api/v1/sweep`   | `src/app/api/v1/sweep/route.ts`   | Schools, daycares, playgrounds, parks ranked by score |
| POST   | `/api/v1/voice`   | `src/app/api/v1/voice/route.ts`   | One narration line as MP3 (Amazon Polly)              |

## Conventions

**Coordinates.** `lat` in -90..90, `lon` in -180..180 (`LatLonQuery`, `src/lib/api.ts`). Points in responses are `[lon, lat]`.

**Address.** Where `address` is accepted it takes precedence over `lat`/`lon`. It must pass `isValidAddress` (`src/core/address.ts`, up to 200 characters) and is geocoded with the US Census Geocoder (`src/lib/geocoder.ts`).

**Errors.** Every error is JSON `{ "error": "<code>", "message": "<text>" }` (`apiError`, `src/lib/api.ts`). Messages never include upstream details or secrets.

| Status | `error`                  | When                                                                     |
| ------ | ------------------------ | ------------------------------------------------------------------------ |
| 400    | `invalid_input`          | Query or body failed zod validation (`handleError`)                      |
| 400    | `invalid_address`        | `address` failed `isValidAddress`                                        |
| 400    | `area_too_large`         | `/sweep` box is empty or over 2 km²                                      |
| 404    | `address_not_found`      | Census Geocoder returned no match                                        |
| 429    | `rate_limited`           | Over the route's limit; `Retry-After` header in seconds                  |
| 503    | `<upstream>_unavailable` | An `UpstreamError` reached the route, e.g. `census-geocoder_unavailable` |
| 503    | `voice_unavailable`      | `/voice` when Polly is not configured                                    |
| 500    | `internal_error`         | Anything else                                                            |

Upstream names used in `<upstream>_unavailable`: `census-geocoder`, `loc_iiif`, `groq`, `bedrock`, `polly`, `overpass`, `epa_ust`, `epa_lust`, `epa_rcra`, `epa_acres`, `epa_sems`. EPA sources and individual sheet readings usually fail softly instead (see each route).

### Rate limits

Token buckets per client IP per route, in memory on each server instance (`src/lib/ratelimit.ts`). The client IP is the `x-forwarded-for` entry `GHOSTLOT_TRUSTED_PROXY_HOPS` (default 1) from the right.

| Route      | Burst | Refill            | Constant                   |
| ---------- | ----- | ----------------- | -------------------------- |
| `/sheets`  | 60    | 1 per second      | `LIMITS.default`           |
| `/epa`     | 60    | 1 per second      | `LIMITS.default`           |
| `/history` | 10    | 10 per minute     | `LIMITS.model`             |
| `/score`   | 10    | 10 per minute     | `LIMITS.model`             |
| `/sweep`   | 1     | 1 per 120 seconds | inline in `sweep/route.ts` |
| `/voice`   | 30    | 1 per 2 seconds   | `VOICE_LIMIT`              |

Model calls are also capped at `MODEL_DAILY_BUDGET` (default 300) per UTC day per instance, and Polly at `POLLY_DAILY_CHARS` (default 100,000) characters per day per instance.

## GET /api/v1/sheets

Pre-1931 Sanborn sheets covering a point, their edition years, and the nearest covered area when nothing covers it. No upstream call except the geocoder; the index is static (`sheetsAt`, `src/lib/sheets-service.ts`).

| Param        | Type   | Notes                      |
| ------------ | ------ | -------------------------- |
| `address`    | string | Optional; geocoded         |
| `lat`, `lon` | number | Required when no `address` |

```sh
curl "https://ghostlot-nu.vercel.app/api/v1/sheets?lat=39.962161&lon=-83.000705"
```

```json
{
  "matchedAddress": null,
  "point": [-83.000705, 39.962161],
  "editions": [1891, 1921],
  "sheets": [
    {
      "id": "oim-layer-82071",
      "volumeId": "sanborn06656_002",
      "title": "Columbus, Ohio | 1891 p9",
      "year": 1891,
      "page": "9",
      "bounds": [-83.0027, 39.9597, -82.9972, 39.9634],
      "tileUrl": "https://tiles.oldinsurancemaps.net/cog/tiles/WebMercatorQuad/{z}/{x}/{y}.png?tilesize=512&url=...",
      "sourceUrl": "https://oldinsurancemaps.net/layer/82071",
      "locItemUrl": "https://loc.gov/item/sanborn06656_002",
      "mask": null,
      "alignmentErrorMeters": 2.3
    }
  ],
  "overlaySheets": ["... sheets within 300 m (OVERLAY_RADIUS_M), same shape ..."],
  "nearest": null,
  "attribution": "OldInsuranceMaps; LOC"
}
```

With `address`, `matchedAddress` is the Census match (e.g. `"1 N HIGH ST, COLUMBUS, OH, 43215"`). Outside coverage, `sheets` and `overlaySheets` are empty and `nearest` is `{ "center": [lon, lat], "distanceMeters": n }`.

## GET /api/v1/history

What the map shows around the point, read by the configured vision model (Groq, else Bedrock). `historyAt` in `src/lib/history-service.ts`.

| Param        | Type   | Notes    |
| ------------ | ------ | -------- |
| `lat`, `lon` | number | Required |

```sh
curl "https://ghostlot-nu.vercel.app/api/v1/history?lat=39.962161&lon=-83.000705"
```

```json
{
  "point": [-83.000705, 39.962161],
  "aiConfigured": true,
  "readBy": "qwen3.8-27b on Groq",
  "sheets": [
    {
      "sheetId": "oim-layer-6155",
      "year": 1921,
      "title": "Columbus, Ohio | 1921 | Vol. 1 p21",
      "sourceUrl": "https://oldinsurancemaps.net/layer/6155",
      "locItemUrl": "https://loc.gov/item/sanborn06656_006",
      "cropUrl": "https://tile.loc.gov/image-services/iiif/.../4738,497,1772,2001/!800,800/0/default.jpg",
      "status": "cached"
    }
  ],
  "uses": [
    {
      "sheetId": "oim-layer-6155",
      "year": 1921,
      "label": "IRON COLS.",
      "category": "none",
      "material": "stone",
      "stories": 2,
      "confidence": 0.8,
      "uncertain": false,
      "footprint": [[-83.0011, 39.9624], "..."],
      "distanceMeters": 34.5,
      "evidenceCropUrl": "https://tile.loc.gov/image-services/iiif/.../default.jpg"
    }
  ]
}
```

- Sheet `status`: `read` (model called now), `cached`, `not_configured` (no model; crops still returned, `uses` empty), `unavailable` (upstream failed or budget spent), `invalid_output` (model output failed the schema twice).
- A failing sheet does not fail the request; it shows up with its status. In the sample above the 1891 sheet came back `unavailable`.
- `uncertain` is true when `confidence < 0.6`.

## GET /api/v1/epa

EPA records within a radius, each with its official source link. `epaAt` in `src/lib/epa.ts` queries five sources in parallel; a failing source is reported, not thrown.

| Param        | Type    | Notes                         |
| ------------ | ------- | ----------------------------- |
| `lat`, `lon` | number  | Required                      |
| `radius`     | integer | Metres, 10..1000, default 250 |

```sh
curl "https://ghostlot-nu.vercel.app/api/v1/epa?lat=39.962161&lon=-83.000705&radius=250"
```

```json
{
  "point": [-83.000705, 39.962161],
  "radiusMeters": 250,
  "records": [
    {
      "id": "RCRA:110008115565:OH0000330068",
      "program": "RCRA",
      "name": "OHIO STATEHOUSE",
      "address": "CORNER OF BROAD AND HIGH ST",
      "status": "vsqg, active",
      "lat": 39.962214,
      "lon": -83.000682,
      "url": "https://ofmpub.epa.gov/frs_public2/fii_query_detail.disp_program_facility?p_registry_id=110008115565",
      "locationApproximate": false,
      "distanceMeters": 6.2
    }
  ],
  "sources": [
    { "program": "UST", "status": "ok", "count": 6 },
    { "program": "LUST", "status": "ok", "count": 8 },
    { "program": "RCRA", "status": "ok", "count": 5 },
    { "program": "ACRES", "status": "ok", "count": 0 },
    { "program": "SEMS", "status": "ok", "count": 0 }
  ],
  "ustSnapshotNote": "EPA UST Finder data is a 2018-2021 snapshot, not live."
}
```

- Source `status`: `ok`, `partial` (more than 5 pages of 200 records exist), `unavailable`.
- `count` is what was fetched from the source; `records` keeps only those truly inside the radius, so the counts can add up to more than `records.length`.
- `locationApproximate` is set when many records share one coordinate (`flagSharedCoordinates`, `src/core/epa.ts`). Private names and addresses are redacted (`redactPrivate`).

## GET /api/v1/score

Haunting Score with every reason and the disclaimer. `scoreAt` in `src/lib/score-service.ts` runs history and EPA (250 m) together.

| Param        | Type   | Notes                      |
| ------------ | ------ | -------------------------- |
| `address`    | string | Optional; geocoded         |
| `lat`, `lon` | number | Required when no `address` |

```sh
curl "https://ghostlot-nu.vercel.app/api/v1/score?lat=39.962161&lon=-83.000705"
```

```json
{
  "matchedAddress": null,
  "point": [-83.000705, 39.962161],
  "result": { "score": 0, "level": "calm", "reasons": [] },
  "why": null,
  "epaAvailable": true,
  "disclaimer": "Screening tool, not a Phase I ESA or legal advice. Talk to a professional.",
  "notes": [
    "1 of 2 map sheets could not be read; the score uses the others.",
    "Old maps show past use, not proof of contamination.",
    "EPA UST Finder data is a 2018-2021 snapshot, not live."
  ]
}
```

- `result` is `null` when no sheet was read, with `why` saying why (no model configured, no covering sheet, or every sheet failed). It is never a fake 0.
- `level` is `calm` (< 25), `uneasy` (< 50), `haunted` (< 75) or `cursed`.
- Each reason: `id`, `label`, `category`, `distanceMeters`, `years`, `confidence`, `epaMatch`, `points`.
- An EPA outage does not fail the request: `epaAvailable` becomes false and the score is computed without EPA matches.

## GET /api/v1/sweep

Schools, kindergartens, daycares, playgrounds and parks from OpenStreetMap inside a box, ranked by Haunting Score. `sweep` in `src/lib/sweep-service.ts`. `maxDuration = 300` seconds.

| Param  | Type   | Notes                                                                       |
| ------ | ------ | --------------------------------------------------------------------------- |
| `bbox` | string | `west,south,east,north` in degrees; west < east, south < north; up to 2 km² |

```sh
curl "https://ghostlot-nu.vercel.app/api/v1/sweep?bbox=-83.004,39.959,-82.997,39.965"
```

Response fields: `bbox`, `rows[]` (`place`, `covered`, `score`, `level`, `reasons` as strings, `sheetSources`), `aiConfigured`, `truncated` (more than 40 places found), `epaAvailable`, `disclaimer`.

Limits from `sweep-service.ts`: 40 places, 60 model calls, no new model calls 150 s after the start; places not reached are returned unscored. Each place matches EPA records within 400 m.

A successful live sweep was not run for this document (it can take minutes and spends model budget); the shape above is from the code. The error case was checked live:

```sh
curl "https://ghostlot-nu.vercel.app/api/v1/sweep?bbox=0,0,10,10"
# 400 {"error":"area_too_large","message":"Sweep up to 2 km² at a time."}
```

## POST /api/v1/voice

One Caretaker narration line as MP3, voice `Matthew`, neural engine (`speak`, `src/lib/polly.ts`). Plain text only, never SSML.

| Body field | Type   | Notes                                          |
| ---------- | ------ | ---------------------------------------------- |
| `text`     | string | Trimmed, 1..600 characters (`MAX_VOICE_CHARS`) |

```sh
curl -X POST "https://ghostlot-nu.vercel.app/api/v1/voice" \
  -H "Content-Type: application/json" \
  -d '{"text":"This lot was a filling station in 1921."}' -o line.mp3
```

Returns `audio/mpeg` with `Cache-Control: no-store`. 503 `voice_unavailable` when Polly is not configured; the page (`CaretakerPanel.tsx`) then falls back to the browser's speech. Whether Polly is configured on the live deployment was not verified for this document (only the 400 path was called).

## MCP server (`ghostlot-mcp`)

`mcp/src/server.ts` registers the tools from `mcp/src/tools.ts` on a stdio transport (`@modelcontextprotocol/sdk`). Each tool calls the REST API at `GHOSTLOT_API_URL` (default `http://localhost:3000`) with a 300 s timeout, so the MCP server holds no secrets. Tool results are the API JSON as text; API errors come back with `isError: true` and the API's `message`.

| Tool             | Input                               | Calls                        | Notes                                                              |
| ---------------- | ----------------------------------- | ---------------------------- | ------------------------------------------------------------------ |
| `sheets_for`     | `lat`, `lon`                        | `GET /api/v1/sheets`         |                                                                    |
| `history_at`     | `lat`, `lon`, `radius_m?` (1..400)  | `GET /api/v1/history`        | Filters `uses` to `radius_m` (default 150) and adds `radiusMeters` |
| `haunting_score` | `address` (1..200 chars)            | `GET /api/v1/score?address=` |                                                                    |
| `sweep`          | `bbox` `[west, south, east, north]` | `GET /api/v1/sweep`          |                                                                    |

Run it:

```sh
cd mcp && npm ci
GHOSTLOT_API_URL=https://ghostlot-nu.vercel.app npm start
```

Kiro config is in `.kiro/settings/mcp.json` (server name `ghostlot`, pointed at the live URL). Tool docs: `docs/MCP_TOOLS.md`.
