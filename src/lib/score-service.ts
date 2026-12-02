import { DISCLAIMER } from "@/core/disclaimer";
import { matchHazardsToEpa } from "@/core/epa";
import type { LonLat } from "@/core/geo";
import { readingOutcome } from "@/core/readiness";
import { groupHazards, hauntingScore, type HauntingScore } from "@/core/score";
import { epaAt, UST_SNAPSHOT_NOTE } from "./epa";
import { historyAt } from "./history-service";

export type ScoreAt = {
  point: LonLat;
  /** Null when there is no map reading (Bedrock not configured or no covered sheet). */
  result: HauntingScore | null;
  why: string | null;
  epaAvailable: boolean;
  disclaimer: string;
  notes: string[];
};

/** Same computation as the browser (ScoreCard), for the API and MCP. */
export async function scoreAt(point: LonLat): Promise<ScoreAt> {
  const [history, epa] = await Promise.all([
    historyAt(point),
    epaAt(point, 250).catch(() => null),
  ]);
  const epaAvailable = !!epa && epa.sources.some((s) => s.status !== "unavailable");
  const notes = [
    "Old maps show past use, not proof of contamination.",
    UST_SNAPSHOT_NOTE,
  ];
  const outcome = readingOutcome(
    history.aiConfigured,
    history.sheets.map((s) => s.status),
  );
  if (!outcome.canScore)
    return {
      point,
      result: null,
      why: outcome.why,
      epaAvailable,
      disclaimer: DISCLAIMER,
      notes,
    };
  if (outcome.partial)
    notes.unshift(
      `${outcome.failedSheets} of ${outcome.readSheets + outcome.failedSheets} map sheets could not be read; the score uses the others.`,
    );
  const hazards = matchHazardsToEpa(groupHazards(history.uses), epa?.records ?? []);
  return {
    point,
    result: hauntingScore(hazards),
    why: null,
    epaAvailable,
    disclaimer: DISCLAIMER,
    notes,
  };
}
