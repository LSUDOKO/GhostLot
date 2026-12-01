# GhostLot — "What lies beneath your address"

Kiroween 2026 · Category: **Resurrection** · Also target: Best Startup, Best Kiro Crew App, Best Demo, Blog, Social (and Student if eligible).

**One line:** Type a US address and travel back 100 years. GhostLot shows the Library of Congress fire-insurance (Sanborn) map of that block, reads what businesses stood there (gas tanks, dry cleaners, auto repair, paint works), cross-checks EPA records, and gives a **Haunting Score**: could old chemicals still be in the ground under your home, school, or playground?

**Problem / audience:** Phase I Environmental Site Assessments (ASTM E1527-21) use fire-insurance maps to find past polluting uses. Consultants pay for this history; homebuyers, renters, parents, community groups and small-city planners get nothing free.

> Use this file as the input when you ask Kiro to create specs: one Kiro spec per feature below (F1–F12). Build in the order at the bottom.

---

## 0. Architecture (shared by all features)

| Layer              | Choice                                                                                                                                                      |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend           | Next.js (App Router) + TypeScript + Tailwind                                                                                                                |
| 2D map             | MapLibre GL JS (modern basemap: OpenStreetMap / OpenFreeMap tiles)                                                                                          |
| Old-map overlay    | Georeferenced Sanborn tiles from **mapsnap** or **OldInsuranceMaps.net** (**verify on day 1 which one exposes usable XYZ / COG tile URLs and its license**) |
| Source images      | Library of Congress Sanborn collection (loc.gov JSON API + IIIF images). **Only pre-1931 sheets** (US public domain)                                        |
| 3D / AR / VR       | React Three Fiber + three.js + WebXR (`@react-three/xr`)                                                                                                    |
| Vision AI          | Claude on **Amazon Bedrock** (sponsor is AWS) reading map-sheet crops                                                                                       |
| Environmental data | EPA Envirofacts Data Service API + EPA UST Finder / state LUST data (**verify exact datasets and endpoints**)                                               |
| Geocoding          | US Census Geocoder (free) or Nominatim                                                                                                                      |
| Storage / cache    | SQLite or Postgres + PostGIS (Supabase / Neon / RDS)                                                                                                        |
| Deploy             | AWS Amplify (or Vercel) — must be a public working URL                                                                                                      |
| MCP                | Custom `ghostlot-mcp` server (TypeScript MCP SDK)                                                                                                           |
| Tests              | Vitest + **fast-check** (property-based testing) + Playwright (end-to-end)                                                                                  |

### Core data model

```ts
type HistoricSheet = {
  id: string; // LoC resource id
  city: string;
  state: string;
  year: number; // edition year (must be <= 1930)
  imageUrl: string; // IIIF image
  tileUrl?: string; // georeferenced tile template
  bounds: [number, number, number, number]; // [west, south, east, north] lon/lat
  controlPoints?: { px: [number, number]; geo: [number, number] }[];
};

type HistoricUse = {
  sheetId: string;
  year: number;
  label: string; // raw text read from map, e.g. "GASOLINE TANK"
  category: HazardCategory;
  footprint: GeoJSON.Polygon;
  material?: "brick" | "frame" | "stone" | "iron" | "unknown"; // pink / yellow / blue / grey
  stories?: number;
  confidence: number; // 0..1
  evidenceCropUrl: string; // the exact map crop shown as proof
};

type HazardCategory =
  | "fuel_storage"
  | "gas_station"
  | "auto_repair"
  | "dry_cleaning"
  | "paint_varnish"
  | "chemical_works"
  | "foundry_metal"
  | "tannery"
  | "manufactured_gas_plant"
  | "printing"
  | "rail_yard"
  | "none";

type EpaRecord = {
  id: string;
  program: string;
  name: string;
  status: string;
  lat: number;
  lon: number;
  url: string;
};

type HauntingScore = {
  score: number;
  level: "calm" | "uneasy" | "haunted" | "cursed";
  reasons: Reason[];
};
```

---

## F1. Address search → "Travel back"

**Goal:** Any US address → map centered on that lot, with the available historic years listed.

**User story:** As a homebuyer, I type my address and immediately see whether historic maps exist for my block.

