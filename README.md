<p align="center">
  <img src="docs/brand/logo.png" width="140" alt="GhostLot logo: a ghost made of an old Sanborn map, hovering over the gold dashed line of a lot">
</p>

<h1 align="center">GhostLot</h1>

**What lies beneath your address.** A family buying a house, a parent choosing a school or a planner looking at a vacant lot cannot easily see that a gas station or dry cleaner stood there in 1910. The professional check, a Phase I site assessment, costs about $1,800–$5,000. GhostLot does a free first screen: type a US address and it brings back the Library of Congress Sanborn fire-insurance maps of that lot (published 1930 or earlier). An AI vision model reads the old labels and shows the map crop behind every claim. GhostLot then cross-checks EPA records and gives a **Haunting Score**.

<p align="center">
  <img src="docs/brand/banner.png" alt="GhostLot banner: What stood on this lot before? Sanborn fire-insurance maps read by AI, cross-checked with EPA records, walkable in VR.">
</p>

[![CI](https://github.com/LSUDOKO/GhostLot/actions/workflows/ci.yml/badge.svg)](https://github.com/LSUDOKO/GhostLot/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Kiroween 2026](https://img.shields.io/badge/Kiroween-2026-orange)
![Category: Resurrection](https://img.shields.io/badge/category-Resurrection-purple)

> **Screening tool, not a Phase I ESA or legal advice. Talk to a professional.**

Live demo: **https://ghostlot-nu.vercel.app** · VR time machine: **https://ghostlot-nu.vercel.app/vr** · Judges' guide (every claim with its code and a check): **[JUDGES.md](JUDGES.md)**

## The problem

- There are more than 450,000 brownfields in the United States: properties whose reuse may be complicated by contamination ([EPA](https://www.epa.gov/sites/default/files/2018-04/documents/brownfields_cwsrf_factsheet_final.pdf)).
- The standard check before buying, ASTM E1527-21 Phase I, lists historical fire-insurance maps, commonly Sanborn maps, as a key source for past use ([summary of the standard](https://envicongroup.com/blog/astm-e1527-21-data-sources-2026-sanborns-aerials-city-directories-and-why-four-records-cannot-carry-a-phase-i)).
- A Phase I on a standard commercial property costs about $1,800–$5,000 and takes 2–4 weeks ([2026 price ranges](https://www.compyleenvironmental.com/resources/phase-1-esa-cost)). That is a lot to spend just to learn whether a lot deserves a closer look, so homebuyers, renters, parents, community groups and small-city planners need a cheaper first screen.
- The maps themselves are public domain and scanned by the Library of Congress, and OldInsuranceMaps.net has georeferenced thousands of sheets. They are still hard to find and read: a 1910 sheet uses a colour and label code few people know.

**Resurrection.** GhostLot brings those dead paper maps back as live data. It puts the old sheet over today's street, reads its labels, scores the lot, and rebuilds the block in 3D so you can walk it in VR.

## See it working

All recorded from the live site with [`scripts/record-demo.mjs`](scripts/record-demo.mjs): real maps, real data, nothing mocked. The 3D cities are rebuilt from the Sanborn map colours; footprints and materials come from the map, heights, windows and lamps are estimates.

### VR in Meta's Quest 3 emulator

Opened with `?emulate=quest3` (Meta's Immersive Web Emulator). Enter VR, look around, walk with the left stick, snap-turn with the right. The floating panel has a keyboard for typing a city or address inside the headset. New Orleans as the 1908 Sanborn maps drew it:

![Walking 1908 New Orleans in the Quest 3 emulator](docs/media/vr-quest3.gif)

| In the headset: the time machine panel                                               | Desktop: New Orleans 1908 from above                                                |
| ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| ![Quest 3 emulator, in VR with the keyboard panel](docs/media/vr-quest3-headset.jpg) | ![New Orleans 1908 rebuilt, bird's-eye view](docs/media/vr-desktop-new-orleans.jpg) |

### Street level in the browser

Washington, D.C. in 1916: brick rows and wooden houses from the map colours.

![Street level in 1916 Washington, D.C.](docs/media/vr-street.gif)

| Washington 1916 from above                                       | Street level                                                     |
| ---------------------------------------------------------------- | ---------------------------------------------------------------- |
| ![Washington 1916 rebuilt](docs/media/vr-desktop-washington.jpg) | ![Street level, Washington 1916](docs/media/vr-street-level.jpg) |

### Website

Type an address, travel back: the old Sanborn sheets over today's map, an edition slider, the Haunting Score and its evidence.

![Searching 1 S High St, Columbus, and sliding through the 1891 and 1921 maps](docs/media/website.gif)

| Landing                                         | The 1921 map over today's streets                                    |
| ----------------------------------------------- | -------------------------------------------------------------------- |
| ![Landing page](docs/media/website-landing.jpg) | ![1921 Sanborn sheets over Columbus](docs/media/website-old-map.jpg) |

### Phone

The same search on an iPhone-sized screen, then the VR page.

| Search on a phone                     | Results                                          | VR page on a phone                          |
| ------------------------------------- | ------------------------------------------------ | ------------------------------------------- |
| ![Mobile flow](docs/media/mobile.gif) | ![Mobile results](docs/media/mobile-results.jpg) | ![Mobile VR page](docs/media/mobile-vr.jpg) |

Regenerate: run the site, then `node scripts/record-demo.mjs <url>` and `scripts/demo-gifs.sh` (needs `ffmpeg`).

## What is new

- **Evidence first.** Every label the model reads comes with the crop of the old sheet it came from (`src/lib/history-service.ts`). When the model's answer fails the schema, the sheet is shown as not read instead of being scored.
- **3D from map colours.** Sanborn maps colour-code materials (pink brick, yellow frame, blue stone, brown fireproof). GhostLot turns those colours into footprints and rebuilds the block (`src/core/reconstruct.ts`). Footprints and materials come from the map; heights, windows and lamps are estimates.
- **Walk it in VR.** `/vr` works on screen, in a Meta Quest browser, and in Meta's Quest 3 emulator (`?emulate=quest3`).
- **An API and MCP server.** Other tools, Kiro included, can ask "what stood here?" through `ghostlot-mcp`.

## Status

Built: F1 address search, F2 old-map overlay and time slider, F3 map reading, F4 EPA cross-check, F5 Haunting Score, F6 3D ghost buildings, F7 area sweep, F8 phone AR, F9 VR walk, F10 spoken guide, F11 API and MCP server, F12 Kiro Crew Night Shift ([`crew/`](crew)). Specs: [`.kiro/specs/`](.kiro/specs).

Deployed on Vercel (functions in `iad1`), with model readings cached in a private Vercel Blob store. Secrets live in Doppler and Vercel, never in the repo. AWS access goes through an IAM user limited to `bedrock:InvokeModel` and `polly:SynthesizeSpeech`. F10 speaks with Amazon Polly and falls back to the browser's voice. F3 reads map crops with a vision model on Groq (`qwen/qwen3.8-27b`, set by `GROQ_API_KEY`), or Claude on Amazon Bedrock when no Groq key is set; with neither, GhostLot shows the real map crops and makes no claims or scores.

F8 and F9 are tested in their desktop fallbacks; on-device checks need an ARCore phone and a WebXR headset. F12's schedules are registered on the Crew machine with `crew/install.sh`. Order and plan: [docs/PLAN.md](docs/PLAN.md); full spec: [docs/FEATURES.md](docs/FEATURES.md).

## Architecture

```mermaid
flowchart LR
  U[Browser: Next.js + MapLibre + R3F] -->|address| G[US Census Geocoder]
  U --> API[/api/v1/]
  API --> OIM[OldInsuranceMaps tiles]
  API --> LOC[LoC IIIF crops]
  API --> AI[Vision model: Groq qwen3.8-27b, Bedrock fallback]
  API --> EPA[EPA FRS + UST Finder]
  API --> OSM[Overpass / OpenStreetMap]
  MCP[ghostlot-mcp] --> API
```

## Data sources and licenses

| Data                      | Source                              | License                                                         |
| ------------------------- | ----------------------------------- | --------------------------------------------------------------- |
| Sanborn sheets            | Library of Congress (IIIF)          | Public domain. GhostLot uses only editions from 1930 or earlier |
| Georeferenced tiles       | OldInsuranceMaps.net                | Attribution "OldInsuranceMaps; LOC". No accuracy guarantee      |
| Geocoding                 | US Census Geocoder                  | US government data                                              |
| Facilities, cleanup sites | EPA FRS                             | US government data                                              |
| Tanks                     | EPA UST Finder (2018-2021 snapshot) | US government data                                              |
| Schools, parks            | OpenStreetMap                       | ODbL                                                            |

Verified details and caveats: [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md).

## Setup

Requires Node.js 22 or newer.

```bash
git clone https://github.com/LSUDOKO/GhostLot.git
cd GhostLot
npm install
cp .env.example .env.local   # fill in values as features need them
npm run dev                  # http://localhost:3000
```

Checks: `npm run lint`, `npm run typecheck`, `npm test`, `npm run e2e` (first run: `npx playwright install chromium`), `npm run build`.

## API and MCP

REST endpoints under `/api/v1` (rate-limited per client): `sheets`, `history`, `epa`, `score`, `sweep`. The `ghostlot-mcp` server in [`mcp/`](mcp) exposes `sheets_for`, `history_at`, `haunting_score` and `sweep` to Kiro and other MCP clients. Tool reference and setup: [docs/MCP_TOOLS.md](docs/MCP_TOOLS.md).

## Built with Kiro

Everything Kiro used is in [`.kiro/`](.kiro), and what happened is logged in [docs/KIRO_LOG.md](docs/KIRO_LOG.md):

- **Steering (7 files):** product, tech, structure, testing, git workflow, data ethics (public-domain maps only, "may" wording, a disclaimer next to every score) and the Sanborn legend (`.kiro/steering/`).
- **Specs (12):** one per feature, F1–F12, each with EARS requirements, a design and tasks; correctness properties are written into the requirements (or the design, for F1 and F2) and became fast-check tests (`.kiro/specs/`). The later additions, the city rebuild in the time machine, the 20 extra cities and the Groq model, were built without new specs.
- **Hooks (5, configured):** run property tests when core logic is saved, re-run golden extraction tests when the prompt or schema changes, check accessibility when UI changes, regenerate MCP docs, and update the Kiro log when a task completes (`.kiro/hooks/`). KIRO_LOG does not yet record one firing.
- **Custom agents (5, configured):** spec writer, PBT engineer, data verifier, UI polisher, PR reviewer (`.kiro/agents/`).
- **MCP (configured):** workspace servers in `.kiro/settings/mcp.json`, and GhostLot's own `ghostlot-mcp` server (`mcp/`). KIRO_LOG does not yet record Kiro calling them.
- **Property-based tests:** 73 fast-check properties. The bugs they caught are logged with their counterexamples in KIRO_LOG.
- **Kiro Crew:** "Night Shift" bots recheck EPA records and build city indexes (`crew/`).

## Built during Kiroween

The repo started on 2026-12-01 with only a LICENSE file; there was no code from before the event. Every feature was built between 2026-12-01 and 2026-12-04 in 22 merged pull requests ([history](https://github.com/LSUDOKO/GhostLot/pulls?q=is%3Apr+is%3Amerged)).

## Not done yet

- No outside users or feedback yet.
- AR and VR are tested in emulators and desktop fallbacks, not on a real phone or headset.
- On Groq's free tier the model can loop on dense 1891 sheets and hit its token cap; those sheets show as not read.
- Kiro Crew schedules are installed per machine (`crew/install.sh`), so they are not always running.
- The Haunting Score counts hazards read from the maps. EPA records raise a hazard the maps already show but do not create a score on their own, so a lot can read "Calm" with EPA records listed beside it. When only some sheets are read, the score covers those and says so (for example "1 of 2 sheets").
- The vision model reads labels well but places them loosely, so each claim links the whole map crop it was read from (about 100 m across), and its distance from the lot is approximate.
- The Groq model in production has not yet been scored against a golden set of hand-labelled crops (F3 task 7).

## Brand

Logo, banner, palette and type: [docs/brand/BRAND.md](docs/brand/BRAND.md). Drawn in code with the anidoodle engine; the source is in `docs/brand/source/`.

## License

[MIT](LICENSE). Map data keeps its own terms, listed above.
