import { DISCLAIMER } from "./disclaimer";
import type { EpaProgram } from "./epa";
import { HAZARD_LABELS, isHazard, type HazardCategory } from "./hazard";
import { MIN_CONFIDENCE } from "./reading";
import type { Level } from "./score";

/** What a hazard of each kind can leave behind, worded as possibility (product rule). */
const WHY: Partial<Record<HazardCategory, string>> = {
  fuel_storage: "Old fuel tanks can leak petroleum into soil and groundwater.",
  gas_station: "Filling stations of that era used underground tanks that could leak.",
  auto_repair: "Garages of that era handled oils and solvents that can persist in soil.",
  dry_cleaning: "Dry cleaners of that era used solvents that can persist in soil.",
  paint_varnish: "Paint and varnish works used lead pigments and solvents.",
  chemical_works: "Chemical works may have left residues behind.",
  foundry_metal: "Foundries and metal works can leave metals in the ground.",
  tannery: "Tanneries of that era used chromium and other chemicals.",
  manufactured_gas_plant:
    "Gas works may have left coal tar, which can stay in the ground for a century.",
  printing: "Print shops used inks and solvents.",
  rail_yard: "Rail yards handled fuel, oil and coal.",
};

const PROGRAM_SPOKEN: Record<EpaProgram, string> = {
  UST: "underground storage tank",
  LUST: "leaking tank",
  RCRA: "hazardous waste",
  ACRES: "brownfields",
  SEMS: "Superfund",
};

export type NarrationInput = {
  editions: number[];
  aiConfigured: boolean;
  /** Sheets actually read (read or cached) and sheets whose reading failed. */
  sheetsRead: number;
  sheetsFailed: number;
  /** Some EPA sources failed or were cut short. */
  epaPartial: boolean;
  uses: {
    label: string;
    year: number;
    category: HazardCategory;
    distanceMeters: number;
    confidence: number;
    uncertain: boolean;
  }[];
  epa:
    | { program: EpaProgram; distanceMeters: number; locationApproximate: boolean }[]
    | null;
  score: { score: number; level: Level } | null;
};

export type Ref =
  | { kind: "edition"; year: number }
  | { kind: "use"; index: number }
  | { kind: "epa"; index: number }
  | { kind: "score" };

export type Line = { text: string; refs: Ref[] };

const MAX_USES = 5;

const where = (d: number) =>
  d < 1 ? "on this lot" : `about ${Math.round(d)} metres from here`;

/**
 * The Caretaker's script. Built only from templates filled with evidence
 * fields; every line lists the evidence it came from (F10: no invented history).
 */
export function narrationScript(inp: NarrationInput): Line[] {
  const lines: Line[] = [];
  if (inp.editions.length === 0) {
    lines.push({
      text: "No public-domain fire-insurance maps in our collection cover this spot.",
      refs: [],
    });
  } else {
    const ys = inp.editions;
    const list =
      ys.length === 1 ? String(ys[0]) : `${ys.slice(0, -1).join(", ")} and ${ys.at(-1)}`;
    lines.push({
      text: `Sanborn fire-insurance maps of this block survive from ${list}.`,
      refs: ys.map((year) => ({ kind: "edition" as const, year })),
    });
  }

  if (!inp.aiConfigured) {
    lines.push({
      text: "The map reader is not set up here, so I will not guess what stood on the lot. Look at the map crops yourself.",
      refs: [],
    });
  } else {
    const told = inp.uses
      .map((u, index) => ({ u, index }))
      .filter(
        ({ u }) => isHazard(u.category) && !u.uncertain && u.confidence >= MIN_CONFIDENCE,
      )
      .sort((a, b) => a.u.distanceMeters - b.u.distanceMeters || a.u.year - b.u.year)
      .slice(0, MAX_USES);
    if (inp.sheetsRead === 0) {
      lines.push({
        text: "The map sheets could not be read just now, so I will not guess what stood here.",
        refs: [],
      });
    } else if (told.length === 0) {
      lines.push({
        text:
          inp.sheetsFailed > 0
            ? "The sheets I could read show no listed high-concern uses nearby. Some sheets could not be read."
            : "The maps read here show no listed high-concern uses nearby.",
        refs: [],
      });
    }
    for (const { u, index } of told) {
      const why = WHY[u.category] ?? "";
      lines.push({
        text: `In ${u.year}, the map shows "${u.label}" ${where(u.distanceMeters)}: ${HAZARD_LABELS[u.category].toLowerCase()}. ${why}`.trim(),
        refs: [{ kind: "use", index }],
      });
    }
  }

  if (inp.epa === null) {
    lines.push({ text: "EPA records could not be checked just now.", refs: [] });
  } else {
    const exact = inp.epa
      .map((r, index) => ({ r, index }))
      .filter(({ r }) => !r.locationApproximate);
    if (exact.length === 0) {
      lines.push({
        text: inp.epaPartial
          ? "Some EPA sources could not be checked, so I cannot say whether records exist nearby."
          : "EPA lists no records with an exact location within 250 metres.",
        refs: [],
      });
    } else {
      const nearest = exact.reduce((a, b) =>
        b.r.distanceMeters < a.r.distanceMeters ? b : a,
      );
      lines.push({
        text: `EPA lists ${exact.length} ${exact.length === 1 ? "record" : "records"} within 250 metres. The nearest is a ${PROGRAM_SPOKEN[nearest.r.program]} record, ${Math.round(nearest.r.distanceMeters)} metres away.${inp.epaPartial ? " Some EPA sources could not be checked." : ""}`,
        refs: exact.map(({ index }) => ({ kind: "epa" as const, index })),
      });
    }
  }

  if (inp.score) {
    lines.push({
      text: `Haunting Score: ${inp.score.score} out of 100, ${inp.score.level}.`,
      refs: [{ kind: "score" }],
    });
  }
  lines.push({
    text: `Old maps show past use, not proof of contamination. ${DISCLAIMER}`,
    refs: [],
  });
  return lines;
}
