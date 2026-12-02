# F7 Area sweep: design

- `src/core/sweep.ts`: `inBox`, `placesIn`, `splitBox`, `bboxAreaKm2`, `rankPlaces`, `toCsv`, `osmUrl`.
- `src/lib/overpass.ts`: one Overpass query (`nwr` + `out center tags`), zod-validated.
- `src/lib/sweep-service.ts`: places -> `coveringSheets` -> `historyAt` (cached) -> `matchHazardsToEpa` with one EPA query for the whole box -> `hauntingScore`.
- `GET /api/v1/sweep?bbox=w,s,e,n` (3 sweeps, then 1 per minute per client).
- `SweepPanel` (results, CSV, print), MapView `sweepPoints` (heat map + circles), MCP `sweep`.
