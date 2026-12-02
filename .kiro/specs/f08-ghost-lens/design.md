# F8 Ghost Lens: design

- `src/core/local.ts`: `toLocal`/`fromLocal` (east/north metres), `Nudge`, `applyNudge`, `inverseNudge`, `normalizeDeg`.
- `src/components/GhostScene.tsx`: one three.js scene for AR, VR and preview. Footprints from `ghostBuildings` (F6) -> local metres around the origin -> nudge -> `ExtrudeGeometry` (north = -Z). AR: `immersive-ar` with `local` reference space and `dom-overlay`; the group is rotated by the compass heading at session start so scene north matches true north, and sits 1.5 m below the phone. Tap = controller `select` + raycast.
- `src/components/XrPanel.tsx`: support detection (`navigator.xr.isSessionSupported`), GPS (`geolocation`), compass (`deviceorientationabsolute`), nudge toolbar, evidence card, fallback.

Decision: plain three.js + WebXR instead of React Three Fiber / `@react-three/xr`. `@react-three/xr` pulls a UI kit and a deprecated Font Awesome package; plain three.js keeps one small dependency and the same scene for AR and VR. Recorded against `.kiro/steering/tech.md`.
