import type { NextRequest } from "next/server";
import { handleError } from "@/lib/api";
import { resolvePoint } from "@/lib/point-query";
import { LIMITS, rateLimited } from "@/lib/ratelimit";
import { scoreAt } from "@/lib/score-service";

/**
 * GET /api/v1/score?address=...  or  ?lat=..&lon=..
 * Haunting Score with every reason and the disclaimer. `result` is null when
 * there is no map reading, with `why` saying so.
 */
export async function GET(request: NextRequest) {
  const limited = rateLimited(request, "score", LIMITS.model);
  if (limited) return limited;
  try {
    const p = await resolvePoint(request.nextUrl.searchParams);
    if (p instanceof Response) return p;
    return Response.json({
      matchedAddress: p.matchedAddress,
      ...(await scoreAt(p.point)),
    });
  } catch (e) {
    return handleError(e);
  }
}
