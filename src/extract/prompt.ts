import { HAZARD_CATEGORIES } from "@/core/hazard";
import { MATERIALS } from "./schema";

/** Bump when the prompt or schema changes; it is part of the cache key. */
export const PROMPT_VERSION = "f03-v2";

/** Mirrors .kiro/steering/sanborn-legend.md. Keep the two in sync. */
export function extractionPrompt(width: number, height: number): string {
  return `You are reading a crop of a Sanborn fire-insurance map (USA, 1930 or earlier).
The crop is ${width} x ${height} pixels. Origin is the top-left corner.

Legend:
- Building colour gives material: pink = brick, yellow = frame (wood), blue = stone, grey = iron or metal. Brown / orange-brown = adobe or other: use "unknown". Use "unknown" if unsure.
- Hatching and a red outline can mark fireproof construction. Dotted lines mark open sheds and porches.
- Numbers inside a footprint are story counts.
- Abbreviations: D = dwelling, S = store, F = flat, Tene. = tenement, Gaso. / Gas. Tk. = gasoline tank, Auto Repg. = auto repair, Garage / Gar., Dyeing & Cleaning, Fil. Sta. = filling station, Paint Shop, Varn. = varnish, Mach. Sh. = machine shop, Fdy. = foundry, Tan. = tannery, Gas Wks. = gas works, Print. = printing, Lndry. = laundry, Cl'g = cleaning, Stor. = storage, Oil Ho. = oil house.
- A circle with a letter or "Tk." marks a tank.

Task: list every building or structure in the crop that has a printed use label (not street names, not page numbers, not dimensions).

Return ONLY minified JSON on one line (no indentation, no code fence, no prose), in exactly this shape:
{"items":[{"label":"<text exactly as printed>","category":"<one of: ${HAZARD_CATEGORIES.join(", ")}>","material":"<one of: ${MATERIALS.join(", ")}>","stories":<integer or null>,"bbox":[x,y,width,height],"confidence":<0..1>}]}

Rules:
- "label" is the raw printed text. Do not expand abbreviations.
- "bbox" is the footprint of the building the label belongs to, in crop pixels, inside the crop.
- If text is illegible, still include it with confidence below 0.6. Never guess a hazard you cannot read.
- Use category "none" for ordinary uses (dwellings, stores, offices, churches, banks).
- If there are no labelled buildings, return {"items":[]}.`;
}
