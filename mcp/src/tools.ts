import { z } from "zod";

/**
 * ghostlot-mcp tool definitions. Each tool calls the GhostLot REST API
 * (/api/v1/...), so the MCP server holds no secrets and no business logic.
 * Keep docs/MCP_TOOLS.md in sync (mcp-docs-sync hook).
 */

export const API_URL = (process.env.GHOSTLOT_API_URL ?? "http://localhost:3000").replace(
  /\/$/,
  "",
);
const USER_AGENT = "ghostlot-mcp/0.1.0 (+https://github.com/LSUDOKO/GhostLot)";

const lat = z.number().min(-90).max(90).describe("Latitude in degrees (WGS84)");
const lon = z.number().min(-180).max(180).describe("Longitude in degrees (WGS84)");

export type ToolDef = {
  name: string;
  title: string;
  description: string;
  inputSchema: z.ZodRawShape;
  run: (args: Record<string, unknown>) => Promise<unknown>;
};

export async function api(
  path: string,
  params: Record<string, string | number>,
): Promise<unknown> {
  const url = new URL(`${API_URL}${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    // A sweep reads many sheets one at a time; allow up to 5 minutes.
    signal: AbortSignal.timeout(300_000),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const msg =
      body && typeof body === "object" && "message" in body
        ? String(body.message)
        : `HTTP ${res.status}`;
    throw new Error(`GhostLot API ${path}: ${msg}`);
  }
  return body;
}

export const TOOLS: ToolDef[] = [
  {
    name: "sheets_for",
    title: "Sanborn editions at a point",
    description:
      "List the pre-1931 Sanborn fire-insurance map editions (Library of Congress, georeferenced by OldInsuranceMaps) that cover a point. When none do, returns the nearest covered area.",
    inputSchema: { lat, lon },
    run: ({ lat, lon }) =>
      api("/api/v1/sheets", { lat: lat as number, lon: lon as number }),
  },
  {
    name: "history_at",
    title: "What the old maps show",
    description:
      "Historic uses read from the Sanborn sheets around a point (label, hazard category, year, distance, confidence), each with the Library of Congress crop it came from. Readings with confidence below 0.6 are marked uncertain. Old maps show past use, not proof of contamination.",
    inputSchema: {
      lat,
      lon,
      radius_m: z
        .number()
        .min(1)
        .max(400)
        .optional()
        .describe("Only return uses within this many metres of the point (default 150)"),
    },
    run: async ({ lat, lon, radius_m }) => {
      const r = (await api("/api/v1/history", {
        lat: lat as number,
        lon: lon as number,
      })) as {
        uses: { distanceMeters: number }[];
      } & Record<string, unknown>;
      const max = (radius_m as number | undefined) ?? 150;
      return {
        ...r,
        radiusMeters: max,
        uses: r.uses.filter((u) => u.distanceMeters <= max),
      };
    },
  },
  {
    name: "haunting_score",
    title: "Haunting Score for an address",
    description:
      "Geocode a US address and return its Haunting Score (0-100: calm, uneasy, haunted, cursed) with every contributing reason and the disclaimer. The score is null when there is no map reading. Screening tool, not a Phase I ESA or legal advice.",
    inputSchema: { address: z.string().min(1).max(200).describe("US street address") },
    run: ({ address }) => api("/api/v1/score", { address: address as string }),
  },
  {
    name: "sweep",
    title: "Sensitive places on old polluting uses",
    description:
      "Find schools, kindergartens, daycares, playgrounds and parks (OpenStreetMap) in a box of up to 2 km² and rank them by Haunting Score, with reasons and sources. Places without a map reading are listed unscored.",
    inputSchema: {
      bbox: z
        .tuple([lon, lat, lon, lat])
        .describe("[west, south, east, north] in degrees"),
    },
    run: ({ bbox }) => api("/api/v1/sweep", { bbox: (bbox as number[]).join(",") }),
  },
];
