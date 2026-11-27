/**
 * AI rate guard (Phase 3.4).
 *
 * Six requests per minute and a separate daily cap. The bucket key is the workflow
 * alone — never an IP address, a cookie or a query parameter — which is why adding
 * `?n=1` or a body field cannot buy another request. This is a **load guard, not a
 * security control** (R-48): the counters live in this process, so a second server
 * instance has its own budget. Replacing it with a shared store is a Phase 4 task
 * and is tracked, not silently pretended.
 */

export const AI_RATE_LIMIT_PER_MINUTE = 6;
export const AI_RATE_LIMIT_PER_DAY = 200;
export const AI_RATE_WINDOW_MS = 60_000;
export const AI_DAY_MS = 24 * 60 * 60 * 1000;

interface Bucket {
  /** Timestamps inside the current minute window. */
  stamps: number[];
  /** Start of the counted day and how many requests it has seen. */
  dayStart: number;
  dayCount: number;
}

const buckets = new Map<string, Bucket>();

export interface RateLimitInput {
  workflow: string;
  nowMs?: number;
  perMinute?: number;
  perDay?: number;
}

export interface RateLimitResult {
  allowed: boolean;
  /** Seconds until the next request may be attempted (`Retry-After`). */
  retryAfterSeconds: number;
  remainingMinute: number;
  remainingDay: number;
  limit: "minute" | "day" | null;
}

export function checkAiRateLimit(input: RateLimitInput): RateLimitResult {
  const nowMs = input.nowMs ?? Date.now();
  const perMinute = input.perMinute ?? AI_RATE_LIMIT_PER_MINUTE;
  const perDay = input.perDay ?? AI_RATE_LIMIT_PER_DAY;
  const bucket = buckets.get(input.workflow) ?? { stamps: [], dayStart: nowMs, dayCount: 0 };

  if (nowMs - bucket.dayStart >= AI_DAY_MS) {
    bucket.dayStart = nowMs;
    bucket.dayCount = 0;
  }
  bucket.stamps = bucket.stamps.filter((stamp) => nowMs - stamp < AI_RATE_WINDOW_MS);

  const minuteFull = bucket.stamps.length >= perMinute;
  const dayFull = bucket.dayCount >= perDay;
  if (minuteFull || dayFull) {
    buckets.set(input.workflow, bucket);
    const oldest = bucket.stamps[0] ?? nowMs;
    const retryAfterSeconds = minuteFull
      ? Math.max(1, Math.ceil((AI_RATE_WINDOW_MS - (nowMs - oldest)) / 1000))
      : Math.max(1, Math.ceil((AI_DAY_MS - (nowMs - bucket.dayStart)) / 1000));
    return {
      allowed: false,
      retryAfterSeconds,
      remainingMinute: Math.max(0, perMinute - bucket.stamps.length),
      remainingDay: Math.max(0, perDay - bucket.dayCount),
      limit: minuteFull ? "minute" : "day",
    };
  }

  bucket.stamps.push(nowMs);
  bucket.dayCount += 1;
  buckets.set(input.workflow, bucket);
  return {
    allowed: true,
    retryAfterSeconds: 0,
    remainingMinute: Math.max(0, perMinute - bucket.stamps.length),
    remainingDay: Math.max(0, perDay - bucket.dayCount),
    limit: null,
  };
}

/** Test/preview helper. Not called by application code. */
export function resetAiRateLimitForTests(): void {
  buckets.clear();
}
