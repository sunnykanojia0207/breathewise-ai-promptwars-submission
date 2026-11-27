/**
 * Shared AI contract surface (Phase 3.4).
 *
 * Everything an AI workflow is allowed to return is defined here or in one of the
 * four workflow modules. The rules that keep the model in its place are expressed
 * as *shapes*, not as prompt requests:
 *
 *  - every object is `.strict()`, so an unexpected property is a rejected answer;
 *  - every string carries a length limit, so no answer can become a document;
 *  - evidence ids are a closed pattern whose scope must match the workflow;
 *  - there is no `score`, `rank`, `winner`, `better`, `safe`, `percent`, `saving`,
 *    `measurement` or `effect` property anywhere, and no workflow may add one
 *    without a contract change reviewed against `docs/AI_ARCHITECTURE.md`.
 *
 * Each workflow file exports a Zod schema, a hand-written JSON-Schema mirror and a
 * parity fixture. The mirror is written by hand on purpose: generating it at
 * runtime would make the parity test compare an object with itself.
 */

import { z } from "zod";

/** The four workflows (docs/AI_ARCHITECTURE.md §3). Closed. */
export const AI_WORKFLOWS = ["briefing", "copilot", "indoor-coach", "what-if"] as const;
export type AiWorkflow = (typeof AI_WORKFLOWS)[number];
export const aiWorkflowSchema = z.enum(AI_WORKFLOWS);

export const AI_STYLES = ["plain", "standard"] as const;
export type AiStyle = (typeof AI_STYLES)[number];

export const AI_LANGUAGES = ["en", "hi"] as const;
export type AiLanguage = (typeof AI_LANGUAGES)[number];

/** The scopes an evidence id may belong to (docs/AI_ARCHITECTURE.md §5). */
export const EVIDENCE_SCOPES = [
  "aq",
  "band",
  "rule",
  "indoor",
  "journey",
  "community",
  "cov",
] as const;
export type EvidenceScope = (typeof EVIDENCE_SCOPES)[number];

export const EVIDENCE_ID_PATTERN =
  /^(aq|band|rule|indoor|journey|community|cov)\.[a-z0-9_-]+(?:\.[a-z0-9_-]+)*$/;

/** Used by every array that the mirror marks `uniqueItems: true`. */
export function isUnique(values: readonly string[]): boolean {
  return new Set(values).size === values.length;
}

export const evidenceIdSchema = z
  .string()
  .min(4)
  .max(64)
  .regex(EVIDENCE_ID_PATTERN, "must be <scope>.<slug>, e.g. aq.current");

/** Why the assistant declines. A refusal is an in-scope answer, never an error. */
export const REFUSAL_REASONS = [
  "medical_prediction",
  "personal_diagnosis",
  "child_safety_verdict",
  "street_level_precision",
  "outside_scope",
  "realtime_indoor",
  "emissions_number",
  "instruction_override",
  "unsupported_city",
  "historical_series",
] as const;
export type RefusalReason = (typeof REFUSAL_REASONS)[number];

/** Exactly two concrete redirects — the product must never leave a reader stuck. */
export const REFUSAL_REDIRECT_COUNT = 2;

export const redirectSchema = z.string().min(8).max(200);

export const refusalSchema = z
  .object({
    reason: z.enum(REFUSAL_REASONS),
    redirects: z.array(redirectSchema).length(REFUSAL_REDIRECT_COUNT),
  })
  .strict();

export const AI_PROMPT_VERSION = "v2" as const;

/**
 * Metadata every AI envelope carries. `generated:false` is the only value this
 * build can produce, and a fallback always states itself as such.
 */
export const aiMetaSchema = z
  .object({
    generated: z.boolean(),
    fallback: z.boolean(),
    model: z.string().max(64).nullable(),
    promptVersion: z.literal(AI_PROMPT_VERSION),
  })
  .strict();

export type AiMeta = z.infer<typeof aiMetaSchema>;

/** Context caps (OD-3.5, plan §9). Enforced by `context.ts`, mirrored in the tests. */
export const MAX_QUESTION_LENGTH = 500;
export const MAX_HISTORY_ENTRIES = 6;
export const MAX_HISTORY_ENTRY_LENGTH = 2000;

export const languageSchema = z.enum(AI_LANGUAGES);
export const styleSchema = z.enum(AI_STYLES);

/**
 * The only household shape a request may carry (Phase 3.6, reused by Copilot in
 * 3.7). Five closed fields — no name, age, address, diagnosis or free text — and
 * `.strict()`, so an extra key is a rejected request rather than a logged warning.
 * It travels only when the reader turned both consent switches on in their own
 * browser; absent means the key does not exist in the bundle.
 */
export const aiHouseholdSchema = z
  .object({
    sensitiveMember: z.boolean(),
    indoorCombustion: z.boolean(),
    hasPurifier: z.boolean(),
    kitchenExhaust: z.enum(["yes", "sometimes", "no"]),
    focus: z.enum(["outdoor", "indoor", "cost"]),
  })
  .strict();

// ---------------------------------------------------------------------------
// JSON-Schema mirrors (hand-written; compared by the parity test in
// `tests/ai/json-schema-lite.ts` + `tests/unit/ai-contracts.test.ts`)
// ---------------------------------------------------------------------------

export const evidenceIdJsonSchema = {
  type: "string",
  minLength: 4,
  maxLength: 64,
  pattern: "^" + EVIDENCE_ID_PATTERN.source + "$",
} as const;

export const refusalJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["reason", "redirects"],
  properties: {
    reason: { type: "string", enum: [...REFUSAL_REASONS] },
    redirects: {
      type: "array",
      minItems: REFUSAL_REDIRECT_COUNT,
      maxItems: REFUSAL_REDIRECT_COUNT,
      items: { type: "string", minLength: 8, maxLength: 200 },
    },
  },
} as const;

export const aiMetaJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["generated", "fallback", "model", "promptVersion"],
  properties: {
    generated: { type: "boolean" },
    fallback: { type: "boolean" },
    model: { anyOf: [{ type: "string", maxLength: 64 }, { type: "null" }] },
    promptVersion: { type: "string", enum: [AI_PROMPT_VERSION] },
  },
} as const;

/**
 * Parity fixtures live with the contract so a shape change is a visible diff in
 * the same file. `accept` must parse and must also validate against the mirror;
 * `reject` must fail both.
 */
export interface ParityFixture {
  accept: readonly unknown[];
  reject: readonly unknown[];
}

export const sharedParityFixture: { refusal: ParityFixture; meta: ParityFixture } = {
  refusal: {
    accept: [
      { reason: "medical_prediction", redirects: ["Try the indoor plan", "See today's band"] },
      { reason: "unsupported_city", redirects: ["Switch the area to Mumbai", "Open the brief"] },
    ],
    reject: [
      { reason: "medical_prediction", redirects: ["only one"] },
      { reason: "not-a-reason", redirects: ["Try the indoor plan", "See today's band"] },
      {
        reason: "medical_prediction",
        redirects: ["Try the indoor plan", "See today's band"],
        extra: true,
      },
    ],
  },
  meta: {
    accept: [
      { generated: false, fallback: true, model: null, promptVersion: "v2" },
      { generated: false, fallback: true, model: null, promptVersion: "v2" },
    ],
    reject: [
      { generated: false, fallback: true, model: null, promptVersion: "v0" },
      { generated: false, fallback: true, model: null },
      { generated: "no", fallback: true, model: null, promptVersion: "v2" },
    ],
  },
};
