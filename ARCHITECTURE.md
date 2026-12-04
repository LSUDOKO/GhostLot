# GhostLot architecture

GhostLot answers one question for a US address: what stood on this lot between 1884 and 1930, and does any of it still matter? It overlays pre-1931 Sanborn fire-insurance sheets, has a vision model read the map around the lot, cross-checks EPA records, and turns the result into a Haunting Score with a reason for every point. Every statement below points at the file that implements it.

Live: https://ghostlot-nu.vercel.app · API reference: [API.md](API.md) · Integrations: [INTEGRATIONS.md](INTEGRATIONS.md) · Deploying: [DEPLOYMENT.md](DEPLOYMENT.md)

## Layers

The code is split so that everything that decides an answer is pure and property-tested, and everything that talks to the network is a thin adapter.

| Layer               | Path                            | Rule                                                                                       | Examples                                                                                                                                                                  |
| ------------------- | ------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pure logic          | `src/core/`                     | No I/O, no `fetch`, no env. Every module has a `*.test.ts` next to it.                     | `score.ts` (Haunting Score), `readiness.ts` (can we score?), `epa.ts` (radius, redaction, hazard matching), `transform.ts` (affine georeferencing), `reconstruct.ts` (3D) |
| Model contract      | `src/extract/`                  | Prompt and zod schema for the vision model, plus a golden test set.                        | `prompt.ts` (`extractionPrompt`, `PROMPT_VERSION`), `schema.ts` (`ModelOutputSchema`, `parseModelOutput`), `golden/`                                                      |
| Adapters / services | `src/lib/`                      | All network, env and cache access. Upstream failures become `UpstreamError` (`http.ts`).   | `geocoder.ts`, `iiif.ts`, `bedrock.ts` (Groq + Bedrock), `epa.ts`, `overpass.ts`, `polly.ts`, `cache.ts`, `*-service.ts`                                                  |
| Static data         | `src/lib/data/*.sheets.json`    | One sheet index per city, built offline by `scripts/build-sheet-index.mjs`.                | 21 city files, 8,822 sheets in total (counted from the JSON files)                                                                                                        |
| HTTP routes         | `src/app/api/v1/*/route.ts`     | Rate limit, validate with zod, call one service, map errors with `handleError` (`api.ts`). | `sheets`, `history`, `epa`, `score`, `sweep`, `voice`                                                                                                                     |
| Pages               | `src/app/page.tsx`, `vr/`       | `/` is the map app; `/vr` is the walkable 3D city.                                         | `src/app/vr/page.tsx` renders `TimeMachine`                                                                                                                               |
| UI components       | `src/components/`               | Client components; they call the REST API and reuse `src/core` for scoring in the browser. | `GhostLotApp.tsx`, `MapView.tsx`, `ScoreCard.tsx`, `XrPanel.tsx`, `TimeMachine.tsx`, `city/*`                                                                             |
| MCP server          | `mcp/src/`                      | Separate package. Calls the REST API only; holds no secrets and no business logic.         | `tools.ts` (4 tools), `server.ts` (stdio transport)                                                                                                                       |
| Background bots     | `crew/`, `scripts/night-shift/` | Kiro Crew "Night Shift" jobs; ledger logic is pure in `src/core/ledger.ts`.                | `crew/README.md`                                                                                                                                                          |

The browser and the API compute the score with the same code: `GhostLotApp.tsx` imports `groupHazards`, `hauntingScore`, `readingOutcome` and `matchHazardsToEpa` from `src/core`, and `src/lib/score-service.ts` calls the same functions server-side.

## System diagram

```mermaid
flowchart LR
  subgraph Clients
    Web["Browser: / (MapLibre map)"]
    VR["Browser / Quest: /vr (three.js + WebXR)"]
    MCP["ghostlot-mcp (stdio)<br/>mcp/src/server.ts"]
    Crew["Kiro Crew Night Shift<br/>scripts/night-shift"]
  end

  subgraph Vercel["Vercel (Next.js 16, region iad1)"]
    API["/api/v1/* routes<br/>rate limit + zod"]
    Svc["src/lib services"]
    Core["src/core (pure)"]
    Idx[("Sheet index<br/>src/lib/data/*.json")]
    Blob[("Vercel Blob<br/>model-reading cache")]
  end

  subgraph Upstreams
    Census["US Census Geocoder"]
    LoC["LoC IIIF (tile.loc.gov)"]
    OIM["OldInsuranceMaps tiles"]
    Groq["Groq vision model"]
    Bedrock["Amazon Bedrock"]
    EPA["EPA FRS + UST Finder (ArcGIS)"]
    OSM["Overpass (OpenStreetMap)"]
    Polly["Amazon Polly"]
    OFM["OpenFreeMap basemap"]
  end

  Web --> API
  VR --> API
  MCP --> API
  Crew --> API
  Web --> OIM
  Web --> OFM
  VR --> OIM
  API --> Svc --> Core
  Svc --> Idx
  Svc --> Blob
  Svc --> Census
  Svc --> LoC
  Svc --> Groq
  Svc -.-> Bedrock
  Svc --> EPA
  Svc --> OSM
  Svc --> Polly
```

