/**
 * AI error + failure contracts (Phase 3.4).
 *
 * Two different things live here and must not be confused:
 *
 *  - a **problem code** is what an HTTP response or a log event carries. It is a
 *    closed set, it has one status and one retryability, and it never contains a
 *    provider message, a stack trace, a prompt or a payload;
 *  - a **failure code** is the reason the deterministic fallback was chosen. Every
 *    failure code maps to exactly one fallback template per workflow per locale
 *    (`src/services/ai/fallback.ts`), so a reader always gets a specific, honest
 *    sentence instead of a generic error.
 *
 * `AI_REFUSED` and `AI_DISABLED` are deliberately *not* errors: a refusal is a
 * careful answer and a disabled model is the state of this build. Both return 200
 * and `generated: false`.
 */

import { z } from "zod";

export const AI_FAILURE_CODES = [
  "INVALID_INPUT",
  "RATE_LIMITED",
  "AI_DISABLED",
  "AI_TIMEOUT",
  "AI_INVALID_OUTPUT",
  "AI_REFUSED",
  "AIR_QUALITY_UNAVAILABLE",
  "PROVIDER_UNAVAILABLE",
] as const;

export type AiFailureCode = (typeof AI_FAILURE_CODES)[number];

export const aiFailureCodeSchema = z.enum(AI_FAILURE_CODES);

interface FailureMeta {
  /** HTTP status when this code ends a request. */
  status: 200 | 400 | 429 | 502 | 503 | 504;
  retryable: boolean;
  /** `false` when the response still carries a usable deterministic answer. */
  isError: boolean;
}

export const AI_FAILURE_META: Record<AiFailureCode, FailureMeta> = {
  INVALID_INPUT: { status: 400, retryable: false, isError: true },
  RATE_LIMITED: { status: 429, retryable: true, isError: true },
  AI_DISABLED: { status: 200, retryable: false, isError: false },
  AI_TIMEOUT: { status: 504, retryable: true, isError: true },
  AI_INVALID_OUTPUT: { status: 502, retryable: true, isError: true },
  AI_REFUSED: { status: 200, retryable: false, isError: false },
  AIR_QUALITY_UNAVAILABLE: { status: 503, retryable: true, isError: true },
  PROVIDER_UNAVAILABLE: { status: 503, retryable: true, isError: true },
};

/**
 * Guard failures. Each one is a *specific* observation about a candidate answer,
 * not a generic "invalid". The value is what a log event may say; the candidate
 * text itself is never logged.
 */
export const GUARD_FAILURES = [
  "schema_invalid",
  "answer_empty",
  "evidence_unknown",
  "evidence_duplicate",
  "evidence_foreign_scope",
  "numeric_not_in_bundle",
  "unit_mismatch",
  "priority_mismatch",
  /** Phase 3.9 (OD-3.24): a what-if answer asserted a universal verdict. */
  "universal_verdict",
  /** The prose printed an internal evidence id (e.g. `aq.cleanest`) instead of words. */
  "identifier_leak",
] as const;

export type GuardFailure = (typeof GUARD_FAILURES)[number];

export const guardFailureSchema = z.enum(GUARD_FAILURES);

/** The failure code the fallback selector uses for each guard observation. */
export const GUARD_TO_FAILURE: Record<GuardFailure, AiFailureCode> = {
  schema_invalid: "AI_INVALID_OUTPUT",
  answer_empty: "AI_INVALID_OUTPUT",
  evidence_unknown: "AI_INVALID_OUTPUT",
  evidence_duplicate: "AI_INVALID_OUTPUT",
  evidence_foreign_scope: "AI_INVALID_OUTPUT",
  numeric_not_in_bundle: "AI_INVALID_OUTPUT",
  unit_mismatch: "AI_INVALID_OUTPUT",
  priority_mismatch: "AI_INVALID_OUTPUT",
  universal_verdict: "AI_INVALID_OUTPUT",
  identifier_leak: "AI_INVALID_OUTPUT",
};

/**
 * The problem envelope shared with the rest of the API (docs/API.md §1:
 * `application/problem+json`, `no-store`, no internals).
 */
export interface ProblemBody {
  type: "about:blank";
  title: string;
  status: number;
  code: string;
  detail: string;
  retryable: boolean;
}

const PROBLEM_TITLE: Record<AiFailureCode, string> = {
  INVALID_INPUT: "Invalid request",
  RATE_LIMITED: "Too many requests",
  AI_DISABLED: "AI is not configured",
  AI_TIMEOUT: "AI request timed out",
  AI_INVALID_OUTPUT: "AI output rejected",
  AI_REFUSED: "Outside what this build can answer",
  AIR_QUALITY_UNAVAILABLE: "Air quality data unavailable",
  PROVIDER_UNAVAILABLE: "AI provider unavailable",
};

/**
 * Builds the body only; the route wraps it. Keeping `next/server` out of the
 * contract layer is what lets the same codes be asserted in unit tests.
 */
export function buildProblem(code: AiFailureCode, detail: string): ProblemBody {
  const meta = AI_FAILURE_META[code];
  return {
    type: "about:blank",
    title: PROBLEM_TITLE[code],
    status: meta.status,
    code,
    detail,
    retryable: meta.retryable,
  };
}

/** True for the codes that mean "no generated text exists at all". */
export function isFailureError(code: AiFailureCode): boolean {
  return AI_FAILURE_META[code].isError;
}
