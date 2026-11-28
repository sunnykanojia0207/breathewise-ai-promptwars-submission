import "server-only";

import {
  AI_FAILURE_META,
  GUARD_TO_FAILURE,
  type AiFailureCode,
  type GuardFailure,
} from "@/contracts/errors";
import { AI_PROMPT_VERSION, type AiMeta } from "@/contracts/ai/shared";
import { buildAiContext, type AiContextInput } from "@/services/ai/context";
import { getAiClient, requestGeneration } from "@/services/ai/client";
import { answerCacheKey, getCachedAnswer, setCachedAnswer } from "@/services/ai/cache";
import { buildFallback, type FallbackAnswer } from "@/services/ai/fallback";
import {
  firstUnmatchedNumber,
  guardAnswer,
  schemaIssuePaths,
  type GuardBundle,
  type WorkflowAnswer,
} from "@/services/ai/guards";
import { buildPrompt } from "@/services/ai/prompt";
import { checkAiRateLimit } from "@/services/ai/rate-limit";
import { logAiEvent } from "@/services/ai/telemetry";
import { getEnv } from "@/lib/env";

/**
 * The AI request path, in one place: consent-checked context → rate guard → cache
 * → (only if enabled) one model attempt → schema → guards → validated answer or a
 * deterministic fallback.
 *
 * In this build step 4 is always skipped (`AI_ENABLED=false`), so the function
 * returns a fallback with `generated:false` without constructing a client or making
 * a request. Nothing in the pipeline can produce a number: the context bundle only
 * carries values that deterministic code already computed.
 */

export type AiAnswerInput = Omit<AiContextInput, "now"> & { at: string };

export interface AiAnswerOutput {
  answer: WorkflowAnswer | null;
  fallback: FallbackAnswer | null;
  meta: AiMeta;
  status: number;
  failureCode: AiFailureCode | null;
  guardFailures: readonly GuardFailure[];
  cacheHit: boolean;
  bundleId: string | null;
  retryAfterSeconds: number;
}

const CONTEXT_TO_FAILURE: Record<GuardFailure, AiFailureCode> = {
  schema_invalid: "INVALID_INPUT",
  answer_empty: "INVALID_INPUT",
  evidence_unknown: "INVALID_INPUT",
  evidence_duplicate: "INVALID_INPUT",
  evidence_foreign_scope: "INVALID_INPUT",
  numeric_not_in_bundle: "INVALID_INPUT",
  unit_mismatch: "INVALID_INPUT",
  priority_mismatch: "INVALID_INPUT",
  universal_verdict: "INVALID_INPUT",
  identifier_leak: "INVALID_INPUT",
};

const EMPTY_META: AiMeta = {
  generated: false,
  fallback: true,
  model: null,
  promptVersion: AI_PROMPT_VERSION,
};

export interface AiAnswerOptions {
  nowMs?: number;
  perMinute?: number;
  perDay?: number;
}

