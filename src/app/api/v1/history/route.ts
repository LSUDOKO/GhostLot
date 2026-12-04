import type { NextRequest } from "next/server";
import { LIMITS, rateLimited } from "@/lib/ratelimit";
import { handleError, LatLonQuery } from "@/lib/api";
import { historyAt } from "@/lib/history-service";

/**
 * GET /api/v1/history?lat=..&lon=..
 * What the pre-1931 Sanborn sheets show around the point, read by the
 * configured vision model (Groq, else Amazon Bedrock). Every use carries the LoC crop it came from. When none is
 * not configured, returns the crops with `aiConfigured: false` and no uses.
 */
export async function GET(request: NextRequest) {
  const limited = rateLimited(request, "history", LIMITS.model);
  if (limited) return limited;
  const q = request.nextUrl.searchParams;
  try {
    const { lat, lon } = LatLonQuery.parse({ lat: q.get("lat"), lon: q.get("lon") });
    return Response.json(await historyAt([lon, lat]));
  } catch (e) {
    return handleError(e);
  }
}
