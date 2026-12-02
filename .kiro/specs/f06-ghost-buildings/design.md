# F6 3D ghost buildings: design

MapLibre `fill-extrusion` on the existing map, not a separate three.js scene: it stays aligned with the basemap and the old-map overlay, needs no extra bundle, and keeps 3D in the same accessible page. F8/F9 (WebXR) need three.js and will reuse `src/core/extrude.ts`.

- `src/core/extrude.ts`: `heightMeters`, `isClosedRing`, `isSimpleRing` (shoelace relative to the first vertex), `ghostBuildings` -> GeoJSON with `index` back into the uses.
- `MapView`: `ghosts` source, layers `ghosts-base` and `ghosts-hazard` between the overlays and the EPA pins; click -> `onGhostClick(index)`; pitch 60 when shown; pulse via `requestAnimationFrame` on `fill-extrusion-opacity`.
- `GhostCard`: dialog with the evidence crop; focus moves to its heading.
- `OverlayControls`: toggle, count, fly-through (bearing +180 over 12 s).