export async function answerWithAi(
  input: AiAnswerInput,
  options: AiAnswerOptions = {},
): Promise<AiAnswerOutput> {
  const nowMs = options.nowMs ?? Date.now();
  const env = getEnv();

  const limit = checkAiRateLimit({
    workflow: input.workflow,
    nowMs,
    perMinute: options.perMinute ?? env.AI_RATE_LIMIT_PER_MIN,
    ...(options.perDay === undefined ? {} : { perDay: options.perDay }),
  });

  const context = buildAiContext(input);
  if (!context.ok) {
    const code = CONTEXT_TO_FAILURE[context.failures[0] ?? "schema_invalid"];
    logAiEvent({
      event: "ai.request",
      workflow: input.workflow,
      outcome: "context_rejected",
      failureCode: code,
      guardFailure: context.failures[0],
      generated: false,
      promptVersion: AI_PROMPT_VERSION,
      language: input.language,
    });
    return {
      answer: null,
      fallback: buildFallback({
        workflow: input.workflow,
        code,
        language: input.language,
      }),
      meta: EMPTY_META,
      status: AI_FAILURE_META[code].status,
      failureCode: code,
      guardFailures: context.failures,
      cacheHit: false,
      bundleId: null,
      retryAfterSeconds: limit.retryAfterSeconds,
    };
  }

  const bundle = context.bundle;
  const evidenceIds = bundle.items.map((item) => item.id);

  if (!limit.allowed) {
    logAiEvent({
      event: "ai.request",
      workflow: bundle.workflow,
      outcome: "rate_limited",
      failureCode: "RATE_LIMITED",
      generated: false,
      promptVersion: AI_PROMPT_VERSION,
      language: bundle.language,
      evidenceCount: evidenceIds.length,
    });
    return {
      answer: null,
      fallback: buildFallback({
        workflow: bundle.workflow,
        code: "RATE_LIMITED",
        language: bundle.language,
        evidenceIds,
      }),
      meta: EMPTY_META,
      status: AI_FAILURE_META.RATE_LIMITED.status,
      failureCode: "RATE_LIMITED",
      guardFailures: [],
      cacheHit: false,
      bundleId: bundle.id,
      retryAfterSeconds: limit.retryAfterSeconds,
    };
  }

  const key = answerCacheKey({
    workflow: bundle.workflow,
    bundleId: bundle.id,
    language: bundle.language,
    style: bundle.style,
  });
  const cached = getCachedAnswer<WorkflowAnswer>(key, nowMs);
  if (cached) {
    logAiEvent({
      event: "ai.request",
      workflow: bundle.workflow,
      outcome: "cache_hit",
      generated: true,
      cacheHit: true,
      promptVersion: AI_PROMPT_VERSION,
      language: bundle.language,
      evidenceCount: evidenceIds.length,
    });
    return {
      answer: cached,
      fallback: null,
      meta: {
        generated: true,
        fallback: false,
        model: env.GEMINI_MODEL,
        promptVersion: AI_PROMPT_VERSION,
      },
      status: 200,
      failureCode: null,
      guardFailures: [],
      cacheHit: true,
      bundleId: bundle.id,
      retryAfterSeconds: 0,
    };
  }

  const client = getAiClient();
  if (client.status === "disabled") {
    logAiEvent({
      event: "ai.request",
      workflow: bundle.workflow,
      outcome: "disabled",
      failureCode: client.failureCode,
      generated: false,
      cacheHit: false,
      promptVersion: AI_PROMPT_VERSION,
      language: bundle.language,
      evidenceCount: evidenceIds.length,
    });
    return {
      answer: null,
      fallback: buildFallback({
        workflow: bundle.workflow,
        code: client.failureCode,
        language: bundle.language,
        evidenceIds,
      }),
      meta: EMPTY_META,
      status: AI_FAILURE_META[client.failureCode].status,
      failureCode: client.failureCode,
      guardFailures: [],
      cacheHit: false,
      bundleId: bundle.id,
      retryAfterSeconds: 0,
    };
  }

  const started = nowMs;
  const outcome = await requestGeneration(buildPrompt(bundle));
  const durationMs = Math.max(0, Date.now() - started);

  const finishWith = (
    code: AiFailureCode,
    guardFailures: readonly GuardFailure[] = [],
    diagnostics: Record<string, string> = {},
  ) => {
    logAiEvent({
      event: "ai.request",
      workflow: bundle.workflow,
      outcome: "fallback",
      failureCode: code,
      guardFailure: guardFailures[0],
      generated: false,
      promptVersion: AI_PROMPT_VERSION,
      language: bundle.language,
      model: env.GEMINI_MODEL,
      evidenceCount: evidenceIds.length,
      durationMs,
      ...diagnostics,
    });
    const output: AiAnswerOutput = {
      answer: null,
      fallback: buildFallback({
        workflow: bundle.workflow,
        code,
        language: bundle.language,
        evidenceIds,
      }),
      meta: EMPTY_META,
      status: AI_FAILURE_META[code].status,
      failureCode: code,
      guardFailures,
      cacheHit: false,
      bundleId: bundle.id,
      retryAfterSeconds: 0,
    };
    return output;
  };

  if (!outcome.ok) return finishWith(outcome.failureCode ?? "PROVIDER_UNAVAILABLE");

  let candidate: unknown;
  try {
    candidate = JSON.parse(outcome.text ?? "");
  } catch {
    // A parse failure has no field paths; say so rather than guessing a shape.
    return finishWith("AI_INVALID_OUTPUT", ["schema_invalid"], { issuePaths: "json_parse" });
  }

  const guardBundle: GuardBundle = {
    workflow: bundle.workflow,
    items: bundle.items.map((item) =>
      "value" in item
        ? {
            id: item.id,
            scope: item.scope,
            ...(item.value === null ? {} : { value: item.value }),
            ...(item.unit === null ? {} : { unit: item.unit }),
          }
        : { id: item.id, scope: item.scope },
    ),
  };
  const guarded = guardAnswer(guardBundle, candidate);
  if (!guarded.ok) {
    const code = GUARD_TO_FAILURE[guarded.failures[0] ?? "schema_invalid"];
    // Field names only (never a value), so a production rejection is diagnosable
    // without logging anything the model wrote.
    // Field names and, for an unmatched number, the token itself: both are the
    // model's own output, never the reader's words. Enough to fix a prompt without
    // logging a prompt, a question or a household answer.
    const diagnostics: Record<string, string> = {};
    if (
      guarded.failures.includes("schema_invalid") ||
      guarded.failures.includes("identifier_leak")
    ) {
      diagnostics["issuePaths"] = schemaIssuePaths(guardBundle, candidate).join(",") || "(none)";
    }
    if (guarded.failures.includes("numeric_not_in_bundle")) {
      const stray = firstUnmatchedNumber(guardBundle, candidate);
      if (stray) {
        diagnostics["numberToken"] = stray.unit ? `${stray.raw} ${stray.unit}` : stray.raw;
        // Preview and development only: production logs stay name-only.
        if (process.env.VERCEL_ENV !== "production") {
          diagnostics["numberContext"] = stray.context.replace(/\s+/g, " ").slice(0, 42);
        }
      }
    }
    return finishWith(code, guarded.failures, diagnostics);
  }

  setCachedAnswer(key, guarded.answer, nowMs);
  logAiEvent({
    event: "ai.request",
    workflow: bundle.workflow,
    outcome: "generated",
    generated: true,
    cacheHit: false,
    promptVersion: AI_PROMPT_VERSION,
    language: bundle.language,
    model: env.GEMINI_MODEL,
    evidenceCount: evidenceIds.length,
    durationMs,
  });
  return {
    answer: guarded.answer,
    fallback: null,
    meta: {
      generated: true,
      fallback: false,
      model: env.GEMINI_MODEL,
      promptVersion: AI_PROMPT_VERSION,
    },
    status: 200,
    failureCode: null,
    guardFailures: [],
    cacheHit: false,
    bundleId: bundle.id,
    retryAfterSeconds: 0,
  };
}
