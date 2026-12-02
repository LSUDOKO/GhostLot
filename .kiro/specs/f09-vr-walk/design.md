# F9 VR walk: design

Same `GhostScene` as F8 (no separate app). VR: `immersive-vr` with `local-floor`; teleport by offsetting the reference space (`getOffsetReferenceSpace` + `XRRigidTransform`) to the ground hit point; `FogExp2`; a `PointLight` parented to the camera (lantern); WebAudio low-passed noise as wind (no copyrighted audio), captioned. Preview: `OrbitControls`, click to select. Hazard ghosts pulse unless the user prefers reduced motion.
