import { z } from "zod";
import type { LonLat } from "@/core/geo";
import { fetchJson } from "./http";

const CensusResponse = z.object({
  result: z.object({
    addressMatches: z.array(
      z.object({
        matchedAddress: z.string(),
        coordinates: z.object({ x: z.number(), y: z.number() }),
      }),
    ),
  }),
});

export type GeocodeResult = { matchedAddress: string; point: LonLat } | null;

/** US Census Geocoder (free, no key). Returns null when there is no match. */
export async function geocode(address: string): Promise<GeocodeResult> {
  const url = new URL(
    "https://geocoding.geo.census.gov/geocoder/locations/onelineaddress",
  );
  url.searchParams.set("address", address);
  url.searchParams.set("benchmark", "Public_AR_Current");
  url.searchParams.set("format", "json");
  const data = await fetchJson("census-geocoder", url.toString(), CensusResponse, {
    timeoutMs: 10_000,
  });
  const m = data.result.addressMatches[0];
  if (!m) return null;
  return { matchedAddress: m.matchedAddress, point: [m.coordinates.x, m.coordinates.y] };
}
