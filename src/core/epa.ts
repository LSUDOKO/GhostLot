import { haversineMeters, type LonLat } from "./geo";
import type { HazardCategory } from "./hazard";
import type { ScoredHazard } from "./score";

export const EPA_PROGRAMS = ["UST", "LUST", "RCRA", "ACRES", "SEMS"] as const;
export type EpaProgram = (typeof EPA_PROGRAMS)[number];

export const PROGRAM_LABEL: Record<EpaProgram, string> = {
  UST: "EPA underground storage tank record",
  LUST: "EPA leaking-tank record",
  RCRA: "EPA hazardous-waste (RCRA) record",
  ACRES: "EPA brownfields record",
  SEMS: "EPA Superfund record",
};

export type EpaRecord = {
  id: string;
  program: EpaProgram;
  name: string;
  address: string;
  status: string;
  lat: number;
  lon: number;
  /** Official source page for the record. */
  url: string;
  /** The coordinate is shared with records at other addresses (a placeholder). */
  locationApproximate: boolean;
};

export type EpaRecordAt = EpaRecord & { distanceMeters: number };

/** Records within `radiusM` of the point (great-circle), nearest first. */
export function withinRadius(
  records: EpaRecord[],
  p: LonLat,
  radiusM: number,
): EpaRecordAt[] {
  return records
    .map((r) => ({ ...r, distanceMeters: haversineMeters(p, [r.lon, r.lat]) }))
    .filter((r) => r.distanceMeters <= radiusM)
    .sort((a, b) => a.distanceMeters - b.distanceMeters || a.id.localeCompare(b.id));
}

const normAddr = (a: string) =>
  a
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();

/**
 * Flag records whose exact coordinate is shared with a record at a different
 * address. UST Finder places many Columbus records at one city-centre point
 * (39.9611, -82.9988) whatever their address; those must not be pinned or matched.
 */
export function flagSharedCoordinates<T extends EpaRecord>(records: T[]): T[] {
  const addrs = new Map<string, Set<string>>();
  for (const r of records) {
    const k = `${r.lat},${r.lon}`;
    const set = addrs.get(k) ?? new Set();
    set.add(normAddr(r.address));
    addrs.set(k, set);
  }
  return records.map((r) => ({
    ...r,
    locationApproximate:
      r.locationApproximate || (addrs.get(`${r.lat},${r.lon}`)?.size ?? 0) > 1,
  }));
}

/** Words that mark a private home, in the name or the address. */
const PRIVATE = /\bresidences?\b|\bresidential\b|\bres\.|\bprivate\b|\bhome ?owners?\b/i;

/** Words that mark an organisation (a record named "SMITH, JOHN" is not one). */
const ORG =
  /\b(inc|co|corp|corporation|company|llc|ltd|lp|llp|city|county|state|village|township|dept|department|school|church|bank|station|service|oil|gas|petroleum|motors?|auto|garage|cleaners?|laundry|hospital|university|college|district|authority|assn|association|trust|partners|group|center|centre|store|market|mart|shell|sunoco|marathon|speedway|amoco|texaco|mobil|exxon|sohio|bp|union|railroad|railway|works|mfg|manufacturing|plant|hotel|apartments?|bldg|building|realty|properties|holdings|enterprises|industries|supply|sales|bros|brothers|sons|depot|nursing|home depot|unknown)\b/i;

/** "SMITH, JOHN" or "SMITH, JOHN A." style: a person's name, not a business. */
const PERSON = /^[A-Z][A-Za-z'-]+,\s*[A-Z][A-Za-z'-]+(\s+[A-Z]\.?)?$/;

export const WITHHELD = {
  name: "Private person or residence (withheld)",
  address: "Address withheld",
};

/** No personal data about residents: withhold name and address of private homes and people. */
export function redactPrivate(r: { name: string; address: string }): {
  name: string;
  address: string;
} {
  const name = r.name.trim();
  if (PRIVATE.test(name) || PRIVATE.test(r.address)) return { ...WITHHELD };
  if (PERSON.test(name) && !ORG.test(name)) return { ...WITHHELD };
  return { name: r.name, address: r.address };
}

const TANK_USES: HazardCategory[] = [
  "fuel_storage",
  "gas_station",
  "auto_repair",
  "manufactured_gas_plant",
];

/** Which past uses an EPA program can corroborate. */
export function compatible(program: EpaProgram, c: HazardCategory): boolean {
  if (c === "none") return false;
  if (program === "UST" || program === "LUST") return TANK_USES.includes(c);
  return true;
}

/** A record must be this close to the old footprint's centre to count as a match. */
export const MATCH_RADIUS_M = 60;

export type MatchedHazard = ScoredHazard & { epaRecordId?: string };

/** Attach the nearest compatible, exactly located EPA record to each hazard. */
export function matchHazardsToEpa(
  hazards: ScoredHazard[],
  records: EpaRecord[],
): MatchedHazard[] {
  const usable = records.filter((r) => !r.locationApproximate);
  return hazards.map((h) => {
    if (!h.center) return { ...h };
    let best: { r: EpaRecord; d: number } | null = null;
    for (const r of usable) {
      if (!compatible(r.program, h.category)) continue;
      const d = haversineMeters(h.center, [r.lon, r.lat]);
      if (d > MATCH_RADIUS_M) continue;
      if (!best || d < best.d || (d === best.d && r.id < best.r.id)) best = { r, d };
    }
    if (!best) return { ...h };
    const status = best.r.status ? `, ${best.r.status}` : "";
    return {
      ...h,
      epaMatch: `${PROGRAM_LABEL[best.r.program]} ${Math.round(best.d)} m from it${status}`,
      epaRecordId: best.r.id,
    };
  });
}
