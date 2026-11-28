import "server-only";

import { z } from "zod";
import { canonicalise, contentId } from "@/lib/canonical-json";
import {
  AI_LANGUAGES,
  AI_STYLES,
  AI_PROMPT_VERSION,
  AI_WORKFLOWS,
  aiWorkflowSchema,
  EVIDENCE_SCOPES,
  EVIDENCE_ID_PATTERN,
  MAX_HISTORY_ENTRIES,
  MAX_HISTORY_ENTRY_LENGTH,
  MAX_QUESTION_LENGTH,
  type AiLanguage,
  type AiStyle,
  type AiWorkflow,
  type EvidenceScope,
} from "@/contracts/ai/shared";
import type { GuardFailure } from "@/contracts/errors";
import { displayTime } from "@/services/ai/display-time";

/**
 * The only way an AI context bundle is built (Phase 3.4, OD-3.5).
 *
 * Three boundaries are enforced here, and nowhere else:
 *
 *  1. **Allowlist**: only typed, closed records enter. Strict Zod objects mean a
 *     raw provider payload, a fixture, a local-storage record, a ledger entry or a
 *     room plan is rejected rather than trimmed — nothing untyped can be smuggled
 *     in "just for the prompt".
 *  2. **Scope**: an evidence id must belong to a scope its workflow may use, so a
 *     briefing can never cite a journey and a coach can never cite the community
 *     brief.
 *  3. **Privacy**: household facts are attached only when the reader has enabled
 *     *both* `aiNarration` and `shareHouseholdContext`; otherwise the key is absent
 *     from the object entirely (not `{}`, not `null`). A question is capped at 500
 *     characters and history at 6 × 2000. No name, address, diagnosis or account
 *     field exists in the schema at all.
 */

export { AI_WORKFLOWS, aiWorkflowSchema, type AiWorkflow };

/** Which evidence scopes each workflow may cite. Closed on purpose. */
export const WORKFLOW_SCOPES: Record<AiWorkflow, readonly EvidenceScope[]> = {
  briefing: ["aq", "band", "rule"],
  copilot: ["aq", "band", "rule", "indoor", "journey", "community"],
  "indoor-coach": ["indoor", "band", "rule"],
  "what-if": ["aq", "band", "journey"],
};

export const DATA_KINDS = ["measured", "modelled", "estimated"] as const;

const evidenceItemSchema = z
  .object({
    id: z.string().min(4).max(64).regex(EVIDENCE_ID_PATTERN),
    scope: z.enum(EVIDENCE_SCOPES),
    label: z.string().min(2).max(64),
    kind: z.enum(DATA_KINDS),
    /** `null` for a categorical fact (a band name), never `0` as a stand-in. */
    value: z.number().finite().nullable(),
    unit: z.string().min(1).max(16).nullable(),
    /**
     * A display time in IST, not an ISO timestamp: a live answer copied the raw
     * value into prose, and the model can only copy what the bundle carries.
     */
    at: z.string().min(10).max(32).transform(displayTime),
    isDemo: z.boolean(),
    resolution: z.string().min(2).max(64).nullable(),
    limitationCodes: z.array(z.string().min(2).max(48)).max(6),
  })
  .strict();

const ruleItemSchema = z
  .object({
    id: z
      .string()
      .min(4)
      .max(64)
      .regex(EVIDENCE_ID_PATTERN)
      .refine((value) => value.startsWith("rule.")),
    scope: z.literal("rule"),
    ruleId: z
      .string()
      .min(3)
      .max(49)
      .regex(/^[a-z][a-z0-9_-]{2,48}$/),
    period: z.enum(["morning", "afternoon", "evening", "indoor"]).nullable(),
  })
  .strict();

const householdSchema = z
  .object({
    sensitiveMember: z.boolean(),
    indoorCombustion: z.boolean(),
    hasPurifier: z.boolean(),
    kitchenExhaust: z.enum(["yes", "sometimes", "no"]),
    focus: z.enum(["outdoor", "indoor", "cost"]),
  })
  .strict();

const consentSchema = z
  .object({ aiNarration: z.boolean(), shareHouseholdContext: z.boolean() })
  .strict();

export type AiEvidenceItem = z.infer<typeof evidenceItemSchema>;
export type AiRuleItem = z.infer<typeof ruleItemSchema>;
export type AiBundleItem = AiEvidenceItem | AiRuleItem;
export type AiHouseholdFacts = z.infer<typeof householdSchema>;

