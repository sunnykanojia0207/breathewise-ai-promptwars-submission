import { NextResponse } from "next/server";
import { z } from "zod";
import { AI_LANGUAGES, AI_STYLES, AI_PROMPT_VERSION } from "@/contracts/ai/shared";
import { AI_FAILURE_META, buildProblem, type AiFailureCode } from "@/contracts/errors";
import { journeyCompareInputSchema } from "@/contracts/journey";
import { requestWhatIf } from "@/services/ai/what-if";
import { buildFallback } from "@/services/ai/fallback";
import type { WhatIfComparisonSummary } from "@/domain/what-if-briefing";
import type { AiLanguage } from "@/contracts/ai/shared";

/**
 * POST /api/ai/what-if — AI-4 What-if Planner (Phase 3.9, ADR-038).
 *
 * The body carries **two original journey inputs** — `previous` and `current` — and
 * nothing else. There is no field for a comparison, an output, a delta, an exposure
 * value, an emissions value, a fare difference or a score, so a caller cannot hand
 * the model a number the engine would not have produced: the route recomputes both
 * comparisons with `compareJourneys`, from one provider and one clock (OD-3.22).
 *
 * What the route guarantees:
 *  - OD-3.25: two comparisons of **different distances** are not a what-if, so the
 *    body is rejected with `400` and no explanation is generated;
 *  - handled failures answer `200` with the deterministic fallback (ADR-034 pattern);
 *    only a rejected request (`400`) and the local rate guard (`429`) are transport
 *    errors;
 *  - every response is `no-store` and carries the server-owned `comparisonSummary`;
 *  - no GET. A what-if is a computation over two inputs, not a resource.
 */

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const bodySchema = z
  .object({
    language: z.enum(AI_LANGUAGES).default("en"),
    style: z.enum(AI_STYLES).default("plain"),
    // Verbatim: the same closed schema the screen and the engine already parse.
    previous: journeyCompareInputSchema,
    current: journeyCompareInputSchema,
  })
  .strict()
  .refine((body) => body.previous.distanceKm === body.current.distanceKm, {
    message: "previous and current must describe the same distance",
    path: ["current", "distanceKm"],
  });

function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return NextResponse.json(body, {
    status,
    headers: { "cache-control": "no-store", ...headers },
  });
}

function problem(code: Parameters<typeof buildProblem>[0], detail: string) {
  const body = buildProblem(code, detail);
  return json(body, body.status);
}

/** Handled failures are content; a spent minute is the only one a reader can act on. */
function statusForWhatIf(code: AiFailureCode | null): number {
  if (code === "RATE_LIMITED") return 429;
  if (code === "INVALID_INPUT") return 400;
  return 200;
}

/** The envelope for "the source would not describe these two comparisons". */
function unavailable(language: AiLanguage) {
  const fallback = buildFallback({
    workflow: "what-if",
    code: "AIR_QUALITY_UNAVAILABLE",
    language,
    evidenceIds: [],
  });
  return json({
    workflow: "what-if",
    generated: false,
    fallbackUsed: true,
    meta: { generated: false, fallback: true, model: null, promptVersion: AI_PROMPT_VERSION },
    answer: null,
    fallback,
    failureCode: "AIR_QUALITY_UNAVAILABLE",
    code: "AIR_QUALITY_UNAVAILABLE",
    retryable: AI_FAILURE_META.AIR_QUALITY_UNAVAILABLE.retryable,
    bundleId: null,
    comparisonSummary: null,
  });
}

export async function POST(request: Request) {
  const raw = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) {
    return problem("INVALID_INPUT", parsed.error.issues[0]?.message ?? "Invalid request body");
  }

  const body = parsed.data;

  let result: Awaited<ReturnType<typeof requestWhatIf>>;
  try {
    result = await requestWhatIf({
      previous: body.previous,
      current: body.current,
      language: body.language,
      style: body.style,
    });
  } catch {
    // A pipeline fault is not an input error: the honest answer is the shared
    // "data unavailable" fallback with `200`, exactly as a source outage is.
    return unavailable(body.language);
  }

  if (!result.ok) return unavailable(body.language);

  const output = result.output;
  const summary: WhatIfComparisonSummary = result.summary;

  const headers: Record<string, string> = {};
  if (output.failureCode === "RATE_LIMITED") {
    headers["retry-after"] = String(output.retryAfterSeconds);
  }

  return json(
    {
      workflow: "what-if",
      generated: output.meta.generated,
      fallbackUsed: output.meta.fallback,
      meta: output.meta,
      answer: output.answer,
      fallback: output.fallback,
      failureCode: output.failureCode,
      code: output.failureCode,
      retryable: output.failureCode ? AI_FAILURE_META[output.failureCode].retryable : false,
      bundleId: output.bundleId,
      comparisonSummary: summary,
    },
    statusForWhatIf(output.failureCode),
    headers,
  );
}
