import { isValidAddress, normalizeAddress } from "@/core/address";
import type { LonLat } from "@/core/geo";
import { apiError, LatLonQuery } from "./api";
import { geocode } from "./geocoder";

export type PointQuery = { point: LonLat; matchedAddress: string | null } | Response;

/** Resolve `?address=` (Census Geocoder) or `?lat=&lon=` to a point, or an error response. */
export async function resolvePoint(q: URLSearchParams): Promise<PointQuery> {
  const address = q.get("address");
  if (address !== null) {
    if (!isValidAddress(address))
      return apiError(
        400,
        "invalid_address",
        "Enter a US street address (up to 200 characters).",
      );
    const match = await geocode(normalizeAddress(address));
    if (!match)
      return apiError(404, "address_not_found", "We could not find that address.");
    return { point: match.point, matchedAddress: match.matchedAddress };
  }
  const { lat, lon } = LatLonQuery.parse({ lat: q.get("lat"), lon: q.get("lon") });
  return { point: [lon, lat], matchedAddress: null };
}