**Behavior**

- Search box with autocomplete → geocode → fly the map to the lot.
- Query which Sanborn sheets cover that point and list the edition years (e.g. 1886 · 1905 · 1922).
- If there is no coverage: show a friendly "No ghosts on record here (yet)" state and the nearest covered area.

**Acceptance criteria (EARS style for Kiro)**

- WHEN the user submits a valid address THE SYSTEM SHALL center the map on the geocoded point within 2 seconds.
- WHEN no sheet covers the point THE SYSTEM SHALL show the no-coverage state with a link to the nearest covered area.
- THE SYSTEM SHALL only list sheets with edition year ≤ 1930.

**Property tests (fast-check)**

- Address normalization is idempotent: `norm(norm(a)) === norm(a)`.
- A point returned as "covered" always lies inside the sheet's bounds.

---

## F2. Old-map overlay + time slider

**Goal:** The real 1905 map fades in over today's map, and a slider moves through every edition.

**Behavior**

- Raster layer of georeferenced sheet tiles over the modern basemap.
- Slider snaps to the available years; crossfade between editions (about 400 ms).
- Opacity knob, plus a "swipe" compare mode (drag a vertical line: left = today, right = 1905).
- Sepia / fog shader on the transition (the spooky signature).

**Acceptance criteria**

- WHEN the user moves the slider THE SYSTEM SHALL show the sheet for the selected year within 1 second.
- THE SYSTEM SHALL keep the old map aligned to modern streets within the georeferencing error shown in the UI.

**Property tests**

- Pixel → geo → pixel round-trip error < 1 px for every control-point transform.
- Slider value always maps to an existing edition year.

---

## F3. AI "Medium" — reading the map

**Goal:** Turn map ink into structured history: what each building was used for.

**Behavior**

- Crop the sheet around the lot (lot plus about 1 block).
- Send the crop to Claude on Bedrock with a strict JSON schema: labels, use category, material color, stories, bounding boxes.
- Steering knowledge (Sanborn legend): pink = brick, yellow = frame/wood, blue = stone, grey = iron; abbreviations (e.g. "D" = dwelling, "S" = store, "Gaso." / "Gasoline", "Auto Repg", "Dyeing & Cleaning", "Fil. Sta.").
- Every result keeps `evidenceCropUrl` and `confidence`.
- Cache results per sheet + bbox (never re-pay for the same crop).

**Acceptance criteria**

- THE SYSTEM SHALL show, for every detected use, the exact map crop it came from.
- IF confidence < 0.6 THEN THE SYSTEM SHALL mark the item "uncertain" and exclude it from the score.
- THE SYSTEM SHALL reject model output that fails the JSON schema and retry once.

**Property tests**

- The label → category classifier is total (every string maps to some category, including `none`).
- Bounding boxes from the model, after clamping, always lie inside the crop.

---

## F4. EPA cross-check

**Goal:** Connect the historic "ghosts" to present-day federal and state records.

**Behavior**

- Query EPA data within a radius (default 250 m) of the lot: facility registry, underground storage tanks / leaking tanks, cleanup sites (**verify exact datasets**).
- Match by distance plus name similarity ("Miller Garage" 1922 ↔ "MILLER AUTO" UST record).
- Show each EPA record as a pin with a link to its official source page.

**Acceptance criteria**

- THE SYSTEM SHALL show the source and link for every EPA record.
- WHEN the EPA API fails THE SYSTEM SHALL still show historic results and label the EPA part "unavailable".

**Property tests**

- Distance function: symmetric, non-negative, zero only for identical points.
- Records returned are always within the requested radius.

---

## F5. Haunting Score

**Goal:** One clear, explainable number from 0–100 with four levels: Calm · Uneasy · Haunted · Cursed.

**Inputs:** hazard category weight × proximity × years of use × confidence, plus a boost when an EPA record matches.

**Behavior**

- Score card with level, a ghost icon, and **every reason listed** ("Gasoline tank 40 m away, 1905–1922, confidence 0.9, EPA leaking-tank record nearby").
- Mandatory disclaimer: "Screening tool, not a Phase I ESA or legal advice. Talk to a professional."
- Next steps: what to ask a seller, how to order a soil test, links to the state environmental agency.

