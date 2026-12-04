# Roadmap

Built from the "Not done yet" list in `JUDGES.md` and the open findings in `SECURITY.md` and `TESTING.md`. No dates
are promised; phases are in order of what we think matters most. Every new feature starts as a Kiro spec under
`.kiro/specs/` (see `CONTRIBUTING.md`).

## Where it stands (2026-12-05)

- 21 cities, 8,822 georeferenced Sanborn sheets (1884–1929), live at https://ghostlot-nu.vercel.app.
- Map reading by a vision model on Groq (`qwen/qwen3.8-27b`), Bedrock as fallback; every claim shows its map crop.
- AR and VR tested only in emulators and desktop fallbacks.
- No outside users or feedback yet.

## Phase 1: Trust the readings

| Item                                        | Why                                                                                                                                | Done when                                                                                                            |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Golden eval of the vision model (F3 task 7) | The production Groq model has not been scored against hand-labelled crops                                                          | A labelled set across several cities and decades, with precision and recall per hazard category, run in CI on demand |
| Larger model for dense sheets               | On Groq's free tier the model can loop on dense 1891 sheets and hit its token cap, so those sheets show as not read                | Dense sheets read by a larger model (or a paid tier), measured on the golden set                                     |
| Tighter label placement                     | The model reads labels well but places them loosely, so each claim links a crop about 100 m across and its distance is approximate | Claims point at the building, with distance error measured on the golden set                                         |
| EPA in the score                            | EPA records raise a hazard the maps show but do not create a score alone, so a lot can read "Calm" beside EPA records              | A spec decides how EPA-only evidence is shown and scored, with properties                                            |

## Phase 2: Real devices

| Item                       | Why                                                    | Done when                                                       |
| -------------------------- | ------------------------------------------------------ | --------------------------------------------------------------- |
| VR on a real headset       | Verified only in Meta's Quest 3 emulator (IWER)        | `/vr` walked on a Quest 3 with controls and frame rate recorded |
| AR "ghost lens" on a phone | Desktop fallback only; needs an ARCore phone           | On-device check on Android, with a recorded clip                |
| Phone and browser matrix   | Safari and Edge are not in the e2e run (Chromium only) | Manual or BrowserStack pass on iPhone Safari and Android Chrome |

## Phase 3: Hardening

| Item                           | Why                                                                    | Done when                                            |
| ------------------------------ | ---------------------------------------------------------------------- | ---------------------------------------------------- |
| Shared rate limits and budgets | Limits and daily model/voice budgets are in memory per server instance | A shared store or firewall rules; load test recorded |
| Security headers               | No CSP or frame options set                                            | Headers in `next.config.ts`, checked by an e2e test  |
| Dependency advisory            | Nested zod advisory under `@vercel/blob` (see `SECURITY.md`)           | `npm audit --omit=dev` clean                         |

## Phase 4: More coverage

| Item                    | Why                                                                                                                  | Done when                                                                                       |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| More cities             | Coverage follows what OldInsuranceMaps.net volunteers georeferenced; much is still missing (Chicago's Loop, for one) | New `*.sheets.json` files indexed by the Night Shift bots and listed in `src/lib/data/index.ts` |
| Place and volume search | The index is built from OIM's public pages; an OIM API key is not used yet                                           | Search beyond the current cities via the OIM API                                                |

## Phase 5: Community feedback

| Item                           | Why                                                | Done when                                                                   |
| ------------------------------ | -------------------------------------------------- | --------------------------------------------------------------------------- |
| First users                    | No outside users or feedback yet                   | Sessions with home buyers, a school or park planner and a community group   |
| "This reading is wrong" button | Readers who know their block can correct the model | Corrections stored with the crop and fed into the golden set                |
| Review by a professional       | GhostLot is a screening tool, not a Phase I ESA    | An environmental professional reviews the wording and the hazard categories |
