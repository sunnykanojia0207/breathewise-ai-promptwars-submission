"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { EvidenceChips } from "@/features/ai/evidence-chips";
import { AiSurface } from "@/features/ai/ai-surface";
import { AiUnavailable } from "@/features/ai/ai-unavailable";
import { useAiStatus } from "@/features/ai/ai-status";
import { useConsent } from "@/components/providers/consent-provider";
import { useHousehold } from "@/components/providers/household-provider";
import { useLocale } from "@/components/providers/locale-provider";
import { scopeKeyFor } from "@/lib/provenance-copy";
import type { DataMode } from "@/contracts/air-quality";
import { usePersonalisedPlan } from "@/features/household/use-personalised-plan";
import { briefingAnswerSchema, type BriefingAnswer } from "@/contracts/ai/briefing";
import type { AiFailureCode } from "@/contracts/errors";
import { deterministicBriefing, planActionKey, planWhyKey } from "@/domain/briefing";
import { toPlanHouseholdContext } from "@/domain/household";
import type { CurrentTodayView } from "@/domain/today";
import { PLAN_RULES, type PlanRuleId } from "@/domain/plan";
import { formatTime } from "@/lib/i18n";

/**
 * The four-part Daily Briefing (Phase 3.6, OD-3.7).
 *
 * It renders the deterministic briefing first — from the same facts the screen
 * already shows — and in this build that is also the last thing it renders:
 * `AI_ENABLED=false`, so `/api/health/ready` reports no configured model, the
 * upgrade never starts, and no request leaves the page.
 *
 * The upgrade needs three independent things to be true (narration consented, a
 * model configured, a completed response), and then it is **one** request with one
 * JSON body, validated in full before a single character of it is shown. That is
 * OD-3.7: no stream, no partial frame, no half-validated sentence.
 *
 * What it will never do:
 *  - show part of an answer;
 *  - move focus when the answer arrives (the region is `aria-live="polite"`);
 *  - show an action the plan did not choose: the returned rule id is re-checked
 *    against the supplied bundle on the client too, and the deterministic action
 *    stays on screen until a validated answer replaces it.
 */

type Phase = "deterministic" | "loading" | "generated" | "failed";

interface WrittenBriefing {
  answer: BriefingAnswer;
  ruleId: PlanRuleId;
  evidenceIds: string[];
}

const FAILURE_CODES = new Set<AiFailureCode>([
  "INVALID_INPUT",
  "RATE_LIMITED",
  "AI_DISABLED",
  "AI_TIMEOUT",
  "AI_INVALID_OUTPUT",
  "AI_REFUSED",
  "AIR_QUALITY_UNAVAILABLE",
  "PROVIDER_UNAVAILABLE",
]);

const RETRYABLE = new Set<AiFailureCode>([
  "AI_TIMEOUT",
  "AI_INVALID_OUTPUT",
  "RATE_LIMITED",
  "AIR_QUALITY_UNAVAILABLE",
  "PROVIDER_UNAVAILABLE",
]);

const RULE_IDS = new Set<string>(PLAN_RULES);

