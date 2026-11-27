/**
 * AI-3 Indoor Coach answer contract (docs/AI_ARCHITECTURE.md §3, ADR-028).
 *
 * The coach reorders and words the deterministic indoor actions. `priorityOrder`
 * is a permutation of the bundle's own rule ids — checked by the guard, because a
 * schema cannot express "same items, different order". There is no effectiveness
 * percentage, no CADR and no claim that the indoor air was measured.
 */

import { z } from "zod";
import {
  evidenceIdJsonSchema,
  evidenceIdSchema,
  isUnique,
  type ParityFixture,
} from "@/contracts/ai/shared";

const RULE_ID_PATTERN = /^[a-z][a-z0-9_-]{2,48}$/;
export const INDOOR_RULE_ID_PATTERN_SOURCE = RULE_ID_PATTERN.source;

export const indoorStepSchema = z
  .object({
    ruleId: z.string().min(3).max(49).regex(RULE_ID_PATTERN, "must be an indoor rule id"),
    sentence: z.string().min(8).max(200),
  })
  .strict();

export const indoorCoachAnswerSchema = z
  .object({
    opening: z.string().min(20).max(220),
    priorityOrder: z
      .array(z.string().min(3).max(49).regex(RULE_ID_PATTERN))
      .min(1)
      .max(6)
      .refine(isUnique, "must be unique"),
    steps: z.array(indoorStepSchema).min(1).max(6),
    limitation: z.string().min(10).max(200),
    evidenceIds: z.array(evidenceIdSchema).min(1).max(6).refine(isUnique, "must be unique"),
  })
  .strict();

export type IndoorCoachAnswer = z.infer<typeof indoorCoachAnswerSchema>;

export const indoorCoachAnswerJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["opening", "priorityOrder", "steps", "limitation", "evidenceIds"],
  properties: {
    opening: { type: "string", minLength: 20, maxLength: 220 },
    priorityOrder: {
      type: "array",
      minItems: 1,
      maxItems: 6,
      uniqueItems: true,
      items: {
        type: "string",
        minLength: 3,
        maxLength: 49,
        pattern: "^" + RULE_ID_PATTERN.source + "$",
      },
    },
    steps: {
      type: "array",
      minItems: 1,
      maxItems: 6,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["ruleId", "sentence"],
        properties: {
          ruleId: {
            type: "string",
            minLength: 3,
            maxLength: 49,
            pattern: "^" + RULE_ID_PATTERN.source + "$",
          },
          sentence: { type: "string", minLength: 8, maxLength: 200 },
        },
      },
    },
    limitation: { type: "string", minLength: 10, maxLength: 200 },
    evidenceIds: {
      type: "array",
      minItems: 1,
      maxItems: 6,
      uniqueItems: true,
      items: evidenceIdJsonSchema,
    },
  },
} as const;

export const indoorCoachParityFixture: ParityFixture = {
  accept: [
    {
      opening:
        "Start with the sources you control indoors, then ventilate when the outdoor curve falls.",
      priorityOrder: ["no-incense", "ventilate-when-cleaner"],
      steps: [
        {
          ruleId: "no-incense",
          sentence: "Skip incense this evening; it adds particles directly.",
        },
        {
          ruleId: "ventilate-when-cleaner",
          sentence: "Open the windows in the cleanest forecast window.",
        },
      ],
      limitation: "Guidance, not a measurement: no indoor sensor reading is used.",
      evidenceIds: ["indoor.no-incense", "rule.ventilate_before_peak"],
    },
  ],
  reject: [
    {
      opening:
        "Start with the sources you control indoors, then ventilate when the outdoor curve falls.",
      priorityOrder: ["no-incense"],
      steps: [{ ruleId: "no-incense", sentence: "Skip incense this evening." }],
      limitation: "Guidance, not a measurement.",
      evidenceIds: ["indoor.no-incense"],
      effectivenessPercent: 42,
    },
    {
      opening:
        "Start with the sources you control indoors, then ventilate when the outdoor curve falls.",
      priorityOrder: ["Not A Rule"],
      steps: [{ ruleId: "no-incense", sentence: "Skip incense this evening." }],
      limitation: "Guidance, not a measurement.",
      evidenceIds: ["indoor.no-incense"],
    },
    {
      opening:
        "Start with the sources you control indoors, then ventilate when the outdoor curve falls.",
      priorityOrder: ["no-incense"],
      steps: [{ ruleId: "no-incense", sentence: "Skip incense this evening." }],
      limitation: "Guidance, not a measurement.",
      evidenceIds: ["indoor.no-incense", "indoor.no-incense"],
    },
    {
      opening: "short",
      priorityOrder: ["no-incense"],
      steps: [{ ruleId: "no-incense", sentence: "Skip incense this evening." }],
      limitation: "Guidance, not a measurement.",
      evidenceIds: ["indoor.no-incense"],
    },
  ],
};