Bedrock is dashed because it is only used when `GROQ_API_KEY` is unset (`aiModel()` in `src/lib/bedrock.ts`); it is a configuration choice, not a runtime failover.

## Main flow: address to score

`GET /api/v1/score?address=...` (`src/app/api/v1/score/route.ts`) runs the whole pipeline in one request. The web app runs the same steps as separate calls (`/sheets`, `/history`, `/epa`) and scores in the browser.

```mermaid
sequenceDiagram
  autonumber
  participant C as Client
  participant R as /api/v1/score
  participant G as geocoder.ts
  participant S as sheets-service.ts
  participant H as history-service.ts
  participant K as cache.ts (Blob / file)
  participant M as bedrock.ts (Groq or Bedrock)
  participant E as epa.ts
  participant Core as src/core

  C->>R: GET ?address=... (or ?lat&lon)
  R->>R: rateLimited(score, LIMITS.model)
  R->>G: resolvePoint() -> geocode() (Census)
  G-->>R: point [lon, lat] or 404 address_not_found
  par map reading
    R->>H: historyAt(point)
    H->>S: coveringSheets(point) (static index)
    loop each covering sheet
      H->>Core: lotCrop(): fitAffine + invertAffine + cropAround
      H->>K: cacheGet("extract", sheet|crop|PROMPT_VERSION|modelId)
      alt cache miss
        H->>M: fetchIiifJpeg(crop) then readImage(jpeg, prompt)
        M-->>H: text, parseModelOutput (1 retry on schema failure)
        H->>K: cachePut (failure logged, reading kept)
      end
      H->>Core: toHistoricUses(...)
    end
  and EPA
    R->>E: epaAt(point, 250 m) (5 sources, allSettled)
  end
  R->>Core: readingOutcome(aiConfigured, statuses)
  alt cannot score
    R-->>C: result null + why
  else
    R->>Core: groupHazards -> matchHazardsToEpa -> hauntingScore
    R-->>C: score, level, reasons, notes, disclaimer
  end
```

Key rules enforced in code:

- No reading, no score. `readingOutcome()` (`src/core/readiness.ts`) returns `canScore: false` when no model is configured, no sheet covers the point, or every sheet failed. An outage never becomes a calm 0.
- Only sheets published 1930 or earlier are used (`MAX_EDITION_YEAR = 1930`, `filterPublicDomainEditions` in `src/core/disclaimer.ts`).
- Readings below `MIN_CONFIDENCE = 0.6` (`src/core/reading.ts`) are marked uncertain and never count toward the score.
- Evidence is the whole crop the model read, not the model's bounding box (`historyAt`, comment above `evidenceCropUrl`).
- One model call per cache key at a time: concurrent requests share an in-flight promise (`inFlight` map in `history-service.ts`).

## Haunting Score

Implemented in `src/core/score.ts`.

| Factor     | Function / constant | Value                                                                           |
| ---------- | ------------------- | ------------------------------------------------------------------------------- |
| Past use   | `CATEGORY_WEIGHT`   | 1.0 gas works, 0.9 fuel/gas station/dry cleaning/chemical, down to 0.5 printing |
| Distance   | `proximityFactor`   | 1 within 25 m, linear to 0 at 400 m                                             |
| Duration   | `durationFactor`    | 0.7 for one edition, up to 1.0 for a 30+ year span                              |
| Confidence | model output        | multiplied in; below 0.6 dropped                                                |
| EPA match  | `EPA_BOOST`         | x1.25 when a matching EPA record is near                                        |

Each hazard contributes `c` (clamped to 0..1); hazards combine as independent concerns, `100 * (1 - prod(1 - c_i))`, multiplied in sorted order so the result does not depend on input order. Levels (`levelFor`): calm < 25, uneasy < 50, haunted < 75, cursed otherwise. The same use found in several editions within `SAME_PLACE_M = 20` m is merged first (`groupHazards`), so years of use can be counted.

## VR flow (`/vr`)

```mermaid
sequenceDiagram
  autonumber
  participant U as User (desktop, phone or Quest)
  participant P as /vr page (server)
  participant T as TimeMachine.tsx
  participant API as /api/v1/sheets
  participant OIM as OIM tile server
  participant XR as navigator.xr

  P->>P: coveredPlaces() (src/lib/places.ts)
  P-->>T: places + picks (High & Broad, Chicago, ...)
  opt ?emulate=quest3
    T->>T: maybeInstallQuestEmulator() (iwer + @iwer/devui)
  end
  U->>T: city or address
  T->>API: GET ?address= or ?lat&lon
  API-->>T: sheets + overlaySheets (tileUrl, bounds, mask)
  T->>OIM: composeGround(): fetch tiles, clip to mask (city/ground.ts)
  T->>T: reconstruct(): legend colours -> footprints + materials (src/core/reconstruct.ts)
  T->>T: buildCity / buildLamps / buildSky (city/build-city.ts, three.js)
  U->>T: Enter VR
  T->>XR: requestSession("immersive-vr")
```