**Acceptance criteria**

- THE SYSTEM SHALL list every factor that contributes to the score.
- THE SYSTEM SHALL always show the disclaimer next to the score.

**Property tests (strong PBT story for the write-up)**

- Monotonic: adding a hazard never lowers the score.
- Bounded: score is always within 0..100.
- Distance: moving a hazard farther away never raises the score.
- Uncertain items (confidence < 0.6) never change the score.
- Order-independent: shuffling the input hazards gives the same score.

---

## F6. 3D Ghost Buildings

**Goal:** Rebuild the lost block in 3D: translucent, glowing "ghost" buildings on today's map.

**Behavior**

- Extrude footprints from F3: height = stories × ~3.5 m, color = material.
- Hazard buildings glow (red / orange) and pulse slowly; others are pale ghost-white.
- Click a building → card with label, year, evidence crop.
- Fly-through camera path for the demo video.

**Research basis:** PLOS One (2023) built building-level 3D models of historic neighborhoods from Sanborn maps with machine learning.

**Acceptance criteria**

- THE SYSTEM SHALL render the block at ≥ 30 fps on a mid-range laptop.
- WHEN a ghost building is clicked THE SYSTEM SHALL show its evidence card.

**Property tests**

- Extruded height is always > 0 and proportional to the stories count.
- Generated polygons are closed and non-self-intersecting.

---

## F7. Area Sweep — "Haunted schools & playgrounds"

**Goal:** The biggest-impact feature. Scan a whole neighborhood and flag sensitive places (schools, playgrounds, daycares, parks) that sit on or near past polluting uses.

**Behavior**

- Draw a box or pick a ZIP → batch-process the covered sheets (cached).
- Sensitive places from OpenStreetMap (`amenity=school|kindergarten`, `leisure=playground|park`).
- Ranked list plus a heat map; export CSV / PDF for community groups and journalists.

**Acceptance criteria**

- THE SYSTEM SHALL rank sensitive places by Haunting Score.
- THE SYSTEM SHALL let the user export the results with sources.

**Property tests**

- Sweep results for an area equal the union of results for its sub-areas (no lost or duplicated lots).

---

## F8. Phone AR — "Ghost Lens"

**Goal:** Stand on a real street, hold up a phone, and see the 1905 buildings as ghosts in the camera view.

**Behavior**

- WebXR immersive-ar on Android Chrome (iOS: a fallback 3D view, since WebXR AR support on iOS Safari is limited — **verify current status**).
- Use GPS + compass to place the F6 models; a **manual "nudge to align" control** (phone GPS/compass drift several metres).
- Tap a ghost → evidence card.

**Acceptance criteria**

- IF the device does not support WebXR AR THEN THE SYSTEM SHALL fall back to the 3D view (F6) without errors.
- THE SYSTEM SHALL let the user manually adjust alignment (rotate / offset).

---

## F9. VR "Walk 1905" mode

**Goal:** Walk the historic block in a headset (Quest browser) using the same 3D scene.

**Behavior**

- WebXR immersive-vr; teleport movement; fog, lantern light, ambient sound.
- Same scene graph as F6 (no separate app).

**Note:** Mostly a video moment. Build it after the core is polished.

---

## F10. Spoken guide ("The Caretaker")

**Goal:** A spooky-but-informative narrated tour: "In 1912 this was Miller's Dyeing & Cleaning. Dry cleaners of that era used solvents that can persist in soil…"

**Behavior**

- Short script generated from F3/F4/F5 results (only facts from the evidence, no invented history).
- Text-to-speech (Amazon Polly fits the AWS story); captions always on (accessibility).

**Acceptance criteria**

- THE SYSTEM SHALL only narrate facts that exist in the evidence data.

---

## F11. `ghostlot-mcp` server + public API

**Goal:** Let Kiro (and any AI agent) ask "what used to be here?". This is a strong MCP section for the write-up and supports the startup angle.

**Tools**

- `history_at(lat, lon, radius_m?)` → historic uses with evidence URLs
- `haunting_score(address)` → score + reasons
- `sweep(bbox)` → ranked sensitive places
- `sheets_for(lat, lon)` → editions available

**Also:** the same functions as a REST API (`/api/v1/...`), with rate limiting.

