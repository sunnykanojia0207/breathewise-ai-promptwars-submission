import { NextResponse } from "next/server";
import { copilotRequestSchema, type CopilotScope } from "@/contracts/ai/copilot";
import { AI_FAILURE_META, buildProblem } from "@/contracts/errors";
import { getCommunityBrief } from "@/services/community";
import { getTodayResult, SnapshotUnavailableError } from "@/services/today";
import type { CurrentTodayView } from "@/domain/today";
import type { ProviderObservation } from "@/services/air-quality/provider";
import type { DataMode } from "@/services/air-quality/snapshot";
import type { CommunityBrief } from "@/contracts/community";
import { requestCopilot } from "@/services/ai/copilot";
import { buildFallback } from "@/services/ai/fallback";

/**
 * POST /api/ai/copilot — AI-2 Copilot (Phase 3.7, OD-3.12/3.13/3.14).
 *
 * One request, one complete JSON response. There is no SSE, no `text/event-stream`,
 * no partial frame and no pseudo-streaming: the answer is validated in full before
 * the client renders a character of it (OD-3.12).
 *
 * What the route guarantees:
 *  - **the server owns the facts.** `scope` selects which *server-derived* bundle is
 *    used (`today` from `getTodayResult`; `community` from `getCommunityBrief` over the
 *    same view). The body has no field for a concentration, band, threshold, source,
 *    forecast point, rule or action id;
 *  - **history is user-role only.** The schema rejects `role: "assistant"` with `400`
 *    before any bundle is built, because text the app appears to have said is the most
 *    persuasive context a model can receive (R-67);
 *  - **nothing can enable a model.** `AI_ENABLED` is read only from the validated
 *    environment inside the client module; the body is closed and tested against
 *    `aiEnabled`/`mode`;
 *  - handled failures answer `200` with the deterministic fallback and a precise reason
 *    code; only a rejected request (`400`) and the rate guard (`429`) are transport
 *    errors.
 */

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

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

/** Handled failures are content, not transport errors (OD-3.12). */
function statusForCopilot(code: string | null): number {
  if (code === "RATE_LIMITED") return 429;
  if (code === "INVALID_INPUT") return 400;
  return 200;
}

/**
 * No current observation means no narration: a fallback, never an estimate. The
 * reason code says exactly why, and the body has no `answer` field.
 */
function unavailable(scope: CopilotScope, language: "en" | "hi") {
  const fallback = buildFallback({
    workflow: "copilot",
    code: "AIR_QUALITY_UNAVAILABLE",
    language,
  });
  return json({
    workflow: "copilot",
    scope,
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
    failureCode: "AIR_QUALITY_UNAVAILABLE",
    code: "AIR_QUALITY_UNAVAILABLE",
    retryable: true,
    bundleId: null,
  });
}

export async function POST(request: Request) {
  const raw = await request.json().catch(() => null);
  const parsed = copilotRequestSchema.safeParse(raw);
  if (!parsed.success) {
    return problem("INVALID_INPUT", parsed.error.issues[0]?.message ?? "Invalid request body");
  }

  const body = parsed.data;

  let view: CurrentTodayView;
  let observation: ProviderObservation | null = null;
  let dataMode: DataMode | undefined;
  let brief: CommunityBrief | null = null;
  try {
    const result = await getTodayResult({});
    if (result.view.currency !== "current") return unavailable(body.scope, body.language);
    view = result.view;
    observation = result.snapshot.observation;
    dataMode = result.snapshot.dataMode;

    if (body.scope === "community") {
      const community = await getCommunityBrief({});
      // A community answer needs a current brief: an expired one would describe a
      // window that no longer applies.
      if (!community.ok) return unavailable(body.scope, body.language);
      if (community.brief.currency !== "current") return unavailable(body.scope, body.language);
      brief = community.brief;
    }
  } catch (error) {
    if (!(error instanceof SnapshotUnavailableError)) throw error;
    return unavailable(body.scope, body.language);
  }

  const output = await requestCopilot({
    question: body.question,
    scope: body.scope,
    language: body.language,
    style: body.style,
    history: body.history.map((entry) => entry.text),
    ...(body.household === undefined ? {} : { household: body.household }),
    view,
    observation,
    ...(dataMode === undefined ? {} : { dataMode }),
    ...(brief === null ? {} : { brief }),
  });

  const headers: Record<string, string> = {};
  if (output.failureCode === "RATE_LIMITED") {
    headers["retry-after"] = String(output.retryAfterSeconds);
  }

  return json(
    {
      workflow: "copilot",
      scope: body.scope,
      generated: output.meta.generated,
      fallbackUsed: output.meta.fallback,
      meta: output.meta,
      answer: output.answer,
      fallback: output.fallback,
      failureCode: output.failureCode,
      code: output.failureCode,
      retryable: output.failureCode ? AI_FAILURE_META[output.failureCode].retryable : false,
      bundleId: output.bundleId,
    },
    statusForCopilot(output.failureCode),
    headers,
  );
}
