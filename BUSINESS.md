# Business case

GhostLot is a hackathon project with **no users, customers, partners or revenue yet**. This page sets out the problem,
who might use it, what already exists, and revenue ideas we have not tested. Market facts link to their sources
(checked 2026-12-05).

## The problem

Old land uses leave things in the ground: fuel tanks under a former gas station, solvents under a dry cleaner, coal tar
under a gas works. The professional way to find them is a **Phase I Environmental Site Assessment (ESA)**.

- The current standard is **ASTM E1527-21**, published in November 2021
  ([ASTM](https://store.astm.org/e1527-21.html)). EPA's final rule recognising it for All Appropriate Inquiries took
  effect on February 13, 2023
  ([von Briesen & Roper](https://www.vonbriesen.com/legal-news/6039/epa-approves-use-of-the-astm-e1527-21-standard-practice-for-phase-i-environmental-site-assessments)).
- E1527-21 says that, when reasonably ascertainable, a Phase I reviews at least four standard historical sources:
  aerial photographs, **fire insurance maps**, city directories and topographic maps
  ([BBG summary, PDF](https://www.bbgres.com/wp-content/uploads/2021/12/New-ASTM-E1527-21-Final.pdf)). Sanborn maps are
  the fire insurance maps GhostLot reads.
- The standard is written for commercial real estate
  ([ASTM, section 4.1](https://store.astm.org/e1527-21.html)).
- Published prices put a standard commercial Phase I at about **$1,800 to $5,000**, delivered in 2 to 4 weeks; the
  same source cites a LightBox EDR May 2023 benchmark average of $3,083 and 16 business days
  ([Compyle Environmental](https://www.compyleenvironmental.com/resources/phase-1-esa-cost), a Phase I provider).
- EPA has estimated that there are **approximately 450,000 brownfields** in the U.S.
  ([EPA C-FERST, archived](https://archive.epa.gov/epa/c-ferst/c-ferst-issue-profile-brownfields.html)). EPA also
  says it does not keep a list of every brownfield site
  ([EPA Brownfields FAQ](https://www.epa.gov/brownfields/frequently-asked-questions)).

So the people with the least money (a family buying a house, a parent choosing a daycare, a neighbourhood group) are the
least likely to see the historical record that a commercial buyer pays thousands for. GhostLot shows the pre-1931
Sanborn maps for one address for free and points at what they show, with the crop as evidence. It is a screening
tool, not a Phase I ESA, and says so next to every score.

## Who it is for

| Segment                                    | Question they ask                                             | What GhostLot gives today                                                             |
| ------------------------------------------ | ------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Home buyers and renters                    | "Was anything bad on this lot?"                               | Address search, old map over today's streets, past uses with map crops, EPA records   |
| School, daycare and park planners          | "Which of our sites sit on old industrial land?"              | Area sweep that ranks schools, daycares, playgrounds and parks by Haunting Score, CSV |
| Community and environmental-justice groups | "What used to be in our neighbourhood?"                       | Same sweep and map; free, no account; VR walk of the old block                        |
| Small developers and their consultants     | "Is this parcel worth a Phase I, and what should it look at?" | Early screen before paying; links to each sheet and EPA source                        |

These segments are hypotheses. We have not interviewed anyone in them yet.

## What already exists

| Alternative                                                                         | Strength                                                                                                                                                                                         | Gap GhostLot targets                                                             |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| Phase I consultants (environmental professionals)                                   | The legal standard: records review, site visit, interviews, a professional's opinion                                                                                                             | Costs thousands and takes weeks; built for commercial deals, not households      |
| EDR / LightBox environmental database and Sanborn reports                           | LightBox says its Sanborn library holds over 1.3 million maps from 1866 and that its report searches all of it ([LightBox](https://www.lightboxre.com/product/edr-certified-sanborn-map-report)) | Sold to professionals; a report shows map pages, a person still has to read them |
| Historic map viewers (Library of Congress Sanborn collection, OldInsuranceMaps.net) | Free, public-domain scans; OldInsuranceMaps.net georeferences them (GhostLot's sheet index comes from it)                                                                                        | You must find the sheet, read the legend and know which uses matter              |
| EPA tools (Cleanups in My Community, UST Finder)                                    | Official records of tanks, cleanups and permits                                                                                                                                                  | Only what was reported to EPA, mostly recent decades; nothing from 1890          |

GhostLot's angle is the combination: the old map at the address, a model that reads its labels into hazard categories
with the crop as evidence, and EPA records beside it. It does not replace any of the above.

## Limits that matter for a business

- Coverage: 21 cities, 8,822 georeferenced sheets from 1884–1929 (`src/lib/data/`), and only the parts volunteers
  georeferenced.
- Only editions from 1930 or earlier, because those are public domain in the LoC collection.
- The vision model's readings have not been scored against a golden set yet (see `ROADMAP.md`).
- Liability: anything sold would need to stay clearly a screening tool, never a substitute for a Phase I.

## Possible revenue models (future ideas, untested)

| Idea                                      | Who pays                                          | Notes                                                                                             |
| ----------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Free for individuals, always              | Nobody                                            | The core lookup stays free; this is the point of the project                                      |
| Batch sweeps and exports for institutions | School districts, park departments, planners      | Larger areas, saved portfolios, scheduled EPA rechecks (the Night Shift bots already do rechecks) |
| API / MCP access with higher limits       | Proptech apps, consultants, AI agents             | The public API and MCP server exist; paid tiers would fund model costs                            |
| Pre-Phase-I screening report              | Small developers, lenders                         | A PDF of the evidence crops and EPA links to hand to a consultant                                 |
| Grants                                    | Foundations, civic-tech and brownfield programmes | Fits community and environmental-justice use                                                      |

None of these has been tried. There are no prices, pilots or letters of intent.
