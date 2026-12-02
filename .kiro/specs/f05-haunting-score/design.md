# F5 Haunting Score: design

`src/core/score.ts` (pure):

- `groupHazards(uses)`: confident hazard readings of the same category whose footprint centroids are within 20 m are one hazard across editions (gives years of use). Uncertain readings are never grouped, so they cannot stretch the years.
- Contribution `c = weight(category) x proximity(d) x duration(years) x confidence x (EPA ? 1.25 : 1)`, clamped to 0..1.
  - weight: gas plant 1; fuel storage, filling station, dry cleaning, chemical works 0.9; foundry/metal, tannery, paint/varnish, auto repair 0.7; rail yard 0.6; printing 0.5; none 0.
  - proximity: 1 within 25 m, linear to 0 at 400 m.
  - duration: 0.7 for one edition, up to 1 for a 30-year span.
- Score `round(100 x (1 - prod(1 - c_i)))`, factors multiplied in sorted order (order-independent in floating point). Each extra factor is <= 1, so the score never drops when a hazard is added.

`src/components/ScoreCard.tsx`: score, level, ghost icon, every factor, method note, disclaimer, next steps. Computed in the browser from `/api/v1/history`; F11 reuses the same core function server-side.

The weights are a screening heuristic, stated as such in the UI method note. They are not a risk model.
