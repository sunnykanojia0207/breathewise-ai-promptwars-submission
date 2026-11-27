import "server-only";

import { contentId } from "@/lib/canonical-json";
import type { AiLanguage, AiStyle } from "@/contracts/ai/shared";
import type { CurrentTodayView } from "@/domain/today";
import type { ProviderObservation } from "@/services/air-quality/provider";
import type { DataMode } from "@/services/air-quality/snapshot";
import { answerWithAi, type AiAnswerOutput } from "@/services/ai/answer";
import { evidenceFromTodayView } from "@/services/ai/evidence-from-view";

/**
 * AI-1 Daily Briefing service (Phase 3.6, OD-3.7).
 *
 * One JSON round trip, never a stream, and one facts source: the briefing is built
 * from the same `CurrentTodayView` the Today screen renders (`getTodayView`), so no
 * second provider, snapshot or calculation exists for it.
 *
 * Everything else is reused from Phase 3.4 on purpose — the context builder, the
 * answer cache (10-minute TTL, keyed by a hash of the bundle), the guards, the
 * fallback matrix, the rate guard and the telemetry allowlist. This module only
 * adds the briefing's own two facts: how to identify "these facts" for a request,
 * and how to phrase the workflow.
 */

/**
 * A stable id for "these facts, at this moment, in this area".
 *
 * The route recomputes this from its own view, so a request built for another day,
 * area or observation is rejected with `400` rather than narrated. It hashes facts
 * only — never a question, a consent value or a household answer.
 *
 * The instant hashed is the **observation time**, not the wall clock. Hashing
 * `clock.effectiveAt` made the id change every millisecond, so the server's own
 * recomputation never matched the id the page had rendered and every real briefing
 * request answered `400`. The provider's `observedAt` is the true "these facts"
 * boundary: it is identical for every request served from the same observation and
 * changes the moment a new one arrives.
 */
export function briefingFactsId(view: CurrentTodayView): string {
  return contentId({
    v: 1,
    fixtureId: view.fixtureId,
    area: view.area,
    at: view.concentration.observedAt,
    pollutant: view.pollutant,
    unit: view.concentration.unit,
    value: view.concentration.value,
    band: view.band.nameKey,
    peak: view.briefing.peak,
    cleanest: view.briefing.cleanest,
    rules: view.plan.map((item) => item.ruleId),
  });
}

export interface BriefingRequest {
  view: CurrentTodayView;
  language: AiLanguage;
  style: AiStyle;
  /** Browser-local household facts. Omitted entirely unless both consents are on. */
  household?: {
    sensitiveMember: boolean;
    indoorCombustion: boolean;
    hasPurifier: boolean;
    kitchenExhaust: "yes" | "sometimes" | "no";
    focus: "outdoor" | "indoor" | "cost";
  };
  /** Server-side provider observation, so companion pollutants reach the bundle. */
  observation?: ProviderObservation | null;
  /** Snapshot data mode, so live model data is never labelled as a recording. */
  dataMode?: DataMode;
  nowMs?: number;
  perMinute?: number;
  perDay?: number;
}

/**
 * Runs the briefing through the shared answer pipeline.
 *
 * The pipeline refuses the call itself when `AI_ENABLED=false`, so this function
 * cannot become a generation path by accident: in this build it returns the
 * deterministic fallback with `generated:false` and builds no client.
 */
export async function requestBriefing(input: BriefingRequest): Promise<AiAnswerOutput> {
  const { evidence, rules } = evidenceFromTodayView(input.view, {
    observation: input.observation ?? null,
    ...(input.dataMode === undefined ? {} : { dataMode: input.dataMode }),
  });
  const household = input.household;

  return answerWithAi(
    {
      workflow: "briefing",
      language: input.language,
      style: input.style,
      at: input.view.clock.effectiveAt,
      evidence,
      rules,
      question: null,
      // The workflow exists only for narration, and household facts travel only
      // when the caller asserts them: presence in the body means the reader turned
      // both switches on in their own browser (ADR-030). Absent means absent.
      consent: {
        aiNarration: true,
        shareHouseholdContext: household !== undefined,
      },
      ...(household === undefined ? {} : { household }),
    },
    {
      ...(input.nowMs === undefined ? {} : { nowMs: input.nowMs }),
      ...(input.perMinute === undefined ? {} : { perMinute: input.perMinute }),
      ...(input.perDay === undefined ? {} : { perDay: input.perDay }),
    },
  );
}
