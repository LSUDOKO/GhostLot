# GhostLot

**What lies beneath your address.** Type a US address, travel back 100 years, and see what stood on that lot. GhostLot reads Library of Congress Sanborn fire-insurance maps (published 1930 or earlier), flags past gas tanks, dry cleaners and paint works, cross-checks EPA records, and gives a **Haunting Score**.

[![CI](https://github.com/LSUDOKO/GhostLot/actions/workflows/ci.yml/badge.svg)](https://github.com/LSUDOKO/GhostLot/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Kiroween 2026](https://img.shields.io/badge/Kiroween-2026-orange)
![Category: Resurrection](https://img.shields.io/badge/category-Resurrection-purple)

> **Screening tool, not a Phase I ESA or legal advice. Talk to a professional.**

Live demo: **https://ghostlot-nu.vercel.app** · VR time machine: **https://ghostlot-nu.vercel.app/vr**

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

## Problem

Phase I Environmental Site Assessments (ASTM E1527-21) use fire-insurance maps to find past polluting uses. Consultants pay for that history. Homebuyers, renters, parents, community groups and small-city planners get nothing free. GhostLot gives them a first screen, with the evidence shown.

## Status

Built: F1 address search, F2 old-map overlay and time slider, F3 map reading, F4 EPA cross-check, F5 Haunting Score, F6 3D ghost buildings, F7 area sweep, F8 phone AR, F9 VR walk, F10 spoken guide, F11 API and MCP server, F12 Kiro Crew Night Shift ([`crew/`](crew)). Specs: [`.kiro/specs/`](.kiro/specs).

Deployed on Vercel (functions in `iad1`), model readings cached in a private Vercel Blob store, AWS access through an IAM user limited to `bedrock:InvokeModel` and `polly:SynthesizeSpeech` (secrets in Doppler and Vercel, never in the repo). F10 speaks with Amazon Polly and falls back to the browser's voice. F3 reads map crops with a vision model on Groq (`qwen/qwen3.8-27b`, set by `GROQ_API_KEY`), or Claude on Amazon Bedrock when no Groq key is set; with neither, GhostLot shows the real map crops and makes no claims or scores.

F8 and F9 are tested in their desktop fallbacks; on-device checks need an ARCore phone and a WebXR headset. F12's schedules are registered on the Crew machine with `crew/install.sh`. Order and plan: [docs/PLAN.md](docs/PLAN.md); full spec: [docs/FEATURES.md](docs/FEATURES.md).

## Architecture

```mermaid
flowchart LR
  U[Browser: Next.js + MapLibre + R3F] -->|address| G[US Census Geocoder]
  U --> API[/api/v1/]
  API --> OIM[OldInsuranceMaps tiles]
  API --> LOC[LoC IIIF crops]
  API --> BR[Claude on Amazon Bedrock]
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

Steering, specs, hooks, custom agents and MCP servers live in [`.kiro/`](.kiro). Notes on how each was used: [docs/KIRO_LOG.md](docs/KIRO_LOG.md).

## License

[MIT](LICENSE). Map data keeps its own terms, listed above.
