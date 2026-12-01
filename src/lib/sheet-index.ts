import { z } from "zod";
import columbus from "./data/columbus-oh.sheets.json";

const Tuple2 = z.tuple([z.number(), z.number()]);

export const SheetSchema = z.object({
  id: z.string(),
  volumeId: z.string(),
  title: z.string(),
  city: z.string(),
  state: z.string(),
  year: z.number().int(),
  page: z.string(),
  bounds: z.tuple([z.number(), z.number(), z.number(), z.number()]),
  tileUrl: z.url(),
  iiifInfo: z.url(),
  regionOffset: Tuple2,
  regionSize: Tuple2,
  controlPoints: z.array(z.object({ px: Tuple2, geo: Tuple2 })),
  /** OIM trim polygon (lon/lat ring) that removes the sheet margins; null if OIM has none. */
  mask: z.array(Tuple2).min(3).nullable(),
  sourceUrl: z.url(),
  locItemUrl: z.url(),
});
export type Sheet = z.infer<typeof SheetSchema>;

const IndexSchema = z.object({
  locale: z.string(),
  generatedAt: z.string(),
  source: z.string(),
  attribution: z.string(),
  editions: z.array(
    z.object({
      volumeId: z.string(),
      title: z.string(),
      year: z.number(),
      layers: z.number(),
    }),
  ),
  sheets: z.array(SheetSchema),
});
export type SheetIndex = z.infer<typeof IndexSchema>;

let cached: SheetIndex | null = null;

/** The pre-built sheet index (scripts/build-sheet-index.mjs), validated once. */
export function loadSheetIndex(): SheetIndex {
  cached ??= IndexSchema.parse(columbus);
  return cached;
}
