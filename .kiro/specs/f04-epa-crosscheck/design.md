# F4 EPA cross-check: design

- `src/lib/epa.ts`: five ArcGIS point+distance queries in parallel (`Promise.allSettled`), each zod-validated. FRS_INTERESTS MapServer layers 15 (RCRA), 0 (ACRES), 21 (SEMS); UST Finder FeatureServer layers 0 (facilities) and 1 (releases). Record URL: FRS `FAC_URL`, or the UST Finder page for tank records (no per-record page exists).
- `src/core/epa.ts` (pure): `withinRadius`, `flagSharedCoordinates` (per dataset), `redactPrivate`, `compatible`, `matchHazardsToEpa`.
- `GET /api/v1/epa?lat&lon&radius`.
- UI: `EpaPanel` (records, uncertain-location list, unavailable labels, sources and snapshot note), MapView `pins` (circle layer above the old-map overlays), ScoreCard `epaNote`.

## Real-data finding

Near High & Broad, Columbus, 4 of 8 UST facilities and 7 of 12 leaking-tank records sit at (39.9611, -82.9988) with addresses across Franklin County. Those are placeholder coordinates, hence requirement 6.
