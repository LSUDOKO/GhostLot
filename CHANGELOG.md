# Changelog

All notable changes are listed here. Format: [Keep a Changelog](https://keepachangelog.com/), versions follow [SemVer](https://semver.org/).

## [Unreleased]

### Added

- F2 old-map overlay: OldInsuranceMaps tiles over the basemap for every pre-1931 sheet within 300 m, edition time slider with 400 ms crossfade, opacity control, swipe compare (keyboard and pointer), mild sepia tint (toggle), fog transition (off under reduced motion), estimated alignment error from OIM control points, source links per sheet. `overlaySheets` in `GET /api/v1/sheets`.

- F1 address search: Census Geocoder lookup, MapLibre map with OpenFreeMap basemap, list of pre-1931 editions covering the lot, "No ghosts on record here (yet)" state with a link to the nearest covered area. `GET /api/v1/sheets`.
- Columbus, OH sheet index (143 georeferenced sheets, 1891, 1921, 1922) built from OldInsuranceMaps.net public map pages by `scripts/build-sheet-index.mjs`.
- Project foundation: Next.js, TypeScript, Tailwind, ESLint, Prettier, Vitest + fast-check, Playwright + axe, CI.
- `.kiro/` steering, hooks, custom agents and MCP configuration.
- Docs: feature spec, plan, verified data sources, Kiro log.
