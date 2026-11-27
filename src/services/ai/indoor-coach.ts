import "server-only";

import type { AiLanguage, AiStyle } from "@/contracts/ai/shared";
import type { IndoorInput } from "@/contracts/indoor";
import type { CurrentTodayView } from "@/domain/today";
import type { AiHouseholdFacts } from "@/services/ai/context";
import { answerWithAi, type AiAnswerOutput } from "@/services/ai/answer";
import { buildIndoorPlan } from "@/domain/indoor";
import { evidenceFromIndoorPlan } from "@/services/ai/evidence-from-indoor";
import { indoorPlanSummary, type IndoorPlanSummary } from "@/domain/indoor-briefing";

/**
 * AI-3 Indoor Coach service (Phase 3.8, ADR-037).
 *
 * The route hands this function the **validated original inputs** and nothing else:
 * no plan, no action id, no tier, no CADR, no room. `buildIndoorPlan` — the same
 * function the `/indoors` screen runs — recomputes the plan here, on the server, so
 * the evidence bundle cannot contain an action the engine would not have selected.
 *
 * Consent (OD-3.20): the plan's inputs *are* household answers, so the call is only
 * meaningful when the reader has turned both switches on. The client is the only
 * place that knows that, and it does not call this function otherwise; the presence of
 * the request is the assertion, exactly as the Copilot household key is (ADR-030).
 */
export interface IndoorCoachInput {
  inputs: IndoorInput;
  language: AiLanguage;
  style: AiStyle;
  /** The server's own view, or `null` when the outdoor sample is not current (OD-3.19). */
  view?: CurrentTodayView | null;
  at: string;
  nowMs?: number;
  perMinute?: number;
  perDay?: number;
}

/** The five household fields the context builder accepts, derived from the plan inputs. */
export function householdFromIndoorInputs(inputs: IndoorInput): AiHouseholdFacts {
  return {
    sensitiveMember: inputs.sensitiveMember === "yes",
    indoorCombustion: inputs.indoorSources.some((source) => source !== "none"),
    hasPurifier: inputs.hasPurifier,
    kitchenExhaust: inputs.kitchenExhaust,
    // The coach is inherently an indoor question; this is a server constant, not a
    // value the browser chooses.
    focus: "indoor",
  };
}

export interface IndoorCoachOutput {
  output: AiAnswerOutput;
  summary: IndoorPlanSummary;
}

export async function requestIndoorCoach(input: IndoorCoachInput): Promise<IndoorCoachOutput> {
  const plan = buildIndoorPlan(input.inputs);
  const bundle = evidenceFromIndoorPlan(plan, {
    ...(input.view ? { view: input.view } : {}),
    at: input.at,
  });

  const output = await answerWithAi(
    {
      workflow: "indoor-coach",
      language: input.language,
      style: input.style,
      at: input.at,
      // The coach is one-shot: there is no question and no history.
      evidence: bundle.evidence,
      rules: bundle.rules,
      consent: { aiNarration: true, shareHouseholdContext: true },
      household: householdFromIndoorInputs(input.inputs),
    },
    {
      ...(input.nowMs === undefined ? {} : { nowMs: input.nowMs }),
      ...(input.perMinute === undefined ? {} : { perMinute: input.perMinute }),
      ...(input.perDay === undefined ? {} : { perDay: input.perDay }),
    },
  );

  return { output, summary: indoorPlanSummary(plan) };
}
