import "server-only";

import type { AiLanguage, AiStyle } from "@/contracts/ai/shared";
import type { JourneyCompareInput } from "@/contracts/journey";
import type { DataScenario } from "@/services/air-quality/scenarios";
import { getEnv } from "@/lib/env";
import { resolveAirQualityProvider } from "@/services/air-quality/provider-registry";
import { getJourneyComparison, type JourneyComparison } from "@/services/journey";
import { answerWithAi, type AiAnswerOutput } from "@/services/ai/answer";
import { evidenceFromComparisonPair } from "@/services/ai/evidence-from-comparison";
import {
  summarizeComparisonPair,
  whatIfComparisonSummarySchema,
  type WhatIfComparisonSummary,
} from "@/domain/what-if-briefing";

/**
 * AI-4 What-if service (Phase 3.9, ADR-038, OD-3.22).
 *
 * The route hands this function **two original input sets** and nothing else. Both
 * comparisons are recomputed here — the same `compareJourneys` the `/journeys` screen
 * already used — so the narration can only describe numbers the engine produced.
 *
 * Three promises hold the trust story together:
 *
 *  1. **one provider, one clock.** The provider is resolved once and the same `now`
 *     goes to both calls, so the two states cannot come from two different forecasts.
 *     A delta between two forecasts would be a fiction even though both numbers are
 *     individually real.
 *  2. **the deltas exist before the model does.** `summarizeComparisonPair` computes
 *     the states and the changed fields; the bundle carries the one journey-level
 *     delta. The model narrates; it never subtracts.
 *  3. **no household data.** This workflow needs none, so it neither asks for the
 *     second consent nor carries a `household` key (ADR-030): the key is absent, not
 *     empty.
 */

export interface WhatIfServiceInput {
  previous: JourneyCompareInput;
  current: JourneyCompareInput;
  language: AiLanguage;
  style: AiStyle;
  /** Test seam: one explicit instant for both comparisons. */
  now?: Date;
  scenario?: DataScenario | undefined;
  nowMs?: number;
  perMinute?: number;
  perDay?: number;
}

export type WhatIfUnavailableReason = "source_unavailable" | "metadata_unavailable";

export type WhatIfResult =
  | { ok: true; output: AiAnswerOutput; summary: WhatIfComparisonSummary }
  | { ok: false; reason: WhatIfUnavailableReason };

function unavailable(result: JourneyComparison): WhatIfUnavailableReason {
  if (result.ok) return "source_unavailable";
  return result.reason === "forecast_metadata_unavailable"
    ? "metadata_unavailable"
    : "source_unavailable";
}

export async function requestWhatIf(input: WhatIfServiceInput): Promise<WhatIfResult> {
  const env = getEnv();
  const provider = resolveAirQualityProvider({ env, scenario: input.scenario });
  const now = input.now ?? new Date();
  // Same provider, same instant, two inputs: the pair shares one forecast.
  const options = { provider, now, ...(input.scenario ? { scenario: input.scenario } : {}) };

  const previous = await getJourneyComparison(input.previous, options);
  const current = await getJourneyComparison(input.current, options);

  if (!previous.ok) return { ok: false, reason: unavailable(previous) };
  if (!current.ok) return { ok: false, reason: unavailable(current) };

  const summary = whatIfComparisonSummarySchema.parse(
    summarizeComparisonPair({
      previous: { input: input.previous, output: previous.output, meta: previous.meta },
      current: { input: input.current, output: current.output, meta: current.meta },
    }),
  );

  const evidence = evidenceFromComparisonPair({
    previous: { input: input.previous, output: previous.output, meta: previous.meta },
    current: { input: input.current, output: current.output, meta: current.meta },
    summary,
  });

  const output = await answerWithAi(
    {
      workflow: "what-if",
      language: input.language,
      style: input.style,
      at: summary.forecast.effectiveAt,
      evidence,
      rules: [],
      // No household data is involved, so only narration consent is asserted here;
      // the browser is the only place that knows the reader turned it on.
      consent: { aiNarration: true, shareHouseholdContext: false },
    },
    {
      ...(input.nowMs === undefined ? {} : { nowMs: input.nowMs }),
      ...(input.perMinute === undefined ? {} : { perMinute: input.perMinute }),
      ...(input.perDay === undefined ? {} : { perDay: input.perDay }),
    },
  );

  return { ok: true, output, summary };
}
