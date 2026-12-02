import { editionYears, nearestCovered, sheetsCovering } from "@/core/coverage";
import { filterPublicDomainEditions } from "@/core/disclaimer";
import { distanceToBounds, type LonLat } from "@/core/geo";
import { rmsResidualMeters } from "@/core/transform";
import { loadSheetIndex, type Sheet } from "./sheet-index";

/** Overlay sheets are those whose bounds come within this distance of the point. */
export const OVERLAY_RADIUS_M = 300;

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
  | "mask"
> & {
  /** RMS of OIM control points against an affine fit; null when not estimable. */
  alignmentErrorMeters: number | null;
};

export type SheetsAt = {
  point: LonLat;
  editions: number[];
  sheets: PublicSheet[];
  /** Pre-1931 sheets within OVERLAY_RADIUS_M of the point, for the map overlay. */
  overlaySheets: PublicSheet[];
  nearest: { center: LonLat; distanceMeters: number } | null;
  attribution: string;
};

export function toPublic(s: Sheet): PublicSheet {
  const {
    id,
    volumeId,
    title,
    year,
    page,
    bounds,
    tileUrl,
    sourceUrl,
    locItemUrl,
    mask,
  } = s;
  const err = rmsResidualMeters(s.controlPoints);
  return {
    id,
    volumeId,
    title,
    year,
    page,
    bounds,
    tileUrl,
    sourceUrl,
    locItemUrl,
    mask,
    alignmentErrorMeters: err === null ? null : Math.round(err * 10) / 10,
  };
}

/** Pre-1931 sheets near a point (bounds within `radiusM`). */
export function sheetsNear(point: LonLat, radiusM = OVERLAY_RADIUS_M): Sheet[] {
  return filterPublicDomainEditions(loadSheetIndex().sheets).filter(
    (s) => distanceToBounds(point, s.bounds) <= radiusM,
  );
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
    overlaySheets: covering.length === 0 ? [] : sheetsNear(point).map(toPublic),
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
