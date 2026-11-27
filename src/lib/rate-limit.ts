/**
 * A shared, in-process fixed-window rate guard.
 *
 * What it protects: a read-only JSON endpoint that assembles a brief from one
 * on-disk fixture. What it is not: authentication, a quota system, or a substitute
 * for the upstream daily counter described in `docs/DATA_SOURCES_AND_LICENSING.md`.
 *
 * Privacy: the guard keeps a counter per named bucket and nothing else. It never
 * stores, logs or forwards an IP address, a cookie, a user agent or a request body.
 * Buckets are named by the route ("community-brief"), not by the caller, so there is
 * no per-person record to leak — and one client cannot be singled out.
 *
 * Scope: memory is per server process. A multi-instance deployment would need a
 * shared store; that is recorded as a limitation rather than pretended away.
 */

export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  /** Epoch milliseconds when the current window resets. */
  resetAt: number;
  retryAfterSeconds: number;
}

interface Bucket {
  count: number;
  windowStart: number;
}

export interface RateLimiterOptions {
  /** Requests allowed per window. */
  limit: number;
  windowMs: number;
  /** Injectable for tests; production passes the request time. */
  now?: () => number;
}

export interface RateLimiter {
  check(bucket: string): RateLimitDecision;
  /** Test/ops seam: drop a bucket's state. */
  reset(bucket?: string): void;
}

export function createRateLimiter({ limit, windowMs, now }: RateLimiterOptions): RateLimiter {
  if (!Number.isInteger(limit) || limit < 1) throw new TypeError("rate limit must be >= 1");
  if (!Number.isInteger(windowMs) || windowMs < 1) {
    throw new TypeError("rate window must be >= 1 ms");
  }

  const buckets = new Map<string, Bucket>();
  const clock = now ?? (() => Date.now());

  return {
    check(bucket) {
      const at = clock();
      const existing = buckets.get(bucket);

      if (!existing || at - existing.windowStart >= windowMs) {
        buckets.set(bucket, { count: 1, windowStart: at });
        return {
          allowed: true,
          limit,
          remaining: limit - 1,
          resetAt: at + windowMs,
          retryAfterSeconds: 0,
        };
      }

      existing.count += 1;
      const remaining = Math.max(0, limit - existing.count);
      const resetAt = existing.windowStart + windowMs;
      return {
        allowed: existing.count <= limit,
        limit,
        remaining,
        resetAt,
        retryAfterSeconds: Math.max(1, Math.ceil((resetAt - at) / 1000)),
      };
    },
    reset(bucket) {
      if (bucket === undefined) buckets.clear();
      else buckets.delete(bucket);
    },
  };
}

/** 30 briefs per minute is far above a reader and far below a scrape. */
export const COMMUNITY_BRIEF_RATE_LIMIT = { limit: 30, windowMs: 60_000 } as const;

export const communityBriefLimiter = createRateLimiter(COMMUNITY_BRIEF_RATE_LIMIT);

export const COMMUNITY_BRIEF_BUCKET = "community-brief";
