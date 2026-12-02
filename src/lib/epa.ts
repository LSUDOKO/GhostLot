import { z } from "zod";
import {
  flagSharedCoordinates,
  redactPrivate,
  withinRadius,
  type EpaProgram,
  type EpaRecord,
  type EpaRecordAt,
} from "@/core/epa";
import type { LonLat } from "@/core/geo";
import { fetchJson, UpstreamError } from "./http";

const FRS = "https://geodata.epa.gov/arcgis/rest/services/OEI/FRS_INTERESTS/MapServer";
const UST =
  "https://services.arcgis.com/cJ9YHowT8TU7DUyn/arcgis/rest/services/UST_Finder_Feature_Layer_2/FeatureServer";
export const UST_FINDER_URL = "https://www.epa.gov/ust/ust-finder";
export const UST_SNAPSHOT_NOTE = "EPA UST Finder data is a 2018-2021 snapshot, not live.";

const str = z
  .string()
  .nullish()
  .transform((s) => (s ?? "").trim());
const num = z.number();

const FrsAttrs = z.object({
  REGISTRY_ID: z.string(),
  PRIMARY_NAME: str,
  LOCATION_ADDRESS: str,
  CITY_NAME: str,
  LATITUDE83: num,
  LONGITUDE83: num,
  FAC_URL: z.string().nullish(),
  PGM_SYS_ID: str,
  INTEREST_TYPE: str,
  ACTIVE_STATUS: str,
});
const UstAttrs = z.object({
  Facility_ID: z.string(),
  Name: str,
  Address: str,
  City: str,
  Latitude: num,
  Longitude: num,
  Facility_Status: str,
  Open_USTs: z.number().nullish(),
  Closed_USTs: z.number().nullish(),
});
const LustAttrs = z.object({
  LUST_ID: z.string(),
  Name: str,
  Address: str,
  City: str,
  Latitude: num,
  Longitude: num,
  Status: str,
  Substance: str,
});

const features = <A extends z.ZodType>(attrs: A) =>
  z.object({
    features: z.array(z.object({ attributes: attrs })),
    exceededTransferLimit: z.boolean().optional(),
  });

const PAGE = 200;
const MAX_PAGES = 5;

function queryUrl(base: string, layer: number, p: LonLat, radiusM: number, offset = 0) {
  const q = new URLSearchParams({
    geometry: `${p[0]},${p[1]}`,
    geometryType: "esriGeometryPoint",
    inSR: "4326",
    distance: String(radiusM),
    units: "esriSRUnit_Meter",
    spatialRel: "esriSpatialRelIntersects",
    outFields: "*",
    returnGeometry: "false",
    resultRecordCount: String(PAGE),
    resultOffset: String(offset),
    orderByFields: "OBJECTID",
    f: "json",
  });
  return `${base}/${layer}/query?${q}`;
}

type Loaded = { records: EpaRecord[]; partial: boolean };

type Source = {
  program: EpaProgram;
  load: (p: LonLat, r: number) => Promise<Loaded>;
};

/** Page through an ArcGIS layer; `partial` when more than MAX_PAGES x PAGE records exist. */
async function paged<A extends z.ZodType>(
  upstream: string,
  base: string,
  layer: number,
  p: LonLat,
  r: number,
  attrs: A,
  toRecord: (a: z.infer<A>) => EpaRecord,
): Promise<Loaded> {
  const records: EpaRecord[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const d = await fetchJson(
      upstream,
      queryUrl(base, layer, p, r, page * PAGE),
      features(attrs),
      {
        timeoutMs: 15_000,
      },
    );
    records.push(
      ...d.features.map((f) => toRecord((f as { attributes: z.infer<A> }).attributes)),
    );
    if (!d.exceededTransferLimit) return { records, partial: false };
  }
  return { records, partial: true };
}

