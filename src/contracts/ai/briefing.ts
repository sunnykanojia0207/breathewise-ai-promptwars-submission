/**
 * AI-1 Daily Briefing answer contract (docs/AI_ARCHITECTURE.md §3).
 *
 * The model may summarise a validated band, a trend and the three rule-selected
 * actions. It may not add an action (`actions` is bounded 1–3 and every `ruleId`
 * must exist in the bundle) and it has nowhere to put a score, a percentage, a
 * measurement or a health claim.
 */

import { z } from "zod";
import {
  evidenceIdJsonSchema,
  evidenceIdSchema,
  isUnique,
  type ParityFixture,
} from "@/contracts/ai/shared";

const RULE_ID_PATTERN = /^[a-z][a-z0-9_-]{2,48}$/;
export const RULE_ID_PATTERN_SOURCE = RULE_ID_PATTERN.source;

export const briefingActionSchema = z
  .object({
    ruleId: z.string().min(3).max(49).regex(RULE_ID_PATTERN, "must be a plan rule id"),
    sentence: z.string().min(8).max(200),
  })
  .strict();

export const briefingAnswerSchema = z
  .object({
    summary: z.string().min(20).max(480),
    meaning: z.string().min(10).max(240),
    actions: z.array(briefingActionSchema).min(1).max(3),
    limitation: z.string().min(10).max(200),
    evidenceIds: z.array(evidenceIdSchema).min(1).max(8).refine(isUnique, "must be unique"),
  })
  .strict();

export type BriefingAnswer = z.infer<typeof briefingAnswerSchema>;

export const briefingAnswerJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "meaning", "actions", "limitation", "evidenceIds"],
  properties: {
    summary: { type: "string", minLength: 20, maxLength: 480 },
    meaning: { type: "string", minLength: 10, maxLength: 240 },
    actions: {
      type: "array",
      minItems: 1,
      maxItems: 3,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["ruleId", "sentence"],
        properties: {
          ruleId: {
            type: "string",
            minLength: 3,
            maxLength: 49,
            pattern: "^" + RULE_ID_PATTERN_SOURCE + "$",
          },
          sentence: { type: "string", minLength: 8, maxLength: 200 },
        },
      },
    },
    limitation: { type: "string", minLength: 10, maxLength: 200 },
    evidenceIds: {
      type: "array",
      minItems: 1,
      maxItems: 8,
      uniqueItems: true,
      items: evidenceIdJsonSchema,
    },
  },
} as const;

export const briefingParityFixture: ParityFixture = {
  accept: [
    {
      summary: "Air is moderate this morning and eases by late afternoon.",
      meaning: "The band is indicative: CPCB 24-hour breakpoints on a three-hourly forecast.",
      actions: [
        { ruleId: "ventilate_before_peak", sentence: "Air the rooms before the evening rise." },
      ],
      limitation: "Regional model grid, not a ward or building measurement.",
      evidenceIds: ["aq.current", "band.current"],
    },
    {
      summary: "Fine particles stay in the moderate category through the next twelve hours.",
      meaning: "Concentrations peak in the evening window, then fall.",
      actions: [
        {
          ruleId: "close_windows_during_peak",
          sentence: "Keep windows shut while the peak passes.",
        },
        {
          ruleId: "hold_outdoor_time_during_peak",
          sentence: "Move the evening walk to the cleaner window.",
        },
      ],
      limitation: "Forecast values are three-hourly and are not averaged over 24 hours.",
      evidenceIds: ["aq.current", "band.current", "rule.close_windows_during_peak"],
    },
  ],
  reject: [
    {
      summary: "Air is moderate this morning and eases by late afternoon.",
      meaning: "The band is indicative.",
      actions: [],
      limitation: "Regional model grid, not a ward measurement.",
      evidenceIds: ["aq.current"],
    },
    {
      summary: "Air is moderate this morning and eases by late afternoon.",
      meaning: "The band is indicative.",
      actions: [
        { ruleId: "ventilate_before_peak", sentence: "Air the rooms." },
        { ruleId: "buy_a_purifier_today", sentence: "Buy one." },
        { ruleId: "close_windows_during_peak", sentence: "Close windows." },
        { ruleId: "hold_outdoor_time_during_peak", sentence: "Wait." },
      ],
      limitation: "Regional model grid.",
      evidenceIds: ["aq.current"],
    },
    {
      summary: "Air is moderate this morning and eases by late afternoon.",
      meaning: "The band is indicative.",
      actions: [
        { ruleId: "ventilate_before_peak", sentence: "Air the rooms before the evening rise." },
      ],
      limitation: "Regional model grid, not a ward measurement.",
      evidenceIds: ["aq.current"],
      score: 0.8,
    },
    {
      summary: "Air is moderate this morning and eases by late afternoon.",
      meaning: "The band is indicative.",
      actions: [
        { ruleId: "ventilate_before_peak", sentence: "Air the rooms before the evening rise." },
      ],
      limitation: "Regional model grid, not a ward measurement.",
      evidenceIds: ["nowhere.current"],
    },
  ],
};
