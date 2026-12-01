# F2 Old-map overlay and time slider: requirements

Source: docs/FEATURES.md F2.

## User story

As a homebuyer, I see the real old map of my block laid over today's map, and I move a slider through every edition to see how the lot changed.

## Requirements (EARS)

1. WHEN a lookup finds coverage THE SYSTEM SHALL overlay the georeferenced OldInsuranceMaps tiles of the selected edition on the modern basemap, for every pre-1931 sheet within 300 m of the point.
2. THE SYSTEM SHALL offer a time slider whose positions are exactly the available edition years; any slider value SHALL map to an existing edition year.
3. WHEN the user moves the slider THE SYSTEM SHALL show the sheets of the selected year within 1 second, crossfading from the previous edition over about 400 ms.
4. THE SYSTEM SHALL offer an opacity control (0 to 100 %) for the old map.
5. THE SYSTEM SHALL offer a swipe compare mode: a vertical divider, today's map on the left and the old map on the right, movable with pointer and keyboard.
6. THE SYSTEM SHALL show an estimated alignment error for the shown edition, computed from the OIM ground control points, and say that it is an estimate.
7. THE SYSTEM SHALL tint the old map sepia and show a short fog transition when the edition changes. WHEN the user prefers reduced motion THE SYSTEM SHALL skip the fog and crossfade animations.
8. THE SYSTEM SHALL link the source sheet (OIM layer page and LoC item) for the shown edition.
9. All controls SHALL be keyboard-operable, labelled, and pass axe with zero violations.

## Out of scope

- Re-georeferencing sheets ourselves. We use OIM's published georeferencing as is.
