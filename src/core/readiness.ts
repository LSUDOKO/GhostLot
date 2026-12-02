export const SHEET_STATUSES = [
  "read",
  "cached",
  "not_configured",
  "unavailable",
  "invalid_output",
] as const;
export type SheetStatus = (typeof SHEET_STATUSES)[number];

export type ReadingOutcome = {
  /** A score may be shown only if at least one sheet was actually read. */
  canScore: boolean;
  /** Some sheets were read, others failed: show the score with a note. */
  partial: boolean;
  readSheets: number;
  failedSheets: number;
  /** Why there is no score (null when there is one). */
  why: string | null;
};

/**
 * Whether the map readings support a score. An outage or a schema failure
 * must give "no score", never a calm 0 (F5 requirement 6).
 */
export function readingOutcome(
  aiConfigured: boolean,
  statuses: SheetStatus[],
): ReadingOutcome {
  const read = statuses.filter((s) => s === "read" || s === "cached").length;
  const failed = statuses.filter(
    (s) => s === "unavailable" || s === "invalid_output",
  ).length;
  if (!aiConfigured)
    return {
      canScore: false,
      partial: false,
      readSheets: 0,
      failedSheets: failed,
      why: "Map reading (Claude on Amazon Bedrock) is not configured on this server.",
    };
  if (statuses.length === 0)
    return {
      canScore: false,
      partial: false,
      readSheets: 0,
      failedSheets: 0,
      why: "No pre-1931 Sanborn sheet image covers this point.",
    };
  if (read === 0)
    return {
      canScore: false,
      partial: false,
      readSheets: 0,
      failedSheets: failed,
      why: `The map ${failed === 1 ? "sheet" : "sheets"} could not be read right now, so there is no score. Try again later.`,
    };
  return {
    canScore: true,
    partial: failed > 0,
    readSheets: read,
    failedSheets: failed,
    why: null,
  };
}
