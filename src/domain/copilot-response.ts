import {
  copilotResponseSchema,
  type CopilotAnswer,
  type CopilotResponse,
  type CopilotScope,
} from "@/contracts/ai/copilot";
import { AI_FAILURE_CODES, type AiFailureCode } from "@/contracts/errors";
import { EVIDENCE_ID_PATTERN, type EvidenceScope } from "@/contracts/ai/shared";
import type { FallbackAnswer } from "@/domain/ai-fallback";

/**
 * Reading a Copilot response, safely (Phase 3.7, OD-3.12).
 *
 * The transport is one JSON document, so there is exactly one place where an
 * untrusted body becomes something the UI may render — and it is here. Nothing
 * downstream may look at `body` again: an answer that fails the contract is not
 * half-rendered, it is discarded and the deterministic fallback is shown instead.
 *
 * Two rules are structural:
 *  - text fields are strings and are rendered as text (never as HTML, never as a
 *    link). The shape has no field for markup, so there is nothing to sanitise;
 *  - an evidence id survives only if it is structurally valid **and** belongs to a
 *    scope the selected scope may use. The server already checks membership in the
 *    bundle it built; this is the client's own narrower allowlist, so a chip can
 *    never describe the indoor plan in a community answer.
 */

export type CopilotRefusal = Extract<CopilotResponse, { refusal: unknown }>["refusal"];

export type CopilotEnvelope =
  | { kind: "answer"; answer: CopilotAnswer; evidenceIds: string[] }
  | { kind: "refusal"; refusal: CopilotRefusal }
  | {
      kind: "fallback";
      fallback: FallbackAnswer;
      failureCode: AiFailureCode;
      retryable: boolean;
      evidenceIds: string[];
    }
  | { kind: "malformed"; failureCode: AiFailureCode; retryable: boolean };

/** Which evidence scopes each Copilot scope may cite. Narrower than the workflow list. */
export const SCOPE_EVIDENCE_SCOPES: Record<CopilotScope, readonly EvidenceScope[]> = {
  today: ["aq", "band", "rule"],
  community: ["aq", "band", "community"],
};

/** Prior user turns are trimmed to the contract's six, newest last. */
export const MAX_HISTORY_TURNS = 6;

function isFailureCode(value: unknown): value is AiFailureCode {
  return typeof value === "string" && (AI_FAILURE_CODES as readonly string[]).includes(value);
}

function scopeOfId(id: string): EvidenceScope | null {
  const scope = id.split(".")[0];
  return scope === "aq" ||
    scope === "band" ||
    scope === "rule" ||
    scope === "indoor" ||
    scope === "journey" ||
    scope === "community" ||
    scope === "cov"
    ? scope
    : null;
}

/**
 * Keep only ids this scope may render. `bundleIds` is the allowed set the caller
 * derived; an id outside it produces no chip at all rather than a broken one.
 */
export function scopedEvidenceIds(
  ids: readonly unknown[],
  scope: CopilotScope,
  bundleIds?: readonly string[],
): string[] {
  const allowed = SCOPE_EVIDENCE_SCOPES[scope];
  const bundle = bundleIds === undefined ? null : new Set(bundleIds);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of ids) {
    if (typeof raw !== "string") continue;
    if (!EVIDENCE_ID_PATTERN.test(raw)) continue;
    const idScope = scopeOfId(raw);
    if (idScope === null || !allowed.includes(idScope)) continue;
    if (bundle !== null && !bundle.has(raw)) continue;
    if (seen.has(raw)) continue;
    seen.add(raw);
    out.push(raw);
  }
  return out;
}

function readFallback(value: unknown): FallbackAnswer | null {
  const record = (value ?? null) as Record<string, unknown> | null;
  if (!record || record.kind !== "fallback") return null;
  const evidenceIds = Array.isArray(record.evidenceIds)
    ? record.evidenceIds.filter((id): id is string => typeof id === "string")
    : [];
  if (typeof record.reason !== "string" || typeof record.body !== "string") return null;
  return { ...(record as unknown as FallbackAnswer), evidenceIds };
}

/**
 * One guarded read of the response body. Every branch is explicit; an unknown shape
 * becomes `malformed` (rendered as the "could not answer" state), never a guess.
 */
export function readCopilotEnvelope(body: unknown, scope: CopilotScope): CopilotEnvelope {
  const record = (body ?? null) as Record<string, unknown> | null;
  if (!record) return { kind: "malformed", failureCode: "PROVIDER_UNAVAILABLE", retryable: true };

  const failureCode = isFailureCode(record.failureCode)
    ? record.failureCode
    : isFailureCode(record.code)
      ? record.code
      : null;
  const retryable = record.retryable === true;

  const parsed = copilotResponseSchema.safeParse(record.answer);
  if (parsed.success) {
    if ("refusal" in parsed.data) return { kind: "refusal", refusal: parsed.data.refusal };
    return {
      kind: "answer",
      answer: parsed.data,
      evidenceIds: scopedEvidenceIds(parsed.data.evidenceIds, scope),
    };
  }

  const fallback = readFallback(record.fallback);
  if (fallback !== null) {
    return {
      kind: "fallback",
      fallback,
      failureCode: failureCode ?? "PROVIDER_UNAVAILABLE",
      retryable,
      evidenceIds: scopedEvidenceIds(fallback.evidenceIds, scope),
    };
  }

  return {
    kind: "malformed",
    failureCode: failureCode ?? "AI_INVALID_OUTPUT",
    retryable,
  };
}

/** `retry-after` in seconds, clamped to something a person can wait for. */
export function readRetryAfter(header: string | null): number {
  const seconds = Number(header);
  if (!Number.isFinite(seconds) || seconds <= 0) return 60;
  return Math.min(Math.ceil(seconds), 300);
}
