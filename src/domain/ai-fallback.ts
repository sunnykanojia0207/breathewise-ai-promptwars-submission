/**
 * Deterministic fallback (Phase 3.4; moved to the domain in Phase 3.5).
 *
 * It lives in `domain/` because the trust surfaces that render it are UI code, and
 * UI code must not import a service (`eslint` `no-restricted-imports`). The
 * composition is pure text from the dictionaries, so the domain is where it
 * belongs; `src/services/ai/fallback.ts` re-exports it for server callers.
 *
 * There is no such thing as "AI failed, show nothing". Every failure code resolves
 * to a fixed pair of sentences — one about *why*, one about *what this build shows
 * instead* — per workflow and per language, all in the dictionary. The result is
 * structurally different from generated content (`kind: "fallback"`, `generated:
 * false`, `model: null`) so the UI cannot render it as if a model wrote it.
 *
 * Two properties are testable and tested:
 *  - no fallback text contains a digit, a percentage or a unit, so a fallback can
 *    never invent a value;
 *  - the (workflow × code × language) matrix produces a distinct, non-empty string
 *    for all 64 combinations, so the selector cannot silently degrade to one
 *    generic message.
 */

import type { AiFailureCode } from "@/contracts/errors";
import type { AiLanguage, AiWorkflow } from "@/contracts/ai/shared";
import { AI_PROMPT_VERSION } from "@/contracts/ai/shared";
import { createTranslator, type MessageKey } from "@/lib/i18n";

const CODE_KEY: Record<AiFailureCode, MessageKey> = {
  INVALID_INPUT: "ai.fallback.invalidInput",
  RATE_LIMITED: "ai.fallback.rateLimited",
  AI_DISABLED: "ai.fallback.disabled",
  AI_TIMEOUT: "ai.fallback.timeout",
  AI_INVALID_OUTPUT: "ai.fallback.invalidOutput",
  AI_REFUSED: "ai.fallback.refused",
  AIR_QUALITY_UNAVAILABLE: "ai.fallback.dataUnavailable",
  PROVIDER_UNAVAILABLE: "ai.fallback.providerUnavailable",
};

const WORKFLOW_KEY: Record<AiWorkflow, MessageKey> = {
  briefing: "ai.fallback.workflow.briefing",
  copilot: "ai.fallback.workflow.copilot",
  "indoor-coach": "ai.fallback.workflow.indoorCoach",
  "what-if": "ai.fallback.workflow.whatIf",
};

export interface FallbackAnswer {
  kind: "fallback";
  workflow: AiWorkflow;
  code: AiFailureCode;
  language: AiLanguage;
  /** Why this fallback was chosen, in the reader's language. */
  reason: string;
  /** What the reader sees instead. */
  body: string;
  limitation: string;
  /** Ids copied from the validated bundle only; never constructed here. */
  evidenceIds: readonly string[];
  generated: false;
  fallback: true;
  model: null;
  promptVersion: typeof AI_PROMPT_VERSION;
}

export interface FallbackInput {
  workflow: AiWorkflow;
  code: AiFailureCode;
  language: AiLanguage;
  evidenceIds?: readonly string[];
}

/** The three sentences on their own — used by tests and by any surface that only needs text. */
export function fallbackText(input: FallbackInput): {
  reason: string;
  body: string;
  limitation: string;
} {
  const t = createTranslator(input.language);
  return {
    reason: t(CODE_KEY[input.code]),
    body: t(WORKFLOW_KEY[input.workflow]),
    limitation: t("ai.fallback.limitation"),
  };
}

export function buildFallback(input: FallbackInput): FallbackAnswer {
  const text = fallbackText(input);
  return {
    kind: "fallback",
    workflow: input.workflow,
    code: input.code,
    language: input.language,
    reason: text.reason,
    body: text.body,
    limitation: text.limitation,
    evidenceIds: [...(input.evidenceIds ?? [])],
    generated: false,
    fallback: true,
    model: null,
    promptVersion: AI_PROMPT_VERSION,
  };
}

/** The workflow keys, exported so the copy test can walk the whole matrix. */
export const FALLBACK_WORKFLOW_KEYS = WORKFLOW_KEY;
export const FALLBACK_CODE_KEYS = CODE_KEY;
