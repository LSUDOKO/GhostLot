# F8 Phone AR "Ghost Lens": requirements

Source: docs/FEATURES.md F8, issue #9.

1. WHEN the user starts Ghost Lens on a device with WebXR `immersive-ar` (Chrome on an ARCore Android phone) THE SYSTEM SHALL show the F6 ghost buildings of the shown edition in the camera view, placed from the phone's GPS position and compass heading.
2. IF the device does not support WebXR AR THEN THE SYSTEM SHALL fall back to the F6 3D view without errors and say why (iOS Safari has no WebXR AR).
3. THE SYSTEM SHALL let the user manually adjust alignment: rotate (5° steps) and offset north/south/east/west (1 m steps), with a readout and a reset.
4. WHEN the user taps a ghost THE SYSTEM SHALL show its evidence card (label, year, crop).
5. THE SYSTEM SHALL say that positions may be off by several metres and that old maps show past use, not contamination.

## Properties (fast-check)

- lon/lat -> local metres -> lon/lat round trip under 1e-9°; local distance within 0.5% of great-circle distance at block scale.
- A nudge preserves distances between buildings; its inverse restores positions; a full turn is the identity.