const frsSource = (program: EpaProgram, layer: number, fallbackUrl: string): Source => ({
  program,
  load: (p, r) =>
    paged(`epa_${program.toLowerCase()}`, FRS, layer, p, r, FrsAttrs, (a) => ({
      id: `${program}:${a.REGISTRY_ID}:${a.PGM_SYS_ID}`,
      program,
      ...redactPrivate({
        name: a.PRIMARY_NAME || "Unnamed site",
        address: a.LOCATION_ADDRESS,
      }),
      status: [
        a.INTEREST_TYPE,
        a.ACTIVE_STATUS === "Y" ? "active" : a.ACTIVE_STATUS === "N" ? "inactive" : "",
      ]
        .filter(Boolean)
        .join(", ")
        .toLowerCase(),
      lat: a.LATITUDE83,
      lon: a.LONGITUDE83,
      url: a.FAC_URL?.startsWith("https://") ? a.FAC_URL : fallbackUrl,
      locationApproximate: false,
    })),
});

const SOURCES: Source[] = [
  {
    program: "UST",
    load: (p, r) =>
      paged("epa_ust", UST, 0, p, r, UstAttrs, (a) => ({
        id: `UST:${a.Facility_ID}`,
        program: "UST" as const,
        ...redactPrivate({ name: a.Name || "Unnamed facility", address: a.Address }),
        status: a.Facility_Status,
        lat: a.Latitude,
        lon: a.Longitude,
        url: UST_FINDER_URL,
        locationApproximate: false,
      })),
  },
  {
    program: "LUST",
    load: (p, r) =>
      paged("epa_lust", UST, 1, p, r, LustAttrs, (a) => ({
        id: `LUST:${a.LUST_ID}`,
        program: "LUST" as const,
        ...redactPrivate({ name: a.Name || "Unnamed site", address: a.Address }),
        status: [a.Status, a.Substance].filter(Boolean).join(", "),
        lat: a.Latitude,
        lon: a.Longitude,
        url: UST_FINDER_URL,
        locationApproximate: false,
      })),
  },
  frsSource("RCRA", 15, "https://www.epa.gov/enviro/rcrainfo-overview"),
  frsSource("ACRES", 0, "https://www.epa.gov/brownfields"),
  frsSource("SEMS", 21, "https://www.epa.gov/superfund"),
];

export type EpaSourceStatus = {
  program: EpaProgram;
  /** "partial": more records exist than were fetched. */
  status: "ok" | "partial" | "unavailable";
  count: number;
};

export type EpaAt = {
  point: LonLat;
  radiusMeters: number;
  records: EpaRecordAt[];
  sources: EpaSourceStatus[];
  ustSnapshotNote: string;
};

/** EPA records within the radius; each source can fail on its own. */
export async function epaAt(point: LonLat, radiusM: number): Promise<EpaAt> {
  const results = await Promise.allSettled(SOURCES.map((s) => s.load(point, radiusM)));
  const sources: EpaSourceStatus[] = [];
  const all: EpaRecord[] = [];
  results.forEach((r, i) => {
    const program = SOURCES[i].program;
    if (r.status === "fulfilled") {
      all.push(...r.value.records);
      sources.push({
        program,
        status: r.value.partial ? "partial" : "ok",
        count: r.value.records.length,
      });
    } else {
      const why = r.reason instanceof UpstreamError ? r.reason.message : "error";
      console.warn(`[epa] ${program} failed: ${why}`);
      sources.push({ program, status: "unavailable", count: 0 });
    }
  });
  // Flag placeholders per program dataset, then keep only records truly inside the radius.
  const flagged = EPA_GROUPS.flatMap((g) =>
    flagSharedCoordinates(all.filter((x) => g.includes(x.program))),
  );
  return {
    point,
    radiusMeters: radiusM,
    records: withinRadius(flagged, point, radiusM),
    sources,
    ustSnapshotNote: UST_SNAPSHOT_NOTE,
  };
}

/** UST and LUST come from the same UST Finder dataset; FRS layers share FRS geocoding. */
const EPA_GROUPS: EpaProgram[][] = [
  ["UST", "LUST"],
  ["RCRA", "ACRES", "SEMS"],
];
