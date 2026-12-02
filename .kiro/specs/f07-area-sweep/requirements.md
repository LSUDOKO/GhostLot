# F7 Area sweep ("Haunted schools and playgrounds"): requirements

Source: docs/FEATURES.md F7.

1. WHEN the user sweeps the area in view (up to 4 km²) THE SYSTEM SHALL find schools, kindergartens, daycares, playgrounds and parks in it from OpenStreetMap (Overpass).
2. THE SYSTEM SHALL score each place with the F5 Haunting Score from the F3 readings around it and the F4 EPA records within 400 m, and say when a place has no pre-1931 coverage or no reading.
3. THE SYSTEM SHALL rank places by Haunting Score (scored first, highest first) and show a heat map weighted by score.
4. THE SYSTEM SHALL let the user export the results as CSV with sources (OSM, map sheets) and the disclaimer, and print or save them as PDF.
5. THE SYSTEM SHALL cap a sweep at 40 places, say when results are cut, and process places one at a time (upstream rate limits, model cost).
6. THE SYSTEM SHALL attribute OpenStreetMap (ODbL).
7. THE MCP server SHALL offer `sweep(bbox)`.

## Properties (fast-check)

- Sweep results for an area equal the union of the results for its sub-areas: no place lost or duplicated (half-open boxes, closed on the outer east and north edges).
- Points on a split line belong to exactly one sub-area.
- Ranking: scored first, by score descending; stable for one row per place.
