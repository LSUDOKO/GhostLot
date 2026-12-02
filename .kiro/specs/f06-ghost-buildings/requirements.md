# F6 3D ghost buildings: requirements

Source: docs/FEATURES.md F6.

1. WHEN the user turns on 3D ghost buildings THE SYSTEM SHALL extrude the F3 footprints of the selected edition on today's map: height = stories x 3.5 m (one story when unknown), colour = Sanborn material.
2. THE SYSTEM SHALL make hazard buildings (confident, category not none) glow red and pulse slowly, and others pale; WHEN the user prefers reduced motion THE SYSTEM SHALL not pulse and SHALL disable the fly-through.
3. WHEN a ghost building is clicked THE SYSTEM SHALL show its evidence card (label, year, crop, confidence), closable with Escape. The sidebar list is the keyboard-accessible equivalent.
4. THE SYSTEM SHALL offer a fly-through camera move for the demo.
5. THE SYSTEM SHALL render the block at >= 30 fps on a mid-range laptop.
6. WHEN there is no map reading THE SYSTEM SHALL disable the 3D toggle and say why.

## Properties (fast-check)

- Extruded height is always > 0 and proportional to the story count.
- Generated polygons are closed and non-self-intersecting.
