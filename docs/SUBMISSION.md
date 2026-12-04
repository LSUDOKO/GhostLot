# Devpost submission text

Copy into the Kiroween 2026 form. Everything here is backed by [JUDGES.md](../JUDGES.md). Category: **Resurrection**.

Before pasting, check "How we used Kiro" against what you actually did in Kiro (IDE, CLI, Web or Crew) and add details only you know. Do not paste this line.

## Elevator pitch (≤200 characters)

Type a US address, see the 1880s–1920s fire-insurance maps of that lot, and get an AI reading with the map crop behind
every claim, an EPA cross-check and a score. Then walk the old block in VR.

## About the project

GhostLot is a free first screen for what used to stand on a piece of land. A family buying a house, a parent choosing
a school or a planner looking at a vacant lot cannot easily see that a gas station or dry cleaner stood there in 1910.
The professional check, a Phase I site assessment, costs about $1,800–$5,000. The US has more than 450,000 brownfields
(EPA). Type an address and GhostLot brings back the Library of Congress Sanborn maps of the lot, puts them over today's
street, and has a vision model read the old labels. Every claim shows the map crop it came from. It cross-checks EPA
records and gives a Haunting Score, always marked as a screening tool, not a Phase I. Then it rebuilds the block in 3D
from the map's colour code, and you can walk it in VR, including Meta's Quest 3 emulator.

Live: https://ghostlot-nu.vercel.app · VR: https://ghostlot-nu.vercel.app/vr · Judges' guide:
https://github.com/LSUDOKO/GhostLot/blob/main/JUDGES.md

### Inspiration

Sanborn fire-insurance maps recorded almost every building in thousands of US towns: what it was made of, how tall it
was, and what it was used for. Environmental consultants still read
them for Phase I reports. They are public domain and scanned, but almost nobody else can find or read them. They are
the dead tech of this Resurrection: paper maps brought back as live data.

### What it does

- **Address to old maps:** 21 cities, 131 map volumes and 8,822 georeferenced sheets (1884–1929).
- **Old map over today's street:** an edition slider and swipe compare.
- **AI map reading:** qwen3.8-27b on Groq, with Claude on Amazon Bedrock as the fallback. It reads the labels near the lot and sorts them into hazard categories. Each label shows its crop; when the model's answer fails the schema, the sheet is shown as not read.
- **EPA cross-check:** facility, cleanup and underground-tank records near the lot, with source links. Shared placeholder coordinates are flagged as uncertain, and private names are withheld.
- **Haunting Score:** every factor listed, with the disclaimer next to it. Contamination is always "may".
- **3D ghost buildings and a VR time machine:** blocks rebuilt from the map colours (pink brick, yellow frame, blue stone), walkable on screen, in a Quest browser or in Meta's emulator.
- **Area sweep:** ranks schools and parks in view and exports a CSV.
- **Spoken guide:** narrates only facts on screen.
- **API and MCP server:** `ghostlot-mcp`, so other agents can ask "what stood here?"

### How we built it

Next.js 16, MapLibre, three.js with WebXR, Vercel (functions and Blob cache), Groq, Amazon Bedrock and Polly, the US
Census geocoder, EPA FRS and UST Finder, OpenStreetMap, the Library of Congress IIIF API and OldInsuranceMaps.net.
Testing: Vitest with fast-check (about 185 tests, 73 properties) and Playwright (16 end-to-end tests, including VR in the
Quest 3 emulator), all in CI.

### How we used Kiro

- **Steering:** 7 steering files set the rules every change followed, including data ethics: public-domain maps only, "may" wording, a disclaimer next to every score, and the Sanborn colour legend.
- **Specs:** F1 to F12 each have a Kiro spec with EARS requirements, a design and tasks (`.kiro/specs/`). Correctness properties in the specs became fast-check tests. Later additions (the city rebuild, 20 more cities, the Groq model) were built without new specs.
- **Property-based tests found real bugs** (and a few bugs in the tests themselves), logged with counterexamples in `docs/KIRO_LOG.md`. Examples:
  - a heading of `-5e-324` that wrapped to exactly 360°
  - an evidence crop 40 px past the image edge
- **Review:** a review pass (a general review agent standing in for the configured `pr-reviewer` agent) found that a failed map reading scored as a false "Calm" all-clear. It was fixed so that a score needs at least one read sheet, and properties now guard it.
- **MCP (configured):** workspace MCP servers in `.kiro/settings/mcp.json`, plus GhostLot's own `ghostlot-mcp`, which Kiro can call. Not yet logged in use.
- **Hooks and custom agents** are configured in `.kiro/hooks/` and `.kiro/agents/`.
- **Kiro Crew "Night Shift":** recheck EPA records for watched lots and build city indexes (`crew/`). The first live recheck at High & Broad found 19 records (reports are written locally, not committed).

### Challenges

- **Sheets that overlapped:** OldInsuranceMaps' sheet images include paper margins that cover their neighbours. We used OIM's per-sheet trim masks and clipped tiles in the browser.
- **EPA pins in the wrong place:** EPA's tank data puts many Columbus records on one placeholder point. They are listed, but not pinned on the map.
- **A free model that loops:** on dense 1891 sheets the model can repeat one label until it hits its token cap. GhostLot shows those sheets as not read rather than guessing.

### Accomplishments

- Every AI claim is checkable against the original map.
- When every sheet fails to read, GhostLot gives no score instead of a false all-clear.
- One codebase runs the website, phone AR, desktop 3D, VR, a REST API and an MCP server.

### What we learned

Old maps are precise but not neutral data. Georeferencing error, missing sheets and label codes all need to be shown to
the user, not hidden.

### What's next

- Test AR and VR on real devices.
- Add more cities from OldInsuranceMaps.
- Get feedback from community groups and planners.
- Use a larger vision model for dense sheets.

## Built with

nextjs, typescript, react, maplibre, three.js, webxr, vercel, groq, amazon-bedrock, amazon-polly, kiro, mcp,
fast-check, playwright, library-of-congress, oldinsurancemaps, epa, openstreetmap
