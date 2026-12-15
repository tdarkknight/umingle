import "server-only";

/**
 * Fixed-window in-memory rate limiter.
 * LIMITATION: state lives in one process. With several server instances, move
 * this to Redis (e.g. Upstash) so limits are shared. Documented in README.
 */
type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

export function rateLimit(key: string, limit: number, windowMs: number, now = Date.now()) {
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    if (buckets.size > 10_000) sweep(now);
    return { ok: true as const, remaining: limit - 1 };
  }
  if (bucket.count >= limit) {
    return { ok: false as const, retryAfterMs: bucket.resetAt - now };
  }
  bucket.count++;
  return { ok: true as const, remaining: limit - bucket.count };
}

function sweep(now: number) {
  for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
}

export function resetRateLimits() {
  buckets.clear();
}
