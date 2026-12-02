import { DISCLAIMER } from "@/core/disclaimer";
import { matchHazardsToEpa } from "@/core/epa";
import type { LonLat } from "@/core/geo";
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
  const epaAvailable = !!epa && epa.sources.some((s) => s.status === "ok");
  const notes = [
    "Old maps show past use, not proof of contamination.",
    UST_SNAPSHOT_NOTE,
  ];
  if (!history.aiConfigured)
    return {
      point,
      result: null,
      why: "Map reading (Claude on Amazon Bedrock) is not configured on this server.",
      epaAvailable,
      disclaimer: DISCLAIMER,
      notes,
    };
  if (history.sheets.length === 0)
    return {
      point,
      result: null,
      why: "No pre-1931 Sanborn sheet image covers this point.",
      epaAvailable,
      disclaimer: DISCLAIMER,
      notes,
    };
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
