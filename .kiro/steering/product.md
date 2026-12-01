---
inclusion: always
---

# Product

GhostLot takes a US address and shows what stood on that lot a century ago, using Library of Congress Sanborn fire-insurance maps published in 1930 or earlier. It reads the map with a vision model, cross-checks EPA records, and gives a Haunting Score (0-100: calm, uneasy, haunted, cursed).

Audience: homebuyers, renters, parents, community groups, journalists, small-city planners. They get the screening that consultants charge for.

Rules that never bend:

- The text "Screening tool, not a Phase I ESA or legal advice. Talk to a professional." (`DISCLAIMER` in `src/core/disclaimer.ts`) appears next to every score.
- Every AI claim shows the map crop it came from. No crop, no claim.
- Never state contamination as fact. Use "may", "historically used for", "records show".
- No mock data, placeholder results, or fake test passes. If something cannot be done for real, stop and ask.

Tone: spooky but factual. Spooky is for visuals and headings. Body copy is plain and precise.
Full spec: `docs/FEATURES.md`. Plan: `docs/PLAN.md`.
