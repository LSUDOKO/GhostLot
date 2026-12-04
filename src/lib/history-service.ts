import { z } from "zod";
import { cropAround, type PxBox } from "@/core/box";
import type { LonLat } from "@/core/geo";
import { toHistoricUses, type HistoricUse } from "@/core/reading";
import type { SheetStatus } from "@/core/readiness";
import { applyAffine, fitAffine, invertAffine } from "@/core/transform";
import { extractionPrompt, PROMPT_VERSION } from "@/extract/prompt";
import { ModelOutputSchema, parseModelOutput, type ModelOutput } from "@/extract/schema";
import { aiLabel, aiModel, readImage } from "./bedrock";
import { cacheGet, cachePut } from "./cache";
import { UpstreamError } from "./http";
import { fetchIiifJpeg, iiifRegionUrl, MODEL_IMAGE_MAX } from "./iiif";
import { jpegSize } from "./jpeg";
import type { Sheet } from "./sheet-index";
import { coveringSheets } from "./sheets-service";

/** Half-size of the crop in full-resolution sheet pixels (~50 m each way at 50 ft/in). */
export const CROP_HALF_PX = 1000;

export type SheetReading = {
  sheetId: string;
  year: number;
  title: string;
  sourceUrl: string;
  locItemUrl: string;
  cropUrl: string;
  status: SheetStatus;
};

export type PublicUse = Omit<HistoricUse, "evidenceRegion"> & { evidenceCropUrl: string };

export type HistoryAt = {
  point: LonLat;
  aiConfigured: boolean;
  /** Who read the crops, e.g. "qwen3.8-27b on Groq"; null when no model is set up. */
  readBy: string | null;
  sheets: SheetReading[];
  uses: PublicUse[];
};

const CachedSchema = z.object({
  seen: z.tuple([z.number(), z.number()]),
  output: ModelOutputSchema,
});

/** Where on the full sheet image the lot is, and the crop around it. */
export function lotCrop(sheet: Sheet, point: LonLat): PxBox | null {
  const t = fitAffine(sheet.controlPoints);
  const inv = t && invertAffine(t);
  if (!inv) return null;
  const [x, y] = applyAffine(inv, point);
  const c = cropAround([x, y], CROP_HALF_PX, sheet.regionSize[0], sheet.regionSize[1]);
  return c && [c[0] + sheet.regionOffset[0], c[1] + sheet.regionOffset[1], c[2], c[3]];
}

/** Model call with one retry when the output fails the schema (F3 requirement). */
async function readCrop(
  jpeg: Uint8Array,
  seen: [number, number],
): Promise<ModelOutput | null> {
  const prompt = extractionPrompt(seen[0], seen[1]);
  for (let attempt = 0; attempt < 2; attempt++) {
    const parsed = parseModelOutput(await readImage(jpeg, prompt));
    if (parsed) return parsed;
  }
  return null;
}

/** One model call per cache key at a time, even under concurrent requests (F3 req 6). */
const inFlight = new Map<string, Promise<z.infer<typeof CachedSchema> | null>>();

/** Optional cap on model calls for one request (the sweep shares one across places). */
/** Model calls left; `until` (epoch ms) stops new calls after a deadline. */
export type ModelBudget = { left: number; until?: number };

export async function historyAt(point: LonLat, budget?: ModelBudget): Promise<HistoryAt> {
  const cfg = aiModel();
  const sheets: SheetReading[] = [];
  const uses: PublicUse[] = [];
  for (const sheet of coveringSheets(point)) {
    const crop = lotCrop(sheet, point);
    if (!crop) continue; // the point is inside the sheet's bbox but off its image
    const base = {
      sheetId: sheet.id,
      year: sheet.year,
      title: sheet.title,
      sourceUrl: sheet.sourceUrl,
      locItemUrl: sheet.locItemUrl,
      cropUrl: iiifRegionUrl(sheet.iiifInfo, crop, 800),
    };
    if (!cfg) {
      sheets.push({ ...base, status: "not_configured" });
      continue;
    }
    const key = [sheet.id, crop.join(","), PROMPT_VERSION, cfg.modelId].join("|");
    let cached = await cacheGet("extract", key, CachedSchema);
    let status: SheetReading["status"] = "cached";
    if (!cached) {
      if (budget && (budget.left <= 0 || (budget.until ?? Infinity) < Date.now())) {
        sheets.push({ ...base, status: "unavailable" });
        continue;
      }
      let job = inFlight.get(key);
      if (!job) {
        if (budget) budget.left--;
        job = (async () => {
          const jpeg = await fetchIiifJpeg(
            iiifRegionUrl(sheet.iiifInfo, crop, MODEL_IMAGE_MAX),
          );
          const seen = jpegSize(jpeg);
          if (!seen) throw new UpstreamError("loc_iiif", "not a JPEG");
          const output = await readCrop(jpeg, seen);
          if (!output) return null;
          const value = { seen, output };
          // A failed cache write must not lose a paid reading.
          await cachePut("extract", key, value).catch((e) =>
            console.warn(
              `[history] cache write failed: ${e instanceof Error ? e.name : "error"}`,
            ),
          );
          return value;
        })().finally(() => inFlight.delete(key));
        inFlight.set(key, job);
      }
      try {
        const value = await job;
        if (!value) {
          sheets.push({ ...base, status: "invalid_output" });
          continue;
        }
        cached = value;
        status = "read";
      } catch (e) {
        if (!(e instanceof UpstreamError)) throw e;
        console.warn(`[history] ${sheet.id}: ${e.message}`);
        sheets.push({ ...base, status: "unavailable" });
        continue;
      }
    }
    sheets.push({ ...base, status });
    for (const u of toHistoricUses({
      sheet,
      crop,
      seen: cached.seen,
      items: cached.output.items,
      point,
    })) {
      // The evidence is the whole crop the model read, not the item's box: on live
      // sheets the vision model reads labels well but places its boxes loosely (the
      // 1921 High & Broad "IRON COLS." box landed on blank paper), and a crop that
      // misses the label proves nothing. The crop always contains what was read.
      const { evidenceRegion: _box, ...rest } = u;
      void _box;
      uses.push({ ...rest, evidenceCropUrl: iiifRegionUrl(sheet.iiifInfo, crop, 800) });
    }
  }
  return { point, aiConfigured: cfg !== null, readBy: cfg && aiLabel(cfg), sheets, uses };
}
