import type { NextRequest } from "next/server";
import { isValidAddress, normalizeAddress } from "@/core/address";
import { LIMITS, rateLimited } from "@/lib/ratelimit";
import { apiError, handleError, LatLonQuery } from "@/lib/api";
import { geocode } from "@/lib/geocoder";
import { sheetsAt } from "@/lib/sheets-service";

/**
 * GET /api/v1/sheets?address=...  or  ?lat=..&lon=..
 * Pre-1931 Sanborn sheets covering the point, their edition years, and the
 * nearest covered area when there is no coverage.
 */
export async function GET(request: NextRequest) {
  const limited = rateLimited(request, "sheets", LIMITS.default);
  if (limited) return limited;
  const q = request.nextUrl.searchParams;
  try {
    const address = q.get("address");
    if (address !== null) {
      if (!isValidAddress(address)) {
        return apiError(
          400,
          "invalid_address",
          "Enter a US street address (up to 200 characters).",
        );
      }
      const match = await geocode(normalizeAddress(address));
      if (!match) {
        return apiError(404, "address_not_found", "We could not find that address.");
      }
      return Response.json({
        matchedAddress: match.matchedAddress,
        ...sheetsAt(match.point),
      });
    }
    const { lat, lon } = LatLonQuery.parse({ lat: q.get("lat"), lon: q.get("lon") });
    return Response.json({ matchedAddress: null, ...sheetsAt([lon, lat]) });
  } catch (e) {
    return handleError(e);
  }
}
