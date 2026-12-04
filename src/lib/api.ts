import { z } from "zod";
import { UpstreamError } from "./http";

/** JSON error response with a stable machine-readable code. Never echoes secrets. */
export function apiError(status: number, error: string, message: string) {
  return Response.json({ error, message }, { status });
}

/** Map thrown errors to safe responses; log only the upstream name and status. */
export function handleError(e: unknown) {
  if (e instanceof UpstreamError) {
    // The message is our own fixed text, an HTTP status or a network error name: no secrets.
    console.warn(`[upstream] ${e.message}`);
    return apiError(
      503,
      `${e.upstream}_unavailable`,
      `${e.upstream} is unavailable right now.`,
    );
  }
  if (e instanceof z.ZodError) {
    return apiError(400, "invalid_input", "The request parameters are not valid.");
  }
  console.error("[api] unexpected error", e instanceof Error ? e.message : e);
  return apiError(500, "internal_error", "Something went wrong.");
}

export const LatLonQuery = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
});
