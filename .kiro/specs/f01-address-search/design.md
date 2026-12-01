# F1 Address search: design

## Data flow

```mermaid
sequenceDiagram
  participant B as Browser (AddressSearch, MapView)
  participant A as GET /api/v1/sheets?address=
  participant G as US Census Geocoder
  participant I as Sheet index (src/lib/data/columbus-oh.sheets.json)
  B->>A: address
  A->>A: normalizeAddress, zod
  A->>G: onelineaddress
  G-->>A: matches (zod-validated)
  A->>I: sheetsCovering(point)
  A-->>B: { point, matchedAddress, editions[], sheets[], nearest? }
  B->>B: flyTo(point), list years or no-coverage state
```

## Sheet index

The OIM catalogue API needs a key (docs/PLAN.md finding 2). Instead `scripts/build-sheet-index.mjs` reads the public OIM map page of each pre-1931 Columbus volume, which embeds every georeferenced layer with its TileJSON, bounds and ground control points. The script skips editions after 1930 and non-LoC sources and writes `src/lib/data/columbus-oh.sheets.json`. It never uses the API key embedded in OIM's page. Rebuild when OIM adds layers.

## Modules

- `src/core/address.ts`: `normalizeAddress` (trim, collapse whitespace, uppercase, strip trailing punctuation). Pure.
- `src/core/geo.ts`: `pointInBounds`, `haversineMeters`, `boundsCenter`, `distanceToBounds`. Pure.
- `src/core/coverage.ts`: `sheetsCovering(sheets, point)`, `editionYears(sheets)`, `nearestCovered(sheets, point)`. Applies `filterPublicDomainEditions`. Pure.
- `src/lib/http.ts`: `fetchJson` with the GhostLot User-Agent, timeout, zod parse.
- `src/lib/geocoder.ts`: Census Geocoder adapter, zod schema.
- `src/lib/sheet-index.ts`: loads and zod-validates the index JSON.
- `src/app/api/v1/sheets/route.ts`: accepts `address` or `lat`+`lon`.
- `src/components/AddressSearch.tsx`, `src/components/MapView.tsx` (MapLibre, OpenFreeMap basemap), `src/components/GhostLotApp.tsx`.

## Error states

| Case                  | API                                  | UI                                      |
| --------------------- | ------------------------------------ | --------------------------------------- |
| Invalid input         | 400 `{error:"invalid_address"}`      | Inline message                          |
| No geocoder match     | 404 `{error:"address_not_found"}`    | "We could not find that address."       |
| Geocoder down/timeout | 503 `{error:"geocoder_unavailable"}` | "Address search is unavailable..."      |
| No coverage           | 200 with `sheets: []` and `nearest`  | "No ghosts on record here (yet)" + link |

## Properties (fast-check)

1. `normalizeAddress` is idempotent.
2. Every sheet returned by `sheetsCovering` contains the point in its bounds.
3. `sheetsCovering` never returns an edition after 1930.
4. `editionYears` is sorted ascending and has no duplicates.
5. `haversineMeters` is symmetric, non-negative and zero for identical points (shared with F4).
