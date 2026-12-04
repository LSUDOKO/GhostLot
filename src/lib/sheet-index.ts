import { z } from "zod";
import { LOCALES } from "./data";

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

/** All pre-built city indexes (scripts/build-sheet-index.mjs), validated and merged once. */
export function loadSheetIndex(): SheetIndex {
  cached ??= LOCALES.map((l) => IndexSchema.parse(l)).reduce((all, l) => ({
    ...all,
    locale: `${all.locale},${l.locale}`,
    generatedAt: all.generatedAt > l.generatedAt ? all.generatedAt : l.generatedAt,
    editions: [...all.editions, ...l.editions],
    sheets: [...all.sheets, ...l.sheets],
  }));
  return cached;
}
