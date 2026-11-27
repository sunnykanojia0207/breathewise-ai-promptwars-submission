import { NextResponse } from "next/server";
import { z } from "zod";
import { AI_LANGUAGES, AI_STYLES } from "@/contracts/ai/shared";
import { AI_FAILURE_META, buildProblem } from "@/contracts/errors";
import { getTodayResult, SnapshotUnavailableError } from "@/services/today";
import type { CurrentTodayView } from "@/domain/today";
import type { ProviderObservation } from "@/services/air-quality/provider";
import type { DataMode } from "@/services/air-quality/snapshot";
import { briefingFactsId, requestBriefing } from "@/services/ai/briefing";
import { buildFallback } from "@/services/ai/fallback";

/**
 * POST /api/ai/briefing — AI-1 Daily Briefing (Phase 3.6, OD-3.7).
 *
 * One request, one complete JSON response, validated before anything renders: no
 * SSE, no partial frames, no client-side streaming state.
 *
 * What it guarantees in this build:
 *
 *  - `AI_ENABLED=false`, so no client is constructed and the answer is the
 *    deterministic fallback with `generated:false` — the product degrades, it does
 *    not error;
 *  - the facts come from `getTodayResult`, the same view the Today screen renders.
 *    The body's `factsId` is recomputed and compared, so a request built for
 *    another day, area or observation is `400`, never narrated;
 *  - nothing in the body can enable a model call: the schema is closed, and
 *    `AI_ENABLED` is read from the validated environment only;
 *  - household facts are optional, closed-enum and absent when not asserted;
 *  - every response is `no-store`, and the shared rate guard answers `429`.
 */

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const householdSchema = z
  .object({
    sensitiveMember: z.boolean(),
    indoorCombustion: z.boolean(),
    hasPurifier: z.boolean(),
    kitchenExhaust: z.enum(["yes", "sometimes", "no"]),
    focus: z.enum(["outdoor", "indoor", "cost"]),
  })
  .strict();

const bodySchema = z
  .object({
    factsId: z.string().min(8).max(64),
    language: z.enum(AI_LANGUAGES).default("en"),
    style: z.enum(AI_STYLES).default("standard"),
    household: householdSchema.optional(),
  })
  .strict();

/**
 * Briefing answers `200` for every *handled* failure — a timeout, an invalid model
 * output, a guard rejection or a spent budget all still leave the reader with the
 * deterministic briefing, and an HTTP error would suggest the screen is broken when
 * it is complete. Only a rejected request (`400`) and the local rate guard (`429`)
 * are transport errors. Copilot maps failures to their own statuses instead,
 * because a question the reader typed deserves an explicit "not attempted" (429).
 */
function statusForBriefing(code: string | null): number {
  if (code === "RATE_LIMITED") return 429;
  if (code === "INVALID_INPUT") return 400;
  return 200;
}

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

/**
 * No current observation, or an observation that no longer describes this hour:
 * a fallback, never an estimate. Briefing answers `200` here on purpose — the
 * reader asked for an explanation of a screen that is already complete without it
 * — and the reason code says exactly why the fallback is showing.
 */
function unavailable(language: "en" | "hi", reason: "AIR_QUALITY_UNAVAILABLE") {
  const fallback = buildFallback({ workflow: "briefing", code: reason, language });
  return json({
    workflow: "briefing",
    generated: false,
    fallbackUsed: true,
    meta: {
      generated: false,
      fallback: true,
      model: null,
      promptVersion: fallback.promptVersion,
    },
    answer: null,
    fallback,
    failureCode: reason,
    code: reason,
    retryable: false,
    bundleId: null,
    factsId: null,
  });
}

export async function POST(request: Request) {
  const raw = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) {
    return problem("INVALID_INPUT", parsed.error.issues[0]?.message ?? "Invalid request body");
  }

  let view: CurrentTodayView;
  let observation: ProviderObservation | null = null;
  let dataMode: DataMode | undefined;
  try {
    const result = await getTodayResult({});
    if (result.view.currency !== "current") {
      return unavailable(parsed.data.language, "AIR_QUALITY_UNAVAILABLE");
    }
    view = result.view;
    observation = result.snapshot.observation;
    dataMode = result.snapshot.dataMode;
  } catch (error) {
    if (!(error instanceof SnapshotUnavailableError)) throw error;
    return unavailable(parsed.data.language, "AIR_QUALITY_UNAVAILABLE");
  }

  const factsId = briefingFactsId(view);
  if (parsed.data.factsId !== factsId) {
    // A facts id from another day, another area or another observation is not a
    // slightly stale request: it describes a screen this answer would not be about.
    return problem(
      "INVALID_INPUT",
      "factsId does not match the current facts. Reload the page and try again.",
    );
  }

  const output = await requestBriefing({
    view,
    observation,
    ...(dataMode === undefined ? {} : { dataMode }),
    language: parsed.data.language,
    style: parsed.data.style,
    ...(parsed.data.household === undefined ? {} : { household: parsed.data.household }),
  });

  const headers: Record<string, string> = {};
  if (output.failureCode === "RATE_LIMITED") {
    headers["retry-after"] = String(output.retryAfterSeconds);
  }

  return json(
    {
      workflow: "briefing",
      generated: output.meta.generated,
      fallbackUsed: output.meta.fallback,
      meta: output.meta,
      answer: output.answer,
      fallback: output.fallback,
      failureCode: output.failureCode,
      code: output.failureCode,
      retryable: output.failureCode ? AI_FAILURE_META[output.failureCode].retryable : false,
      bundleId: output.bundleId,
      factsId,
    },
    statusForBriefing(output.failureCode),
    headers,
  );
}