The 3D city is rebuilt from the sheet's legend colours (pink brick, yellow frame, blue stone, brown fireproof; `classifyRgb` in `src/core/reconstruct.ts`). Story counts are estimated, not read, and the module comment says callers must label heights as estimates. The map app's ghost-building view (`GhostScene.tsx`, `XrPanel.tsx`) offers `immersive-ar` or `immersive-vr`, whichever `isSessionSupported` reports.

## Data models

| Type            | Defined in                   | Key fields                                                                                                                         |
| --------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `Sheet`         | `src/lib/sheet-index.ts`     | `id`, `volumeId`, `year`, `bounds`, `tileUrl`, `iiifInfo`, `regionOffset/Size`, `controlPoints`, `mask`, `sourceUrl`, `locItemUrl` |
| `PublicSheet`   | `src/lib/sheets-service.ts`  | `Sheet` minus IIIF internals, plus `alignmentErrorMeters` (RMS of OIM control points)                                              |
| `SheetReading`  | `src/lib/history-service.ts` | `sheetId`, `year`, `cropUrl`, `status` (`read`/`cached`/`not_configured`/`unavailable`/`invalid_output`)                           |
| `HistoricUse`   | `src/core/reading.ts`        | `label`, `category`, `material`, `stories`, `confidence`, `uncertain`, `footprint`, `distanceMeters`                               |
| `EpaRecordAt`   | `src/core/epa.ts`            | `id`, `program` (UST/LUST/RCRA/ACRES/SEMS), `name`, `address`, `status`, `lat/lon`, `url`, `distanceMeters`                        |
| `HauntingScore` | `src/core/score.ts`          | `score` 0..100, `level`, `reasons[]` with `points`, `years`, `epaMatch`                                                            |
| `SweepRow`      | `src/core/sweep.ts`          | `place`, `covered`, `score`, `level`, `reasons`, `sheetSources`                                                                    |
| `LedgerItem`    | `src/core/ledger.ts`         | `kind` (`city_index`/`read_sheets`/`epa_recheck`), `status`, `attempts` (max 3)                                                    |

There is no database. The sheet index is static JSON shipped with the build; model readings are the only state, and they live in the cache.

## Caching

`src/lib/cache.ts` stores model readings (namespace `extract`), keyed by `sheetId | crop | PROMPT_VERSION | modelId`, hashed with SHA-256.

| Where       | When                                              | Notes                                                                                   |
| ----------- | ------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Vercel Blob | `BLOB_STORE_ID` or `BLOB_READ_WRITE_TOKEN` is set | Private access, path `cache/extract/<hash>.json`, survives deploys, shared by instances |
| Local files | otherwise                                         | `GHOSTLOT_CACHE_DIR` or `.cache/ghostlot`, written via temp file + rename               |

A changed prompt or model gets new keys, so stale readings are never served. Reads validate the stored `key` and the zod schema; any mismatch is a miss. A failed cache write is logged and does not lose the paid reading. EPA, geocoder and Overpass results are not cached.

## Limits and cost controls

| Control                  | Where                                           | Default                                                          |
| ------------------------ | ----------------------------------------------- | ---------------------------------------------------------------- |
| Per-client token bucket  | `src/lib/ratelimit.ts`, `src/core/ratelimit.ts` | see [API.md](API.md#rate-limits); in-memory, per instance        |
| Model calls per UTC day  | `spendBudget()` in `src/lib/bedrock.ts`         | `MODEL_DAILY_BUDGET` = 300 per instance                          |
| Polly characters per day | `spend()` in `src/lib/polly.ts`                 | `POLLY_DAILY_CHARS` = 100,000 per instance                       |
| Sweep size               | `src/lib/sweep-service.ts`                      | 2 km², 40 places, 60 model calls, no new model calls after 150 s |
| Function duration        | `maxDuration` in `sweep/route.ts`               | 300 s for `/sweep`                                               |

## Trade-offs

| Decision                             | Why                                                                                                  | Cost                                                                                         |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Static sheet index in the bundle     | No database; lookups are in-memory; OIM's catalogue API needs a key (`build-sheet-index.mjs` header) | Adding a city needs a rebuild and deploy                                                     |
| In-memory rate limits and budgets    | No extra infrastructure                                                                              | Limits are per serverless instance, not global                                               |
| Groq first, Bedrock by configuration | Groq free tier is cheap; Bedrock stays available                                                     | Groq free tier allows about two crop readings a minute (`.env.example`); not a live failover |
| Evidence = whole crop, not model box | Model boxes land loosely on live sheets (comment in `history-service.ts`)                            | Evidence is less precise than a tight box                                                    |
| Sweep reads places sequentially      | Respects LoC and model rate limits; results cached per crop                                          | Large sweeps return "not read" rows after the 150 s budget                                   |
| MCP server calls the public REST API | No secrets or logic duplicated in `mcp/`                                                             | Depends on the API being reachable                                                           |
| 3D heights estimated                 | Story digits on the sheets are not read                                                              | Heights are approximate and labelled as such                                                 |
