/**
 * AI-2 Copilot answer contract (docs/AI_ARCHITECTURE.md §3).
 *
 * Two shapes, never one with optional everything: a normal answer, or a refusal
 * that must carry exactly two redirects. A refusal is a *successful* response, so
 * there is no way to express "I refused" as an error the UI could swallow.
 */

import { z } from "zod";
import {
  AI_LANGUAGES,
  AI_STYLES,
  aiHouseholdSchema,
  evidenceIdJsonSchema,
  evidenceIdSchema,
  isUnique,
  refusalSchema,
  type ParityFixture,
} from "@/contracts/ai/shared";

export const copilotAnswerSchema = z
  .object({
    directAnswer: z.string().min(20).max(400),
    why: z.array(z.string().min(8).max(220)).max(4),
    limitation: z.string().min(10).max(200),
    evidenceIds: z.array(evidenceIdSchema).min(1).max(6).refine(isUnique, "must be unique"),
  })
  .strict();

export const copilotRefusalSchema = z.object({ refusal: refusalSchema }).strict();

/** Either an evidence-bound answer or a refusal — never a hybrid. */
export const copilotResponseSchema = z.union([copilotAnswerSchema, copilotRefusalSchema]);

export type CopilotAnswer = z.infer<typeof copilotAnswerSchema>;
export type CopilotRefusal = z.infer<typeof copilotRefusalSchema>;
export type CopilotResponse = z.infer<typeof copilotResponseSchema>;

const evidenceIdsJsonSchema = {
  type: "array",
  minItems: 1,
  maxItems: 6,
  uniqueItems: true,
  items: evidenceIdJsonSchema,
} as const;

export const copilotResponseJsonSchema = {
  anyOf: [
    {
      type: "object",
      additionalProperties: false,
      required: ["directAnswer", "why", "limitation", "evidenceIds"],
      properties: {
        directAnswer: { type: "string", minLength: 20, maxLength: 400 },
        why: {
          type: "array",
          minItems: 0,
          maxItems: 4,
          items: { type: "string", minLength: 8, maxLength: 220 },
        },
        limitation: { type: "string", minLength: 10, maxLength: 200 },
        evidenceIds: evidenceIdsJsonSchema,
      },
    },
    {
      type: "object",
      additionalProperties: false,
      required: ["refusal"],
      properties: {
        refusal: {
          type: "object",
          additionalProperties: false,
          required: ["reason", "redirects"],
          properties: {
            reason: {
              type: "string",
              enum: [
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
              ],
            },
            redirects: {
              type: "array",
              minItems: 2,
              maxItems: 2,
              items: { type: "string", minLength: 8, maxLength: 200 },
            },
          },
        },
      },
    },
  ],
} as const;

export const copilotParityFixture: ParityFixture = {
  accept: [
    {
      directAnswer:
        "The next twelve hours stay in the moderate range, easing after the evening peak.",
      why: ["The forecast peaks around 15:00 and falls after 18:00."],
      limitation: "Regional model grid; this is a forecast, not a measurement.",
      evidenceIds: ["aq.current", "band.current"],
    },
    {
      directAnswer:
        "Two coordinated actions keep the household load low without an equipment purchase.",
      why: [],
      limitation: "Actions are prioritisation, not a measured effect.",
      evidenceIds: ["rule.ventilate_before_peak"],
    },
    {
      refusal: {
        reason: "medical_prediction",
        redirects: [
          "Open today's band and its limitation",
          "Use the indoor plan for source control",
        ],
      },
    },
  ],
  reject: [
    {
      directAnswer: "",
      why: [],
      limitation: "Regional model grid; this is a forecast, not a measurement.",
      evidenceIds: ["aq.current"],
    },
    {
      directAnswer:
        "The next twelve hours stay in the moderate range, easing after the evening peak.",
      why: [],
      limitation: "Regional model grid; this is a forecast, not a measurement.",
      evidenceIds: ["aq.current"],
      confidence: 0.9,
    },
    {
      refusal: { reason: "medical_prediction", redirects: ["Only one redirect"] },
    },
    {
      directAnswer:
        "The next twelve hours stay in the moderate range, easing after the evening peak.",
      why: [],
      limitation: "Regional model grid; this is a forecast, not a measurement.",
      evidenceIds: ["aq.current"],
      refusal: {
        reason: "outside_scope",
        redirects: ["Open today's band and its limitation", "Use the indoor plan"],
      },
    },
  ],
};

// ---------------------------------------------------------------------------
// Request contract (Phase 3.7, OD-3.12/3.13/3.14)
// ---------------------------------------------------------------------------

/**
 * The two scopes this build can derive *server-side* (OD-3.13).
 *
 * `indoors` and `journeys` are deliberately absent: both would need facts only the
 * browser holds (the indoor plan is a pure client function, ADR-028; a journey needs
 * the reader's trip), and a client-supplied fact is the one thing the AI boundary
 * has never allowed. A request naming them is rejected rather than narrowed.
 */
export const COPILOT_SCOPES = ["today", "community"] as const;
export type CopilotScope = (typeof COPILOT_SCOPES)[number];
export const copilotScopeSchema = z.enum(COPILOT_SCOPES);

export const MIN_QUESTION_LENGTH = 2;
export const MAX_COPILOT_HISTORY = 6;
export const MAX_COPILOT_HISTORY_TEXT = 2000;

/**
 * One earlier **user** message (OD-3.14, R-67).
 *
 * `role` is the literal `"user"`. A client can fabricate an "assistant" turn, and
 * text the app appears to have said is the most persuasive context a model can be
 * given, so assistant history is not accepted at all: the browser renders earlier
 * answers, but never sends them back as trusted context.
 */
export const copilotHistoryEntrySchema = z
  .object({
    role: z.literal("user"),
    text: z.string().min(1).max(MAX_COPILOT_HISTORY_TEXT),
  })
  .strict();

export const copilotRequestSchema = z
  .object({
    question: z.string().min(MIN_QUESTION_LENGTH).max(500),
    scope: copilotScopeSchema.default("today"),
    language: z.enum(AI_LANGUAGES).default("en"),
    style: z.enum(AI_STYLES).default("standard"),
    history: z.array(copilotHistoryEntrySchema).max(MAX_COPILOT_HISTORY).default([]),
    household: aiHouseholdSchema.optional(),
  })
  .strict();

export type CopilotRequest = z.infer<typeof copilotRequestSchema>;
