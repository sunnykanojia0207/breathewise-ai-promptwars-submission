import "server-only";

import type { AiLanguage, AiStyle } from "@/contracts/ai/shared";
import type { CopilotScope } from "@/contracts/ai/copilot";
import type { CommunityBrief } from "@/contracts/community";
import type { CurrentTodayView } from "@/domain/today";
import type { ProviderObservation } from "@/services/air-quality/provider";
import type { DataMode } from "@/services/air-quality/snapshot";
import { answerWithAi, type AiAnswerOutput } from "@/services/ai/answer";
import { evidenceFromTodayView } from "@/services/ai/evidence-from-view";
import { evidenceFromCommunityBrief } from "@/services/ai/evidence-from-brief";

/**
 * AI-2 Copilot service (Phase 3.7, OD-3.12/3.13/3.14).
 *
 * One JSON round trip, one server-derived bundle, and the same pipeline every other
 * workflow uses. What this module adds is only the two things Copilot needs and the
 * pipeline does not know about:
 *
 *  1. **Scope → bundle.** `today` comes from the Today view; `community` comes from
 *     the Community brief *and* the same Today view. Nothing here accepts a fact
 *     from the caller — the request has no field for one.
 *  2. **History gating.** Only earlier **user** messages are passed on, and they are
 *     passed as `history`, never as evidence (R-67). Assistant turns stay in the
 *     browser for display.
 */
export interface CopilotWorkflowInput {
  question: string;
  scope: CopilotScope;
  language: AiLanguage;
  style: AiStyle;
  /** Earlier user questions only. The browser never sends assistant text. */
  history?: readonly string[];
  /** Browser-local household facts; present only with both consents on. */
  household?: {
    sensitiveMember: boolean;
    indoorCombustion: boolean;
    hasPurifier: boolean;
    kitchenExhaust: "yes" | "sometimes" | "no";
    focus: "outdoor" | "indoor" | "cost";
  };
  /** The server's own view of the facts. Never a client value. */
  view: CurrentTodayView;
  /** Server-side provider observation, so companion pollutants reach the bundle. */
  observation?: ProviderObservation | null;
  /** Snapshot data mode, so live model data is never labelled as a recording. */
  dataMode?: DataMode;
  /** Required for the `community` scope; ignored otherwise. */
  brief?: CommunityBrief;
  nowMs?: number;
  perMinute?: number;
  perDay?: number;
}

export async function requestCopilot(input: CopilotWorkflowInput): Promise<AiAnswerOutput> {
  const extras = {
    observation: input.observation ?? null,
    ...(input.dataMode === undefined ? {} : { dataMode: input.dataMode }),
  };
  const { evidence, rules } =
    input.scope === "community" && input.brief
      ? evidenceFromCommunityBrief(input.brief, input.view, extras)
      : evidenceFromTodayView(input.view, extras);

  const household = input.household;

  return answerWithAi(
    {
      workflow: "copilot",
      language: input.language,
      style: input.style,
      at: input.view.clock.effectiveAt,
      question: input.question,
      // Only user-role questions reach the prompt. The schema has already rejected
      // anything else; this trims to the last six so a long client cannot crowd out
      // the current turn.
      history: [...(input.history ?? [])].slice(-6),
      evidence,
      rules,
      // Presence of household facts in the body *is* the reader's assertion that both
      // switches were on (ADR-030); absent stays absent.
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
