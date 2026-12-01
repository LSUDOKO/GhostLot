# F3 AI "Medium": design

## Flow

```mermaid
sequenceDiagram
  participant B as Browser (HistoryPanel)
  participant A as GET /api/v1/history?lat&lon
  participant C as Cache (.cache/ghostlot)
  participant L as tile.loc.gov IIIF
  participant M as Claude on Bedrock (Converse)
  B->>A: point
  A->>A: coveringSheets(point); lotCrop via inverse affine of OIM GCPs
  A->>C: key = sheet|crop|PROMPT_VERSION|model
  alt miss
    A->>L: region crop, max 1500 px
    A->>M: JPEG + legend prompt
    M-->>A: JSON (zod; retry once)
    A->>C: store {seen size, output}
  end
  A->>A: toHistoricUses: clamp boxes, crop px -> sheet px -> lon/lat, reconcile category, evidence region
  A-->>B: uses[] with evidenceCropUrl, per-sheet status
```

## Modules

- `src/core/hazard.ts`: `HazardCategory`, `classifyLabel` (total, legend regexes, order-sensitive), `HAZARD_LABELS`.
- `src/core/box.ts`: `clampBox`, `cropAround`.
- `src/core/reading.ts`: `toHistoricUses`, `reconcileCategory` (a legend hazard in the printed label wins over the model's category), `MIN_CONFIDENCE = 0.6`.
- `src/extract/prompt.ts`, `src/extract/schema.ts`: prompt (mirrors `.kiro/steering/sanborn-legend.md`), zod schema, `parseModelOutput`.
- `src/extract/golden/`: real LoC crops with expected labels (`reviewedByHuman: false` until a person checks them). `golden.test.ts` runs only when Bedrock is configured.
- `src/lib/bedrock.ts`: Converse API, explicit env credentials, 60 s timeout, `temperature: 0`.
- `src/lib/iiif.ts`, `src/lib/jpeg.ts`, `src/lib/cache.ts`, `src/lib/history-service.ts`.
- `src/components/HistoryPanel.tsx`.

## Pixel spaces

OIM GCP pixels are relative to the sheet region (`regionOffset`), which is 0,0 for every Columbus sheet today. The crop is in full-image pixels; the model sees it scaled to at most 1500 px (actual size read from the JPEG header).
