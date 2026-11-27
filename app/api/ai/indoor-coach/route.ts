import { NextResponse } from "next/server";
import { z } from "zod";
import { AI_LANGUAGES, AI_STYLES } from "@/contracts/ai/shared";
import { AI_FAILURE_META, buildProblem, type AiFailureCode } from "@/contracts/errors";
import { indoorInputSchema } from "@/contracts/indoor";
import { getTodayResult } from "@/services/today";
import type { CurrentTodayView } from "@/domain/today";
import { requestIndoorCoach } from "@/services/ai/indoor-coach";
import type { IndoorPlanSummary } from "@/domain/indoor-briefing";

/**
 * POST /api/ai/indoor-coach — AI-3 Indoor Coach (Phase 3.8, ADR-037).
 *
 * One request, one complete JSON document. The body carries **original inputs only**:
 * the five indoor/household answers and the optional HVAC answer, in the plan's own
 * vocabulary. There is no field for a plan, an action id, a tier, a room dimension, a
 * volume, a CADR or an ACH value, so a caller cannot describe a plan the engine would
 * not produce — the route rebuilds it with `buildIndoorPlan`.
 *
 * What the route guarantees:
 *  - the engine runs **here**, once, from validated inputs (never a second engine);
 *  - room dimensions, volume and CADR never leave the browser (OD-3.16), so they can
 *    never appear in a bundle, a cache key or a log line;
 *  - the bundle carries at most six actions in deterministic plan order (OD-3.18) and
 *    the response says so in a server-owned `planSummary`;
 *  - an unavailable outdoor sample removes the band item and still answers (OD-3.19);
 *  - handled failures answer `200` with the deterministic fallback; only a rejected
 *    request (`400`) and the local rate guard (`429`) are transport errors.
 */

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const bodySchema = z
  .object({
    language: z.enum(AI_LANGUAGES).default("en"),
    style: z.enum(AI_STYLES).default("plain"),
    // Verbatim: the same closed schema the screen and the domain already parse.
    inputs: indoorInputSchema,
  })
  .strict();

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
function statusForCoach(code: AiFailureCode | null): number {
  if (code === "RATE_LIMITED") return 429;
  if (code === "INVALID_INPUT") return 400;
  return 200;
}

const EMPTY_SUMMARY: IndoorPlanSummary = { actionCount: 0, bundleActions: 0, actionIds: [] };

export async function POST(request: Request) {
  const raw = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) {
    return problem("INVALID_INPUT", parsed.error.issues[0]?.message ?? "Invalid request body");
  }

  const body = parsed.data;

  // OD-3.19: a stale or missing outdoor sample removes the cross-reference; it must
  // not block indoor guidance, because the plan does not depend on it.
  let view: CurrentTodayView | null = null;
  try {
    const result = await getTodayResult({});
    if (result.view.currency === "current") view = result.view;
  } catch {
    view = null;
  }

  const at = view?.clock.effectiveAt ?? new Date().toISOString();

  let summary: IndoorPlanSummary = EMPTY_SUMMARY;
  try {
    const result = await requestIndoorCoach({
      inputs: body.inputs,
      language: body.language,
      style: body.style,
      view,
      at,
    });
    summary = result.summary;
    const output = result.output;

    const headers: Record<string, string> = {};
    if (output.failureCode === "RATE_LIMITED") {
      headers["retry-after"] = String(output.retryAfterSeconds);
    }

    return json(
      {
        workflow: "indoor-coach",
        generated: output.meta.generated,
        fallbackUsed: output.meta.fallback,
        meta: output.meta,
        answer: output.answer,
        fallback: output.fallback,
        failureCode: output.failureCode,
        code: output.failureCode,
        retryable: output.failureCode ? AI_FAILURE_META[output.failureCode].retryable : false,
        bundleId: output.bundleId,
        planSummary: summary,
      },
      statusForCoach(output.failureCode),
      headers,
    );
  } catch {
    // A rejected input should already have been caught by `bodySchema`; anything else
    // here is a pipeline fault, and the honest answer is the shared problem envelope.
    return problem("AIR_QUALITY_UNAVAILABLE", "The indoor plan could not be rebuilt");
  }
}
