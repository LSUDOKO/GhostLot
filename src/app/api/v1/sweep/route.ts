import type { NextRequest } from "next/server";
import { z } from "zod";
import type { Bounds } from "@/core/geo";
import { apiError, handleError } from "@/lib/api";
import { rateLimited } from "@/lib/ratelimit";
import { sweep, SweepTooLargeError } from "@/lib/sweep-service";

/** New model calls stop at SWEEP_MODEL_MS (150 s); a running one may take 140 s more. */
export const maxDuration = 300;

const BboxQuery = z
  .string()
  .transform((s) => s.split(",").map(Number))
  .pipe(
    z.tuple([
      z.number().min(-180).max(180),
      z.number().min(-90).max(90),
      z.number().min(-180).max(180),
      z.number().min(-90).max(90),
    ]),
  )
  .refine(([w, s, e, n]) => w < e && s < n, "west < east and south < north");

/**
 * GET /api/v1/sweep?bbox=west,south,east,north
 * Schools, daycares, playgrounds and parks (OpenStreetMap) in the box, ranked
 * by Haunting Score, with sources. Up to 2 km² and 40 places per sweep.
 */
export async function GET(request: NextRequest) {
  const limited = rateLimited(request, "sweep", { capacity: 1, perSec: 1 / 120 });
  if (limited) return limited;
  try {
    const bbox = BboxQuery.parse(
      request.nextUrl.searchParams.get("bbox") ?? "",
    ) as Bounds;
    return Response.json(await sweep(bbox));
  } catch (e) {
    if (e instanceof SweepTooLargeError)
      return apiError(400, "area_too_large", e.message);
    return handleError(e);
  }
}
