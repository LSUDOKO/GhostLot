# F1 Address search: requirements

Source: docs/FEATURES.md F1, issue #2.

## User story

As a homebuyer, I type my address and immediately see whether historic maps exist for my block.

## Requirements (EARS)

1. WHEN the user submits a valid US address THE SYSTEM SHALL geocode it with the US Census Geocoder and center the map on the geocoded point within 2 seconds of the geocoder response.
2. WHEN the geocoder finds no match THE SYSTEM SHALL say the address was not found and keep the previous map view.
3. WHEN at least one sheet covers the point THE SYSTEM SHALL list the edition years of the covering sheets, oldest first, without duplicates.
4. WHEN no sheet covers the point THE SYSTEM SHALL show the "No ghosts on record here (yet)" state with a link that centers the map on the nearest covered area.
5. THE SYSTEM SHALL only list sheets with edition year <= 1930 (`isPublicDomainEdition`).
6. THE SYSTEM SHALL validate the address input (1 to 200 characters after normalization) and the geocoder response with zod.
7. WHEN the geocoder is unavailable THE SYSTEM SHALL show "Address search is unavailable right now" and not crash.
8. THE SYSTEM SHALL show the source of the sheet index ("OldInsuranceMaps; LOC") and the OpenStreetMap attribution on the map.

## Out of scope

- Autocomplete suggestions as the user types. The Census Geocoder has no suggest endpoint; submitting the full address is the supported flow. Revisit if a free suggest source is approved.
- Coverage outside the launch city (Columbus, OH). The index is built per city with `scripts/build-sheet-index.mjs`.
