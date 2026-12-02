export type Bucket = { tokens: number; at: number };

export type TakeResult = { allowed: boolean; bucket: Bucket; retryAfterSec: number };

/** Token bucket: `capacity` burst, refilled at `perSec` tokens per second. `now` in ms. */
export function take(
  bucket: Bucket | null,
  now: number,
  capacity: number,
  perSec: number,
): TakeResult {
  const prev = bucket ?? { tokens: capacity, at: now };
  const elapsed = Math.max(0, now - prev.at) / 1000;
  const tokens = Math.min(capacity, prev.tokens + elapsed * perSec);
  if (tokens >= 1)
    return { allowed: true, bucket: { tokens: tokens - 1, at: now }, retryAfterSec: 0 };
  return {
    allowed: false,
    bucket: { tokens, at: now },
    retryAfterSec: Math.ceil((1 - tokens) / perSec),
  };
}