export interface AiContextBundle {
  workflow: AiWorkflow;
  language: AiLanguage;
  style: AiStyle;
  promptVersion: typeof AI_PROMPT_VERSION;
  /** The moment the bundle describes, from the validated snapshot — never `Date.now`. */
  at: string;
  question: string | null;
  history: readonly string[];
  items: readonly AiBundleItem[];
  /** Absent — not empty — when household sharing is off. */
  household?: AiHouseholdFacts;
  /** Stable content id; the answer cache keys on it (never on the raw question). */
  id: string;
}

export interface AiContextInput {
  workflow: AiWorkflow;
  language: AiLanguage;
  style?: AiStyle;
  at: string;
  evidence: readonly unknown[];
  rules?: readonly unknown[];
  question?: string | null;
  history?: readonly string[];
  consent: { aiNarration: boolean; shareHouseholdContext: boolean };
  household?: unknown;
}

export type AiContextResult =
  { ok: true; bundle: AiContextBundle } | { ok: false; failures: GuardFailure[] };

export { canonicalise };

export function bundleId(bundle: Omit<AiContextBundle, "id">): string {
  return contentId(bundle);
}

/** Normalises the question: trimmed, no control characters, length-checked. */
export function normaliseQuestion(question: string | null | undefined): string | null {
  if (question == null) return null;
  const trimmed = question.replace(/\s+/g, " ").trim();
  if (trimmed.length === 0) return null;
  return trimmed;
}

export function buildAiContext(input: AiContextInput): AiContextResult {
  const failures: GuardFailure[] = [];
  const fail = (failure: GuardFailure): AiContextResult => ({
    ok: false,
    failures: [...failures, failure],
  });

  const workflow = aiWorkflowSchema.safeParse(input.workflow);
  if (!workflow.success) return fail("schema_invalid");
  const language = z.enum(AI_LANGUAGES).safeParse(input.language);
  if (!language.success) return fail("schema_invalid");
  const style = z.enum(AI_STYLES).safeParse(input.style ?? "standard");
  if (!style.success) return fail("schema_invalid");

  const at = z.string().min(10).max(32).safeParse(input.at);
  if (!at.success) return fail("schema_invalid");

  const allowed = new Set<EvidenceScope>(WORKFLOW_SCOPES[input.workflow]);

  // Scope first, so a foreign id reports as foreign rather than malformed.
  for (const candidate of input.evidence) {
    const rawScope = (candidate as { scope?: unknown } | null)?.scope;
    if (typeof rawScope === "string" && !allowed.has(rawScope as EvidenceScope)) {
      return { ok: false, failures: ["evidence_foreign_scope"] };
    }
  }

  const items: AiBundleItem[] = [];
  for (const candidate of input.evidence) {
    const parsed = evidenceItemSchema.safeParse(candidate);
    if (!parsed.success) return fail("schema_invalid");
    if (!allowed.has(parsed.data.scope)) return fail("evidence_foreign_scope");
    items.push(parsed.data);
  }
  for (const candidate of input.rules ?? []) {
    const parsed = ruleItemSchema.safeParse(candidate);
    if (!parsed.success) return fail("schema_invalid");
    items.push(parsed.data);
  }

  const seen = new Set<string>();
  for (const item of items) {
    if (seen.has(item.id)) return fail("evidence_duplicate");
    seen.add(item.id);
  }

  const question = normaliseQuestion(input.question);
  if (question !== null && question.length > MAX_QUESTION_LENGTH) return fail("schema_invalid");

  const history = (input.history ?? [])
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
  if (history.length > MAX_HISTORY_ENTRIES) return fail("schema_invalid");
  if (history.some((entry) => entry.length > MAX_HISTORY_ENTRY_LENGTH))
    return fail("schema_invalid");

  const consent = consentSchema.safeParse(input.consent);
  if (!consent.success) return fail("schema_invalid");

  const base = {
    workflow: workflow.data,
    language: language.data,
    style: style.data,
    promptVersion: AI_PROMPT_VERSION,
    at: displayTime(at.data),
    question,
    history,
    items,
  } satisfies Omit<AiContextBundle, "id" | "household">;

  let bundle: Omit<AiContextBundle, "id">;
  if (consent.data.aiNarration && consent.data.shareHouseholdContext && input.household != null) {
    const household = householdSchema.safeParse(input.household);
    if (!household.success) return fail("schema_invalid");
    bundle = { ...base, household: household.data };
  } else {
    // The key must not exist at all: an empty object would still tell a model
    // "there is a household", which is a fact the reader did not consent to share.
    bundle = base;
  }

  return { ok: true, bundle: { ...bundle, id: bundleId(bundle) } };
}
