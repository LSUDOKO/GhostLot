# GhostLot plan

## Architecture

```mermaid
flowchart LR
  U[Browser: Next.js + MapLibre + R3F] -->|address| G[US Census Geocoder]
  U -->|point| API[/api/v1 route handlers/]
  API --> OIM[OIM TileJSON + catalogue]
  API --> LOC[LoC IIIF crops]
  API --> BR[Claude on Amazon Bedrock]
  API --> EPA[EPA FRS + UST Finder]
  API --> OSM[Overpass: schools, parks]
  API --> DB[(Postgres + PostGIS cache)]
  MCP[ghostlot-mcp] --> API
  CREW[Kiro Crew bots] --> API
```

Core rule: `src/core` is pure (scoring, geometry, classification, normalization) and carries the fast-check properties. `src/lib` holds the network adapters. Everything from upstream and from the model is validated with zod.

## Feature order

F1, F2, F3, F5, F4, F11, F6, F7, F8, F10, F9, F12. Milestones: MVP = F1-F5, Wow = F6-F8 + F11, Extra = F9, F10, F12, Launch = deploy, video, write-up.

## Launch city

Recommendation: **Columbus, Ohio**. OIM lists editions 1887, 1891, 1901, 1921, 1922, 1930 (and later ones we must exclude). The 1921, 1922 and 1930 editions fall in the early gas-station and auto-repair era, which is what the Haunting Score finds. OSU Libraries georeferenced it, so there are many sheets.
Backup: **Richmond, Virginia** (1886, 1889, 1895, 1905, 1908, 1919, 1924, 1925 pre-1931).
Caveat: the year lists come from OIM's viewer page, not from a per-sheet coverage check. We must check that the mosaics for the target neighbourhoods are fully georeferenced before committing.
Avoid New Orleans for the demo: its editions after 1908 jump to 1937, which is out of scope.

## Findings that change the spec

1. The LoC JSON API blocks server-side requests with a Cloudflare challenge. We take sheet identity from OIM and fetch crops from `tile.loc.gov` IIIF, which works. If we need the LoC API, ask LoC for access.
2. OIM's catalogue API needs a key. Without it we can only use per-volume TileJSON URLs that we already know. A key is needed for F1's "which sheets cover this point" query. Fallback: build our own index of mosaic bounds for the launch city from TileJSON (`bounds`), which is public.
3. EPA tank data (UST Finder) is a 2018-2021 snapshot and not live. The UI must say so. Envirofacts has no usable tank table.
4. AR works on Android Chrome only. iOS falls back to the 3D view.
5. OIM warns its georeferencing may be inaccurate. F2's alignment error display is a requirement, not a nicety.

## Risks

| Risk                                                       | Mitigation                                                                                 |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| OIM tile URLs change when a layer is re-georeferenced      | Store the TileJSON URL, resolve the XYZ URL at request time                                |
| OIM or LoC rate limits / outages                           | Cache crops and tiles metadata; user-agent with contact; back off                          |
| Vision model misreads labels                               | Strict schema, retry once, `confidence < 0.6` excluded from the score, golden-sample tests |
| Cost of model calls                                        | Cache per sheet + bbox; process only covered sheets                                        |
| Liability                                                  | Disclaimer beside every score; evidence crop for every claim; wording "may" never "is"     |
| Georeferencing error shifts a footprint onto the wrong lot | Show error radius; treat proximity as a range                                              |

## What I need from you

See the end of the PR #1 report. Short list: Bedrock model access and AWS credentials, a GitHub token for MCP, an OIM API key request, the launch city, the name decision, the deploy target, and the Kiro co-author email.