**Kiro use:** during development, Kiro calls `ghostlot-mcp` from chat to check results (show this in the video).

---

## F12. Kiro Crew "Night Shift" bots

**Goal:** Background agents expand coverage and keep data fresh. This is your Best Kiro Crew App story.

**Behavior**

- Scheduled bot: pick the next city → run F3 extraction over its sheets in parallel subagents → validate → store.
- Scheduled bot: re-check EPA data weekly and flag new matches.
- Conductor mode: a conductor dispatches "reader", "validator", and "EPA matcher" workers through a work ledger.

---

## Optional extras (only after F1–F8 are polished)

- **Community memories:** residents add stories / photos / corrections to a lot (moderated).
- **"Who lived in my house":** link to old city directories / census (the possible Skeleton Crew second app).
- **Share card:** auto-generated image "My block in 1905 → Haunting Score: Uneasy" for social posts.

---

## Kiro setup (`.kiro/` — must be committed; never gitignore it)

```
.kiro/
  steering/
    product.md        # mission, audience, disclaimer rules, tone (spooky but factual)
    tech.md           # stack, libraries, coding rules, testing rules (fast-check required for core logic)
    structure.md      # folder layout
    sanborn-legend.md # colors, symbols, abbreviations, hazard taxonomy (fileMatch: **/extract/**)
    data-ethics.md    # pre-1931 only, cite sources, never claim contamination as fact
  specs/
    f01-address-search/  {requirements.md, design.md, tasks.md}
    f02-time-slider/ ... f12-crew-bots/
  hooks/
    pbt-on-save         # on save of src/core/** → run fast-check property tests
    schema-guard        # on change to the extraction prompt → re-run golden-sample tests
    mcp-docs-sync       # on change to the MCP tool code → regenerate tool docs in README
    a11y-check          # on save of UI components → run axe accessibility checks
  settings/mcp.json     # ghostlot-mcp + docs/fetch MCP servers used while building
```

**Kiro write-up checklist (judges score this):** IDE vs CLI vs Crew differences · custom agents · each hook and what it caught · how specs were structured (EARS) vs vibe coding · steering strategy (the legend file made the biggest difference) · MCP (ghostlot-mcp) · PBT bugs caught (keep a log of real failures!) · powers used.

---

## Build order

1. F1 Address search → F2 overlay + slider (the "wow" first)
2. F3 AI reading → F5 Haunting Score → F4 EPA cross-check
3. F11 MCP server (use it inside Kiro from here on)
4. F6 3D ghost buildings
5. F7 Area sweep
6. F8 Phone AR → F10 voice guide → F9 VR
7. F12 Crew bots
8. Polish, README + OSS license (MIT), deploy, video, write-up, blog, social post (`#KiroweenHackathon26` at the start)

## 3-minute demo outline

| Time      | Shot                                                                                           |
| --------- | ---------------------------------------------------------------------------------------------- |
| 0:00–0:20 | Hook: "Your house has a past. Some of it is still in the ground." Real address typed           |
| 0:20–0:50 | Fog transition to 1905; slider through editions                                                |
| 0:50–1:20 | AI reads "GASOLINE TANK, 1922": evidence crop; EPA record appears; Haunting Score with reasons |
| 1:20–1:45 | 3D ghost block fly-through → phone AR on a real street                                         |
| 1:45–2:10 | Area sweep: "3 schools in this neighborhood sit on old gas stations"                           |
| 2:10–2:45 | Kiro: spec → hook catching a PBT bug → MCP call from chat → Crew bots processing a city        |
| 2:45–3:00 | Who it's for, disclaimer, URL, call to action                                                  |

## Risks to check on day 1

1. **Tiles:** confirm a georeferenced Sanborn tile source you are allowed to use (mapsnap or OldInsuranceMaps.net), then pick a city with dense pre-1931 coverage.
2. **EPA datasets:** confirm the exact EPA endpoints / downloads for tanks and cleanup sites.
3. **AI cost:** cache every crop result; process only covered sheets.
4. **Liability:** disclaimer everywhere; always show evidence; never state contamination as fact.
5. **Copyright:** pre-1931 sheets only; no copyrighted music in the video.
