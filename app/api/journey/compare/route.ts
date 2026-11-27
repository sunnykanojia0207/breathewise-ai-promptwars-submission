import { NextResponse } from "next/server";
import { z } from "zod";
import { getEnv } from "@/lib/env";
import { journeyCompareInputSchema } from "@/contracts/journey";
import { getJourneyComparison } from "@/services/journey";
import { DATA_SCENARIOS, type DataScenario } from "@/services/air-quality/scenarios";

export const dynamic = "force-dynamic";

/**
 * POST /api/journey/compare (contract: docs/API.md §3.1).
 *
 * The body carries only a departure instant, a distance, 2–4 canonical modes, an
 * optional single duration and optional per-mode fares. It cannot carry a
 * forecast, an anchor, a band, a threshold, a freshness label or a household
 * profile: `journeyCompareInputSchema` is strict and has no field for them, and
 * the forecast is loaded server-side from the same snapshot the Today page uses.
 *
 * Every response is `no-store`: the anchor depends on the departure instant, and a
 * comparison must never be replayed as a cached reading.
 */

const baseQuery = z.object({}).strict();

/** Development-only clock/provider scenarios, exactly as `/api/air-quality` uses. */
const devQuery = baseQuery.extend({ scenario: z.enum(DATA_SCENARIOS).optional() });

type ProblemCode =
  | "INVALID_INPUT"
  | "JOURNEY_SOURCE_UNAVAILABLE"
  | "JOURNEY_METADATA_UNAVAILABLE"
  | "INTERNAL_ERROR";

function problem(
  status: number,
  code: ProblemCode,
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

function invalidJourney(message: string, issues?: { path: string; message: string }[]) {
  return problem(400, "INVALID_INPUT", "Invalid journey", message, issues ? { issues } : {});
}

export async function POST(request: Request) {
  const env = getEnv();
  const dev = env.NODE_ENV !== "production";
  const url = new URL(request.url);
  const query = Object.fromEntries(url.searchParams);
  const parsedQuery = (dev ? devQuery : baseQuery).safeParse(query);

  if (!parsedQuery.success) {
    return invalidJourney(parsedQuery.error.issues[0]?.message ?? "Unknown query parameter");
  }

  const scenario = (
    dev && "scenario" in parsedQuery.data ? parsedQuery.data.scenario : undefined
  ) as DataScenario | undefined;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return invalidJourney("The request body must be valid JSON.");
  }

  const parsed = journeyCompareInputSchema.safeParse(body);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    }));
    return invalidJourney(issues[0]?.message ?? "The journey was rejected.", issues);
  }

  let result;
  try {
    result = await getJourneyComparison(parsed.data, { scenario });
  } catch {
    // An unexpected application error is a server fault, not source unavailability:
    // 500 says "the build failed", while 503 is reserved for a source that cannot
    // answer. No stack trace, no provider internals, no fallback number either way.
    return problem(
      500,
      "INTERNAL_ERROR",
      "Comparison unavailable",
      "The comparison could not be computed. Nothing was changed; try again.",
    );
  }

  if (!result.ok) {
    const metadata = result.reason === "forecast_metadata_unavailable";
    return problem(
      503,
      metadata ? "JOURNEY_METADATA_UNAVAILABLE" : "JOURNEY_SOURCE_UNAVAILABLE",
      metadata ? "Forecast period unknown" : "Forecast unavailable",
      result.detail,
      {
        reason: result.reason,
        isDemo: true,
        provider: result.meta.provider,
        freshness: result.meta.freshness,
        clock: result.meta.clock,
        forecast: result.meta.forecast,
        // Explicit: no exposure, no category and no numeric fallback is served.
        exposureUsable: false,
      },
    );
  }

  return NextResponse.json(
    { data: result.output, meta: result.meta },
    { headers: { "cache-control": "no-store" } },
  );
}
