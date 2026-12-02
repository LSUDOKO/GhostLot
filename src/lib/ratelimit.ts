import { take, type Bucket } from "@/core/ratelimit";
import { apiError } from "./api";

/** Per-route limits. `history` and `score` can call the paid model, so they are tighter. */
export const LIMITS = {
  default: { capacity: 60, perSec: 1 },
  model: { capacity: 10, perSec: 10 / 60 },
} as const;

const buckets = new Map<string, Bucket>();
const MAX_KEYS = 10_000;

/**
 * Client address. The left of x-forwarded-for is client-supplied and can be
 * spoofed, so we take the entry added by our own proxies: the one
 * GHOSTLOT_TRUSTED_PROXY_HOPS (default 1) from the right. 0 = no proxy.
 */
export function clientKey(
  request: Request,
  hops = Number(process.env.GHOSTLOT_TRUSTED_PROXY_HOPS ?? 1),
): string {
  if (!(hops > 0)) return "direct";
  const chain = (request.headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return chain.length >= hops ? chain[chain.length - hops] : "direct";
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
  // Re-insert so the Map's order is least-recently-used first; evict the oldest only.
  buckets.delete(key);
  if (buckets.size >= MAX_KEYS) buckets.delete(buckets.keys().next().value!);
  buckets.set(key, r.bucket);
  if (r.allowed) return null;
  const res = apiError(429, "rate_limited", "Too many requests. Try again shortly.");
  res.headers.set("Retry-After", String(r.retryAfterSec));
  return res;
}
