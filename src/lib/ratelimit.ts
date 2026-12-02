import { take, type Bucket } from "@/core/ratelimit";
import { apiError } from "./api";

/** Per-route limits. `history` and `score` can call the paid model, so they are tighter. */
export const LIMITS = {
  default: { capacity: 60, perSec: 1 },
  model: { capacity: 10, perSec: 10 / 60 },
} as const;

const buckets = new Map<string, Bucket>();
const MAX_KEYS = 10_000;

function clientKey(request: Request): string {
  // Behind a proxy (Amplify, Vercel) the first x-forwarded-for entry is the client.
  const fwd = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return fwd || request.headers.get("x-real-ip") || "local";
}

/**
 * In-memory limiter (per server instance). Returns a 429 response when the
 * client is over its limit, else null.
 */
export function rateLimited(
  request: Request,
  route: string,
  limit: { capacity: number; perSec: number } = LIMITS.default,
): Response | null {
  const key = `${route}|${clientKey(request)}`;
  const r = take(buckets.get(key) ?? null, Date.now(), limit.capacity, limit.perSec);
  if (buckets.size >= MAX_KEYS && !buckets.has(key)) buckets.clear();
  buckets.set(key, r.bucket);
  if (r.allowed) return null;
  const res = apiError(429, "rate_limited", "Too many requests. Try again shortly.");
  res.headers.set("Retry-After", String(r.retryAfterSec));
  return res;
}