export function AiBriefing({
  view,
  dataMode,
  factsId,
}: {
  view: CurrentTodayView;
  dataMode?: DataMode | undefined;
  factsId: string;
}) {
  const { t, locale } = useLocale();
  const { snapshot } = useConsent();
  const { status: householdStatus, household, profile } = useHousehold();
  const aiStatus = useAiStatus();
  const { plan } = usePersonalisedPlan(view);

  const local = deterministicBriefing(view, plan[0]?.ruleId);
  const bundleIds = local.bundleIds;

  const [phase, setPhase] = useState<Phase>("deterministic");
  const [written, setWritten] = useState<WrittenBriefing | null>(null);
  const [failure, setFailure] = useState<{ code: AiFailureCode; retryable: boolean } | null>(null);

  const configured = aiStatus.state === "ready" && aiStatus.configured;
  const mayAsk = snapshot.aiNarration && configured;
  const householdFacts =
    householdStatus === "ready" ? toPlanHouseholdContext(household, profile) : null;
  const attachHousehold = snapshot.shareHouseholdContext && householdFacts !== null;

  // One request per (facts, language) per page load. The guard is a ref because a
  // re-render must not re-ask; the browser's own page load is the cache boundary.
  const askedFor = useRef<string | null>(null);
  const bundleKey = bundleIds.join(",");

  async function ask(): Promise<void> {
    setPhase("loading");
    setFailure(null);
    try {
      const response = await fetch("/api/ai/briefing", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          factsId,
          language: locale,
          style: "plain",
          ...(attachHousehold && householdFacts ? { household: householdFacts } : {}),
        }),
      });
      const payload: unknown = await response.json().catch(() => null);
      const read = readEnvelope(payload, new Set(bundleKey.split(",")));
      if (read.answer) {
        setWritten(read.answer);
        setPhase("generated");
        return;
      }
      const code = read.code ?? "AI_INVALID_OUTPUT";
      setFailure({ code, retryable: RETRYABLE.has(code) });
      setPhase("failed");
    } catch {
      setFailure({ code: "PROVIDER_UNAVAILABLE", retryable: true });
      setPhase("failed");
    }
  }

  useEffect(() => {
    if (!mayAsk) return;
    const stamp = `${factsId}:${locale}`;
    if (askedFor.current === stamp) return;
    askedFor.current = stamp;
    void ask();
    // `ask` closes over the current facts and consent; the stamp is what makes this
    // run once, so the effect depends on the values that can change the answer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [factsId, locale, mayAsk, attachHousehold, bundleKey]);

  const kind = phase === "generated" ? "generated" : "fallback";
  const shownRuleId = written?.ruleId ?? local.action?.ruleId ?? null;
  const shownAction = local.action && shownRuleId === local.action.ruleId ? local.action : null;
  // The "why" copy is the plan's own line and carries the plan's own numbers, so it
  // is rendered from the plan item — never from the model's sentence, and never with
  // an unresolved `{time}`/`{value}` placeholder.
  const shownItem = shownRuleId
    ? (view.plan.find((item) => item.ruleId === shownRuleId) ?? null)
    : null;

  return (
    <div data-testid="briefing-ai" data-phase={phase} data-rule={shownRuleId ?? "none"}>
      <AiSurface
        kind={kind}
        title={kind === "generated" ? t("today.briefing.aiTitle") : t("ai.fallback.heading")}
        className="mt-0"
        footer={
          <div className="space-y-2">
            <EvidenceChips
              ids={written ? written.evidenceIds : local.evidenceIds}
              bundleIds={bundleIds}
              className="mt-0"
            />
            {phase === "generated" ? (
              <p className="t-caption text-[var(--text-muted)]" data-testid="briefing-provenance">
                {t("today.briefing.aiGeneratedNote")}
              </p>
            ) : phase === "deterministic" ? (
              // Stated only while the deterministic text is the final answer: in the
              // loading and failure states it would describe a request that was made.
              // Two honest reasons, because they are not the same fact: the build may
              // have no model configured, or the reader may simply have AI narration
              // switched off. Saying "not configured" in the second case would be a
              // false statement about the deployment.
              <p className="t-caption text-[var(--text-muted)]" data-testid="briefing-provenance">
                {configured
                  ? t("today.briefing.aiOffByPreference")
                  : t("today.briefing.aiNotConfigured")}
              </p>
            ) : null}
          </div>
        }
      >
        <ol className="space-y-3" data-testid="briefing-parts">
          <Part label={t("today.briefing.parts.what")} testId="briefing-what">
            {written
              ? written.answer.summary
              : t("today.briefing.summary", {
                  scope: t(scopeKeyFor(dataMode)),
                  band: t(local.summary.bandKey),
                  value: local.summary.value,
                  peak: local.summary.peak.value,
                  peakTime: formatTime(local.summary.peak.at, locale),
                  cleanTime: formatTime(local.summary.cleanest.at, locale),
                })}
          </Part>

          <Part label={t("today.briefing.parts.means")} testId="briefing-means">
            {written ? written.answer.meaning : t(local.meaningKey)}
          </Part>

          <Part label={t("today.briefing.parts.next")} testId="briefing-action">
            {shownRuleId ? (
              <>
                <span className="block font-medium text-[var(--text-primary)]">
                  {t(planActionKey(shownRuleId))}
                </span>
                {written?.answer.actions[0] ? (
                  <span className="mt-1 block" data-testid="briefing-action-sentence">
                    {written.answer.actions[0].sentence}
                  </span>
                ) : null}
                {shownItem ? (
                  <span
                    className="mt-1 block text-[var(--text-muted)]"
                    data-testid="briefing-action-why"
                  >
                    {t("today.briefing.actionWhy")}:{" "}
                    {t(planWhyKey(shownRuleId), {
                      time: formatTime(shownItem.evidence.at, locale),
                      value: shownItem.evidence.value,
                    })}
                  </span>
                ) : null}
                {shownAction?.householdKey ? (
                  <span
                    className="mt-1 block text-[var(--text-muted)]"
                    data-testid="briefing-household-reason"
                  >
                    {t(shownAction.householdKey)}
                  </span>
                ) : null}
              </>
            ) : (
              t("today.briefing.oneActionNote")
            )}
          </Part>

          <Part label={t("today.briefing.parts.limitation")} testId="briefing-limitation">
            {written ? written.answer.limitation : t(local.limitation.key)}
          </Part>
        </ol>

        {phase === "loading" ? (
          <p
            role="status"
            className="t-caption text-[var(--text-muted)]"
            data-testid="briefing-loading"
          >
            {t("today.briefing.aiWriting")}
          </p>
        ) : null}

        {phase === "failed" && failure ? (
          <AiUnavailable
            code={failure.code}
            {...(failure.retryable ? { onRetry: () => void ask() } : {})}
          />
        ) : null}
      </AiSurface>
    </div>
  );
}

function Part({ label, testId, children }: { label: string; testId: string; children: ReactNode }) {
  return (
    <li data-testid={testId} className="space-y-1">
      <h4 className="t-micro text-[var(--text-muted)]">{label}</h4>
      <div className="t-sm text-[var(--text-secondary)]">{children}</div>
    </li>
  );
}

/**
 * Reads the envelope defensively and re-checks what the server already guarded.
 * The client check is not a second source of truth — it is why a malformed or
 * rewritten response cannot reach the DOM.
 */
function readEnvelope(
  payload: unknown,
  bundleIds: Set<string>,
): { answer: WrittenBriefing | null; code: AiFailureCode | null } {
  if (payload === null || typeof payload !== "object") {
    return { answer: null, code: "AI_INVALID_OUTPUT" };
  }
  const record = payload as Record<string, unknown>;
  // A problem envelope (`400`/`429`) carries `code`, not `failureCode`.
  const raw = record.failureCode ?? record.code;
  const code: AiFailureCode =
    typeof raw === "string" && FAILURE_CODES.has(raw as AiFailureCode)
      ? (raw as AiFailureCode)
      : "AI_INVALID_OUTPUT";
  if (record.generated !== true || record.fallbackUsed === true) return { answer: null, code };

  const parsed = briefingAnswerSchema.safeParse(record.answer);
  if (!parsed.success) return { answer: null, code: "AI_INVALID_OUTPUT" };
  if (parsed.data.evidenceIds.some((id) => !bundleIds.has(id))) {
    return { answer: null, code: "AI_INVALID_OUTPUT" };
  }

  const ruleId = parsed.data.actions[0]?.ruleId;
  if (ruleId === undefined || !RULE_IDS.has(ruleId) || !bundleIds.has(`rule.${ruleId}`)) {
    return { answer: null, code: "AI_INVALID_OUTPUT" };
  }

  return {
    answer: {
      answer: parsed.data,
      ruleId: ruleId as PlanRuleId,
      evidenceIds: [...parsed.data.evidenceIds],
    },
    code: null,
  };
}
