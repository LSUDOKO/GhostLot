/** Past land uses that screening looks for (docs/FEATURES.md, sanborn-legend.md). */
export const HAZARD_CATEGORIES = [
  "fuel_storage",
  "gas_station",
  "auto_repair",
  "dry_cleaning",
  "paint_varnish",
  "chemical_works",
  "foundry_metal",
  "tannery",
  "manufactured_gas_plant",
  "printing",
  "rail_yard",
  "none",
] as const;

export type HazardCategory = (typeof HAZARD_CATEGORIES)[number];

export const HAZARD_LABELS: Record<HazardCategory, string> = {
  fuel_storage: "Fuel or oil storage",
  gas_station: "Filling station",
  auto_repair: "Garage or auto repair",
  dry_cleaning: "Dyeing and cleaning",
  paint_varnish: "Paint or varnish",
  chemical_works: "Chemical works",
  foundry_metal: "Foundry or metal works",
  tannery: "Tannery",
  manufactured_gas_plant: "Gas works (manufactured gas plant)",
  printing: "Printing",
  rail_yard: "Rail yard",
  none: "No listed hazard",
};

export function isHazard(c: HazardCategory): boolean {
  return c !== "none";
}

// Order matters: "Gas Wks." is a gas plant, "Gas. Tk." is fuel storage,
// "Gas. Fil. Sta." is a filling station.
const RULES: [HazardCategory, RegExp][] = [
  [
    "manufactured_gas_plant",
    /\bgas\.?\s*(w(or)?ks|works|house|ho\.|plant|holder)\b|\bgasometer/,
  ],
  [
    "gas_station",
    /\bfil(l(ing)?)?\.?\s*sta|\b(gas(oline)?|service|oil)\.?\s*sta(tion|\.)/,
  ],
  [
    "fuel_storage",
    /\bgaso|\bgasoline\b|\bgas\.?\s*tk|\boil\.?\s*(ho\b|ho\.|house|stor|tank|tk)|\bfuel\s*oil\b|\bbenzine\b|\bnaphtha\b|\bkerosene\b/,
  ],
  [
    "dry_cleaning",
    /\bdye(ing|rs?)?\b|\bclean(ing|ers?)?\b|\bcl'g\b|\bcleaning\b|\bdry\s*clean/,
  ],
  [
    "auto_repair",
    /\bauto\b|\bautomobile|\bgarage\b|\bgar\.|\brepg\b|\brep'g\b|\bmotor\s*car/,
  ],
  ["paint_varnish", /\bpaints?\b|\bvarn(\.|ish)|\blacquer|\benamel(ing)?\s*w/],
  ["chemical_works", /\bchem(ical|\.)|\bacids?\b|\bsoap\s*w/],
  [
    "foundry_metal",
    /\bfdy\b|\bfoundry|\bmach(ine)?\.?\s*sh(op|\.|\b)|\biron\s*w|\bmetal\s*w|\bplating\b|\bsmelt|\bboiler\s*w|\bblk\.?\s*sm|\bblacksmith/,
  ],
  ["tannery", /\btan\b|\btannery|\btanning/],
  ["printing", /\bprint(\.|ing|ers?)?\b/],
  [
    "rail_yard",
    /\br\.?\s*r\.?\s*yard|\brail\s*road\s*yard|\brailroad\s*yard|\bfreight\s*(depot|ho)|\bround\s*house|\bengine\s*ho/,
  ],
];

/** Total classifier: any label text maps to a category ("none" when nothing matches). */
export function classifyLabel(label: string): HazardCategory {
  const s = String(label).toLowerCase().replace(/\s+/g, " ").trim();
  if (!s) return "none";
  for (const [cat, re] of RULES) if (re.test(s)) return cat;
  return "none";
}
