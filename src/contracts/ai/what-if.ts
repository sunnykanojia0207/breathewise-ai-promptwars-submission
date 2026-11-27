/**
 * AI-4 What-if explanation contract (docs/AI_ARCHITECTURE.md §3).
 *
 * Exactly one sentence per impact dimension and exactly three dimensions. The
 * shape makes the product rule structural: there is no combined score, no ranking
 * field and no "best option", because exposure, environmental emissions and
 * household cost are never merged (AGENTS.md §5.8).
 */

import { z } from "zod";
import {
  evidenceIdJsonSchema,
  evidenceIdSchema,
  isUnique,
  type ParityFixture,
} from "@/contracts/ai/shared";

export const IMPACT_DIMENSIONS = ["exposure", "emissions", "cost"] as const;
export type ImpactDimension = (typeof IMPACT_DIMENSIONS)[number];

export const whatIfTradeoffSchema = z
  .object({
    dimension: z.enum(IMPACT_DIMENSIONS),
    sentence: z.string().min(10).max(220),
  })
  .strict();

export const whatIfAnswerSchema = z
  .object({
    headline: z.string().min(20).max(200),
    tradeoffs: z.array(whatIfTradeoffSchema).length(IMPACT_DIMENSIONS.length),
    caveat: z.string().min(10).max(200),
    evidenceIds: z.array(evidenceIdSchema).min(1).max(6).refine(isUnique, "must be unique"),
  })
  .strict();

export type WhatIfAnswer = z.infer<typeof whatIfAnswerSchema>;

export const whatIfAnswerJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["headline", "tradeoffs", "caveat", "evidenceIds"],
  properties: {
    headline: { type: "string", minLength: 20, maxLength: 200 },
    tradeoffs: {
      type: "array",
      minItems: 3,
      maxItems: 3,
      uniqueItems: false,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["dimension", "sentence"],
        properties: {
          dimension: { type: "string", enum: [...IMPACT_DIMENSIONS] },
          sentence: { type: "string", minLength: 10, maxLength: 220 },
        },
      },
    },
    caveat: { type: "string", minLength: 10, maxLength: 200 },
    evidenceIds: {
      type: "array",
      minItems: 1,
      maxItems: 6,
      uniqueItems: true,
      items: evidenceIdJsonSchema,
    },
  },
} as const;

export const whatIfParityFixture: ParityFixture = {
  accept: [
    {
      headline:
        "A later start moves both journeys off the forecast peak without changing the fare.",
      tradeoffs: [
        { dimension: "exposure", sentence: "The exposure estimate falls with the later window." },
        { dimension: "emissions", sentence: "Not available: no factor is cited for this mode." },
        { dimension: "cost", sentence: "The fare you entered is unchanged by the time shift." },
      ],
      caveat: "Journey exposure is a model estimate, not a personal measurement.",
      evidenceIds: ["aq.current", "journey.exposure"],
    },
  ],
  reject: [
    {
      headline:
        "A later start moves both journeys off the forecast peak without changing the fare.",
      tradeoffs: [
        { dimension: "exposure", sentence: "The exposure estimate falls with the later window." },
        { dimension: "emissions", sentence: "Not available: no factor is cited for this mode." },
      ],
      caveat: "Journey exposure is a model estimate, not a personal measurement.",
      evidenceIds: ["aq.current"],
    },
    {
      headline:
        "A later start moves both journeys off the forecast peak without changing the fare.",
      tradeoffs: [
        { dimension: "exposure", sentence: "The exposure estimate falls with the later window." },
        { dimension: "emissions", sentence: "Not available: no factor is cited for this mode." },
        { dimension: "cost", sentence: "The fare you entered is unchanged by the time shift." },
      ],
      caveat: "Journey exposure is a model estimate, not a personal measurement.",
      evidenceIds: ["aq.current"],
      bestOption: "later-start",
    },
    {
      headline:
        "A later start moves both journeys off the forecast peak without changing the fare.",
      tradeoffs: [
        { dimension: "exposure", sentence: "The exposure estimate falls with the later window." },
        { dimension: "overall", sentence: "Everything is better overall." },
        { dimension: "cost", sentence: "The fare you entered is unchanged by the time shift." },
      ],
      caveat: "Journey exposure is a model estimate, not a personal measurement.",
      evidenceIds: ["aq.current"],
    },
    {
      headline: "short",
      tradeoffs: [
        { dimension: "exposure", sentence: "The exposure estimate falls with the later window." },
        { dimension: "emissions", sentence: "Not available: no factor is cited for this mode." },
        { dimension: "cost", sentence: "The fare you entered is unchanged by the time shift." },
      ],
      caveat: "Journey exposure is a model estimate, not a personal measurement.",
      evidenceIds: ["aq.current"],
    },
  ],
};
