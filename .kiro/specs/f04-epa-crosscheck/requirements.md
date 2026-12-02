# F4 EPA cross-check: requirements

Source: docs/FEATURES.md F4.

## User story

As a homebuyer, I see present-day federal records near my lot and whether they line up with what the old maps show.

## Requirements (EARS)

1. WHEN a lookup finds coverage THE SYSTEM SHALL query EPA records within 250 m (10 to 1000 m via the API): UST Finder facilities and leaking tanks, RCRAInfo, ACRES brownfields and SEMS Superfund sites from the FRS.
2. THE SYSTEM SHALL show the program, status, distance and official source link for every EPA record.
3. THE SYSTEM SHALL label UST Finder data as a 2018-2021 snapshot.
4. WHEN an EPA source fails THE SYSTEM SHALL still show the historic results and label that source (or all EPA records) "unavailable".
5. THE SYSTEM SHALL return only records within the requested radius (checked with our own great-circle distance).
6. IF a record's coordinate is shared with records at other addresses THEN THE SYSTEM SHALL mark its location uncertain, list it separately, and not pin it or match it.
7. THE SYSTEM SHALL withhold the name and address of records that describe a private residence (no personal data about residents).
8. THE SYSTEM SHALL match a historic hazard to the nearest compatible, exactly located record within 60 m (tank programs match only fuel, filling station, garage and gas works uses) and apply the score's EPA boost.
9. THE SYSTEM SHALL show exactly located records as pins on the map, with the sidebar list as the accessible equivalent.

## Properties (fast-check)

- Distance is symmetric, non-negative, and zero only for identical points (F1 `geo.test.ts`).
- Records returned are always within the requested radius, sorted by distance.
- Shared-coordinate flagging never unflags and never flags a unique coordinate.
- A match is never an approximate record, is category-compatible, and is within 60 m.
