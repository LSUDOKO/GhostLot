import { editionYears, nearestCovered, sheetsCovering } from "@/core/coverage";
import type { LonLat } from "@/core/geo";
import { loadSheetIndex, type Sheet } from "./sheet-index";

export type PublicSheet = Pick<
  Sheet,
  | "id"
  | "volumeId"
  | "title"
  | "year"
  | "page"
  | "bounds"
  | "tileUrl"
  | "sourceUrl"
  | "locItemUrl"
>;

export type SheetsAt = {
  point: LonLat;
  editions: number[];
  sheets: PublicSheet[];
  nearest: { center: LonLat; distanceMeters: number } | null;
  attribution: string;
};

export function toPublic(s: Sheet): PublicSheet {
  const { id, volumeId, title, year, page, bounds, tileUrl, sourceUrl, locItemUrl } = s;
  return { id, volumeId, title, year, page, bounds, tileUrl, sourceUrl, locItemUrl };
}

/** Pre-1931 sheets covering a point; when none, the nearest covered area. */
export function sheetsAt(point: LonLat): SheetsAt {
  const index = loadSheetIndex();
  const covering = sheetsCovering(index.sheets, point);
  const nearest = covering.length === 0 ? nearestCovered(index.sheets, point) : null;
  return {
    point,
    editions: editionYears(covering),
    sheets: covering.map(toPublic),
    nearest: nearest && {
      center: nearest.center,
      distanceMeters: nearest.distanceMeters,
    },
    attribution: index.attribution,
  };
}

/** Pre-1931 sheets that cover a point, full records (server use only). */
export function coveringSheets(point: LonLat): Sheet[] {
  return sheetsCovering(loadSheetIndex().sheets, point);
}
