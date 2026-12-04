# Changelog

All notable changes are listed here. Format: [Keep a Changelog](https://keepachangelog.com/), versions follow [SemVer](https://semver.org/).

## [Unreleased]

### Map reading on Groq

- Map crops can be read by a vision model on Groq (default `qwen/qwen3.8-27b`) when `GROQ_API_KEY` is set; Bedrock stays as the fallback. Captions now name the model that read the crop.
- The prompt asks for one-line JSON (prompt version `f03-v2`), and the parser accepts a bare items array. Groq's free tier allows 1,000 output tokens a minute: replies are capped at 450 tokens and a rate-limited call waits once and retries.
- A reply that is cut off or fails the schema is shown as "could not be read", never guessed. On dense 1891 sheets the free model can loop on one label and hit the cap.

### More cities

- 20 more cities from OldInsuranceMaps.net, chosen by how many georeferenced pre-1931 Sanborn sheets they have: Detroit, New Orleans, Richmond, Chicago, Atlanta, Cincinnati, Los Angeles, Wichita, Brooklyn, Seattle, Philadelphia, Pittsburgh, San Francisco, Washington D.C., Norfolk, Oakland, Shreveport, Baton Rouge, Springfield (Ill.) and Chattanooga. 8,822 sheets in all, up from 143.
- Coverage is partial inside each city: only the parts that volunteers georeferenced. Chicago's mapped sheets are outside the Loop, for example.
- The landing page's coverage line and the VR page's city list come from the index, so a new city shows up once its file is built and added to `src/lib/data/index.ts`.
- In VR, a typed city starts at its best-covered spot (the sheet centre that the most sheets overlap), not the median of its sheets.

### VR time machine

- New `/vr` page: type a covered city, a street address or "lat, lon" and walk the block as it stood on the Sanborn map (1891, 1921–22 for Columbus). Works on desktop (orbit or street level) and in a WebXR headset such as Meta Quest.
- Buildings are rebuilt from the map's own colours: pink brick, yellow frame, blue stone, brown fireproof. Footprints and materials come from the sheet; heights, windows, lot splits and street lamps are estimates, and the page says so next to the scene.
- In VR: a floating keyboard panel (trigger to press or teleport, grip to show/hide, left stick to walk, right stick to turn). You start on a street facing the nearest building.
- `?emulate=quest3` loads Meta's Immersive Web Emulator (IWER) with a Quest 3 runtime, for trying VR without a headset; e2e tests use it.
- Linked from the landing page and from the AR / VR card on results.
- An address outside the old maps says so; it only stands in for a mapped block within 2 km, never one in another city.

### Design

- "Haunted insurance atlas" redesign: ink and aged-paper palette, IM Fell English display face, lantern-amber accents, film grain and fog (off under reduced motion).
- New landing page with one-click Columbus example addresses; results sidebar with section nav and the Haunting Score first, shown with a gauge.
- Lot pin, "The block in 1921" stamp and vignette on the map; on phones the map sits above the results.
- Lantern-lit portrait for the Caretaker, picture cards for AR and VR, and a brighter 3D preview with a survey grid.
- Logo, SVG favicon and an Open Graph image. Atmosphere art in `public/art` is AI-generated, not a record of any place.
- Fix: the map resizes before flying to an address, so the lot lands centred and ghost buildings are clickable.

### Launch

- Deployed on Vercel: https://ghostlot-nu.vercel.app (functions in `iad1`). AWS access through IAM user `ghostlot-app` limited to `bedrock:InvokeModel` (Anthropic models) and `polly:SynthesizeSpeech`; secrets live in Doppler (`ghostlot`) and Vercel, read as `GHOSTLOT_AWS_*` because Vercel reserves `AWS_*`.
- Model readings are cached in a private Vercel Blob store when one is connected; the file cache stays for local runs.
- F10 speaks with Amazon Polly (`POST /api/v1/voice`: plain text up to 600 characters, rate-limited, `POLLY_DAILY_CHARS` budget), falling back to the browser's voice.
- Area sweeps stop new model calls after 200 s so they end inside the 300 s function limit.
- Overpass alternates between overpass-api.de and maps.mail.ru with backoff while the main instance answers 502/504.
- CI runs unit tests offline; live EPA checks run in a separate job that cannot fail the build.
- `ghostlot-mcp` registered in `.kiro/settings/mcp.json` against production; Night Shift schedules registered with `crew/install.sh`.

### Changed

- Dependencies: react and react-dom 19.3.1 (together), eslint 10, GitHub Actions checkout/setup-node/upload-artifact v7. Dependabot now groups React packages, watches `mcp/`, and skips majors of `@types/node` (runtime is Node 22) and `typescript` (typescript-eslint does not support TypeScript 7 yet).

### Fixed

- No score when the map sheets could not be read (outage or schema failure); previously this showed "Calm 0". Partial readings are scored with a note (`src/core/readiness.ts`).
- Rate-limit key uses the proxy-appended `x-forwarded-for` entry (`GHOSTLOT_TRUSTED_PROXY_HOPS`) and evicts the oldest buckets instead of clearing all; daily model budget (`MODEL_DAILY_BUDGET`) and 60 model calls per sweep; sweeps limited to 1 per 2 minutes per client.
- Concurrent requests for the same crop share one model call; a failed cache write no longer loses a paid reading.
- Sweeps query EPA per tile so every place gets its 400 m of records; sweep area capped at 2 km².
- EPA results are paginated; sources with more than 1000 records are marked partial.
- Person-named EPA records and residences flagged in the address are withheld; businesses with "home" in the name are no longer hidden.
- CSV export escapes formula-like cells.
- The Caretaker words gas works as "may have left", ends with the exact disclaimer, and says "could not be read / checked" instead of a false all-clear.
- Stale address searches no longer overwrite newer ones; aborted panel fetches no longer update the page.

### Added

- F12 Night Shift for Kiro Crew: a work ledger (`crew/ledger.json`, pure logic in `src/core/ledger.ts`), worker commands (`npm run night-shift -- run <city_index|read_sheets|epa_recheck>`) with validator checks, conductor instructions, a watch list, and `crew/install.sh` to register the weekly EPA recheck and nightly coverage jobs with `kirocrew cron`.

- F8 Ghost Lens and F9 VR walk: one three.js + WebXR scene of the shown edition's buildings. AR (Chrome on ARCore Android) places them from GPS and compass with manual rotate/offset alignment; VR (Quest browser) has teleport, fog, a lantern and a captioned generated ambient sound. Without WebXR, AR falls back to the F6 3D map and VR to an on-screen 3D preview.

- F10 The Caretaker: a spoken tour built only from the evidence on screen (editions, confident hazard readings, EPA records, score, disclaimer), captions always shown, browser speech with Stop. Amazon Polly voice waits for AWS credentials.

- F7 area sweep: schools, kindergartens, daycares, playgrounds and parks from OpenStreetMap in the map view (up to 2 km², 40 places), each scored from the old maps and EPA records, ranked, shown as a heat map, exported as CSV with sources and the disclaimer, or printed to PDF. `GET /api/v1/sweep` and MCP `sweep(bbox)`.

- F6 3D ghost buildings: F3 footprints of the shown edition extruded on today's map (stories x 3.5 m, Sanborn material colours), hazards glow and pulse (not under reduced motion), click for the evidence card, fly-through. Disabled with a reason when there is no map reading.

- F11 public API and MCP: `GET /api/v1/score` (server-side Haunting Score with reasons and disclaimer), per-client token-bucket rate limits on every `/api/v1` route (429 with `Retry-After`), and the `ghostlot-mcp` stdio server (`sheets_for`, `history_at`, `haunting_score`) in `mcp/`, with a handshake test in CI. `sweep` follows with F7.

- F4 EPA cross-check: UST Finder facilities and leaking tanks, RCRAInfo, ACRES and SEMS within 250 m, each with its official link; UST data labelled as a 2018-2021 snapshot; per-source "unavailable" labels; placeholder coordinates flagged and kept off the map and out of matching; private-residence names withheld; matches within 60 m boost the score; map pins. `GET /api/v1/epa`.

- F5 Haunting Score: 0-100 with calm / uneasy / haunted / cursed, every factor listed, disclaimer in the card, next steps. Pure scoring in `src/core/score.ts` with fast-check properties (monotonic, bounded, distance, uncertain items, order-independent). No score is shown when there is no map reading.

- F3 map reading: LoC IIIF crop around the lot for each covering sheet, Claude on Amazon Bedrock (Converse) with the Sanborn legend prompt and a zod schema (retry once), legend classifier for hazard categories, uncertain items (confidence < 0.6) flagged, evidence crop for every use, file cache per sheet/crop/prompt/model. `GET /api/v1/history`. Without Bedrock configured, shows the real crops and makes no claims.

- F2 old-map overlay: OldInsuranceMaps tiles over the basemap for every pre-1931 sheet within 300 m, edition time slider with 400 ms crossfade, opacity control, swipe compare (keyboard and pointer), mild sepia tint (toggle), fog transition (off under reduced motion), estimated alignment error from OIM control points, source links per sheet. `overlaySheets` in `GET /api/v1/sheets`.

- F1 address search: Census Geocoder lookup, MapLibre map with OpenFreeMap basemap, list of pre-1931 editions covering the lot, "No ghosts on record here (yet)" state with a link to the nearest covered area. `GET /api/v1/sheets`.
- Columbus, OH sheet index (143 georeferenced sheets, 1891, 1921, 1922) built from OldInsuranceMaps.net public map pages by `scripts/build-sheet-index.mjs`.
- Project foundation: Next.js, TypeScript, Tailwind, ESLint, Prettier, Vitest + fast-check, Playwright + axe, CI.
- `.kiro/` steering, hooks, custom agents and MCP configuration.
- Docs: feature spec, plan, verified data sources, Kiro log.
