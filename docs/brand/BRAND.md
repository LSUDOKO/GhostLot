# GhostLot brand kit

![Brand sheet](brand-sheet.png)

## The mark

A ghost made of an old fire-insurance map, hovering over the gold dashed property line of the lot it used to
stand on. The lower half of the sheet is a Sanborn block plan in the map's own colour code: pink for brick, yellow
for frame, blue for stone. That is the same code GhostLot reads to rebuild blocks in 3D.

| File                                    | Use                           |
| --------------------------------------- | ----------------------------- |
| [`logo.png`](logo.png) (512 px)         | README, social avatars, docs  |
| [`logo-1024.png`](logo-1024.png)        | Store listings, slides, print |
| [`banner.png`](banner.png) (1600 × 520) | README and repository banner  |
| [`brand-sheet.png`](brand-sheet.png)    | This overview                 |

The tile has rounded corners and a transparent outside, so it sits on light and dark pages. Keep clear space of a
quarter of the tile width around it. Do not recolour the map bands, stretch the ghost or put the mark on a busy photo.

## Palette

Taken from the site's own tokens in [`src/app/globals.css`](../../src/app/globals.css).

| Token  | Hex       | Role                                               |
| ------ | --------- | -------------------------------------------------- |
| Ink    | `#14110f` | Background, the night the ghost appears in         |
| Paper  | `#efe6d2` | Text on ink, the ghost's sheet, old map paper      |
| Lamp   | `#e8c66a` | Accent: the lot line, "Lot" in the wordmark, links |
| Brick  | `#d98c8c` | Sanborn brick                                      |
| Frame  | `#ecd27a` | Sanborn frame (wood)                               |
| Stone  | `#7fa7c9` | Sanborn stone                                      |
| Hazard | `#f08a7e` | Warnings and hazard categories only                |

Lamp is the only accent. Brick, Frame and Stone appear together as the map legend, never as UI colours.

## Type

- **IM Fell English** for the wordmark and display headings: a 17th-century face that sounds like an old map.
- **Geist** for interface and body text.

Both are on Google Fonts under the SIL Open Font License, and the site already loads them through `next/font`.

## Wordmark

"Ghost" in Paper and "Lot" in Lamp, IM Fell English, with a short Lamp rule under it. Tagline in Geist:
"What stood on this lot before?"

## How it was made

Drawn entirely in code with the [anidoodle](https://github.com/alexgreensh/anidoodle) engine, flat vector style:
pen-tool fills with no strokes, one light from the upper left, and grain only on the shade side. No image
generator was used, so every pixel is reproducible from the source in [`source/`](source/).

To rebuild: scaffold an anidoodle project, copy `source/*.ts` into its `src/canvas-core/`, add a `ghostFonts.ts`
that exports the two font files as base64 strings (`FELL`, `GEIST`), add one-line `ghostLogo.ts`,
`ghostBanner.ts` and `ghostSheet.ts` re-exports with matching `src/hosts/page-*.ts` entries, then run
`node tools/still.mjs ghostLogo --frame 0 --out out/logo.png --scale 2` (and the same for the banner and sheet).
