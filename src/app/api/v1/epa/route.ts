import type { NextRequest } from "next/server";
import { z } from "zod";
import { LIMITS, rateLimited } from "@/lib/ratelimit";
import { handleError, LatLonQuery } from "@/lib/api";
import { epaAt } from "@/lib/epa";

const Radius = z.coerce.number().int().min(10).max(1000).default(250);

/**
 * GET /api/v1/epa?lat=..&lon=..&radius=250
 * EPA records (UST, leaking tanks, RCRA, brownfields, Superfund) within the radius,
 * each with its official source link. Sources that fail are reported as unavailable.
 */
export async function GET(request: NextRequest) {
  const limited = rateLimited(request, "epa", LIMITS.default);
  if (limited) return limited;
  const q = request.nextUrl.searchParams;
  try {
    const { lat, lon } = LatLonQuery.parse({ lat: q.get("lat"), lon: q.get("lon") });
    const radius = Radius.parse(q.get("radius") ?? undefined);
    return Response.json(await epaAt([lon, lat], radius));
  } catch (e) {
    return handleError(e);
  }
}
