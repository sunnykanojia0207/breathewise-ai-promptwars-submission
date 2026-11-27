import { NextResponse } from "next/server";
import { z } from "zod";
import { getEnv } from "@/lib/env";
import { COMMUNITY_AREAS } from "@/contracts/community";
import {
  COMMUNITY_BRIEF_BUCKET,
  communityBriefLimiter,
  type RateLimitDecision,
} from "@/lib/rate-limit";
import { getCommunityBrief } from "@/services/community";
import { DATA_SCENARIOS, type DataScenario } from "@/services/air-quality/scenarios";

export const dynamic = "force-dynamic";

/**
 * GET /api/community/brief?area=mumbai — the Community Clean-Air Brief
 * (contract: docs/API.md §3.2).
 *
 * Read-only projection of `getCommunityBrief`, the same service `/community`
 * renders, so the screen and the JSON cannot describe different air. There is no
 * POST, no body, no cookie read, no profile, and no field a caller can use to send
 * a forecast value in.
 *
 * `no-store` on every response: a forecast sample must never be cached as if it
 * were a reading, and a freshness label must never be cached at all.
 */
const baseQuery = z
  .object({
    area: z.enum(COMMUNITY_AREAS).default("mumbai"),
  })
  .strict();

const devQuery = baseQuery.extend({
  /** Development-only. Rejected as an unknown key in production by `baseQuery`. */
  scenario: z.enum(DATA_SCENARIOS).optional(),
});

const RATE_HEADERS = (decision: RateLimitDecision) => ({
  "x-ratelimit-limit": String(decision.limit),
  "x-ratelimit-remaining": String(decision.remaining),
  "x-ratelimit-reset": String(Math.ceil(decision.resetAt / 1000)),
});

function problem(
  status: number,
  code: string,
  title: string,
  detail: string,
  extra: Record<string, unknown> = {},
) {
  return NextResponse.json(
    { type: "about:blank", title, status, code, detail, retryable: status >= 500, ...extra },
    {
      status,
      headers: { "content-type": "application/problem+json", "cache-control": "no-store" },
    },
  );
}

function invalidQuery(message: string) {
  return problem(400, "INVALID_INPUT", "Invalid query", message);
}

export async function GET(request: Request) {
  const env = getEnv();
  const dev = env.NODE_ENV !== "production";
  const url = new URL(request.url);
  const query = Object.fromEntries(url.searchParams);
  const parsed = (dev ? devQuery : baseQuery).safeParse(query);

  if (!parsed.success) {
    return invalidQuery(parsed.error.issues[0]?.message ?? "Bad query");
  }

  const decision = communityBriefLimiter.check(COMMUNITY_BRIEF_BUCKET);
  if (!decision.allowed) {
    const limited = problem(
      429,
      "RATE_LIMITED",
      "Too many requests",
      "This endpoint allows 30 requests a minute. Wait for the window to reset.",
    );
    limited.headers.set("retry-after", String(decision.retryAfterSeconds));
    for (const [key, value] of Object.entries(RATE_HEADERS(decision))) {
      limited.headers.set(key, value);
    }
    return limited;
  }

  // Development-only; in production `scenario` is not part of the schema at all.
  const scenario = (dev && "scenario" in parsed.data ? parsed.data.scenario : undefined) as
    DataScenario | undefined;

  let result;
  try {
    result = await getCommunityBrief({ scenario });
  } catch {
    // An unexpected application error is a server fault, not source unavailability.
    // No stack trace, no provider internals, no fallback value.
    return problem(
      500,
      "INTERNAL_ERROR",
      "Brief unavailable",
      "The community brief could not be built. Nothing was changed; try again.",
    );
  }

  if (!result.ok) {
    return problem(
      503,
      "COMMUNITY_SOURCE_UNAVAILABLE",
      "Community brief unavailable",
      result.detail,
      {
        reason: "source_unavailable",
        provider: result.meta.provider,
        freshness: result.meta.freshness,
        clock: result.meta.clock,
        isDemo: true,
        // The action library is still guidance; this response carries no forecast.
        usableForCurrentGuidance: false,
      },
    );
  }

  return NextResponse.json(
    { data: result.brief, meta: result.meta },
    { headers: { "cache-control": "no-store", ...RATE_HEADERS(decision) } },
  );
}
