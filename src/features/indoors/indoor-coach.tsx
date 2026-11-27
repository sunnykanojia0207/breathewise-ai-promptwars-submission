"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Sparkles, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useConsent } from "@/components/providers/consent-provider";
import { useLocale } from "@/components/providers/locale-provider";
import type { IndoorInput, IndoorPlan, IndoorPlanAction } from "@/contracts/indoor";
import { indoorCoachAnswerSchema, type IndoorCoachAnswer } from "@/contracts/ai/indoor-coach";
import { AI_FAILURE_CODES, type AiFailureCode } from "@/contracts/errors";
import { buildFallback } from "@/domain/ai-fallback";
import {
  BAND_EVIDENCE_ID,
  SIZING_EVIDENCE_IDS,
  deterministicIndoorExplanation,
  indoorActionSlug,
  type IndoorPlanSummary,
} from "@/domain/indoor-briefing";
import { AiDisclosure } from "@/features/ai/ai-disclosure";
import { AiSurface } from "@/features/ai/ai-surface";
import { AiUnavailable } from "@/features/ai/ai-unavailable";
import { EvidenceChips } from "@/features/ai/evidence-chips";
import { FallbackAnswer } from "@/features/ai/fallback-answer";
import { ScopeChip } from "@/features/ai/scope-chip";
import { useAiStatus } from "@/features/ai/ai-status";
import type { MessageKey } from "@/lib/i18n";

/**
 * The Indoor Coach card (Phase 3.8, ADR-037).
 *
 * Sits between the plan and the purifier calculator and explains **the plan that is
 * already on screen**. Three properties matter more than the features:
 *
 *  1. **Consent gates the request, not the page** (OD-3.20). With either switch off
 *     there is no button and no request; the deterministic explanation is complete on
 *     its own. In this build the second gate (`/api/health/ready`) is also off, so even
 *     a reader with both switches on sees no button and posts nothing.
 *  2. **Only a click asks** (OD-3.21). Nothing here is requested on mount: the
 *     household answers do not leave the browser because someone opened a page.
 *  3. **The plan is the source of truth.** The request carries the original `inputs`
 *     and nothing else (OD-3.16/3.17). The answer is validated in full, and a step the
 *     local plan cannot account for is dropped rather than rendered.
 *
 * What the card must never say is enforced by the contract, the guards and the prompt;
 * here it is repeated in the deterministic floor: no measurement, no concentration, no
 * purifier size, no health verdict.
 */

type Phase = "idle" | "asking" | "answered" | "failed";

const RETRYABLE = new Set<AiFailureCode>([
  "AI_TIMEOUT",
  "AI_INVALID_OUTPUT",
  "RATE_LIMITED",
  "AIR_QUALITY_UNAVAILABLE",
  "PROVIDER_UNAVAILABLE",
]);

function isFailureCode(value: unknown): value is AiFailureCode {
  return typeof value === "string" && (AI_FAILURE_CODES as readonly string[]).includes(value);
}

export interface IndoorCoachEnvelope {
  answer: IndoorCoachAnswer | null;
  failureCode: AiFailureCode | null;
  evidenceIds: string[];
  summary: IndoorPlanSummary | null;
  fallback: ReturnType<typeof buildFallback> | null;
}

/**
 * One guarded read of the response body. An answer that fails the contract is
 * discarded; the deterministic explanation stays on screen.
 */
export function readIndoorCoachEnvelope(body: unknown): IndoorCoachEnvelope {
  const record = (body ?? {}) as Record<string, unknown>;
  const rawSummary = (record.planSummary ?? null) as Record<string, unknown> | null;
  const summary =
    rawSummary && typeof rawSummary.actionCount === "number"
      ? {
          actionCount: rawSummary.actionCount,
          bundleActions:
            typeof rawSummary.bundleActions === "number"
              ? rawSummary.bundleActions
              : rawSummary.actionCount,
          actionIds: Array.isArray(rawSummary.actionIds)
            ? rawSummary.actionIds.filter((id): id is string => typeof id === "string")
            : [],
        }
      : null;

  const parsed = indoorCoachAnswerSchema.safeParse(record.answer);
  const fallback = (record.fallback ?? null) as IndoorCoachEnvelope["fallback"];
  const code = isFailureCode(record.failureCode)
    ? record.failureCode
    : isFailureCode(record.code)
      ? record.code
      : null;

  if (parsed.success) {
    return {
      answer: parsed.data,
      failureCode: null,
      evidenceIds: parsed.data.evidenceIds,
      summary,
      fallback: null,
    };
  }

  return {
    answer: null,
    failureCode: code,
    evidenceIds: Array.isArray(fallback?.evidenceIds)
      ? fallback.evidenceIds.filter((id): id is string => typeof id === "string")
      : [],
    summary,
    fallback: fallback && fallback.kind === "fallback" ? fallback : null,
  };
}

/** Steps the local plan can account for, in the coach's order. */
export function orderedCoachSteps(
  answer: IndoorCoachAnswer,
  plan: IndoorPlan,
): { action: IndoorPlanAction; slug: string; sentence: string }[] {
  const bySlug = new Map(
    plan.groups.flatMap((group) =>
      group.actions.map((action) => [indoorActionSlug(action), action]),
    ),
  );
  const sentences = new Map(answer.steps.map((step) => [step.ruleId, step.sentence]));
  const ordered: { action: IndoorPlanAction; slug: string; sentence: string }[] = [];

  for (const slug of answer.priorityOrder) {
    const action = bySlug.get(slug);
    if (!action) continue;
    const sentence = sentences.get(slug);
    if (!sentence) continue;
    ordered.push({ action, slug, sentence });
  }
  return ordered;
}

const COACH_SCOPES = ["indoor", "band", "rule"] as const;

export function IndoorCoach({ plan, inputs }: { plan: IndoorPlan; inputs: IndoorInput }) {
  const { t, locale } = useLocale();
  const { snapshot } = useConsent();
  const aiStatus = useAiStatus();

  const local = deterministicIndoorExplanation(plan);
  const localIds = [...local.bundleIds, ...SIZING_EVIDENCE_IDS, BAND_EVIDENCE_ID];

  const [phase, setPhase] = useState<Phase>("idle");
  const [answer, setAnswer] = useState<IndoorCoachAnswer | null>(null);
  const [summary, setSummary] = useState<IndoorPlanSummary | null>(null);
  const [evidenceIds, setEvidenceIds] = useState<string[]>(local.bundleIds);
  const [failure, setFailure] = useState<{ code: AiFailureCode; retryable: boolean } | null>(null);
  const [stopped, setStopped] = useState(false);

  const controller = useRef<AbortController | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      controller.current?.abort();
      controller.current = null;
    };
  }, []);

  const configured = aiStatus.state === "ready" && aiStatus.configured;
  const consented = snapshot.aiNarration && snapshot.shareHouseholdContext;
  const mayAsk = consented && configured;

  async function ask(): Promise<void> {
    if (!mayAsk) return;
    const abort = new AbortController();
    controller.current = abort;
    setPhase("asking");
    setStopped(false);
    setFailure(null);

    try {
      const response = await fetch("/api/ai/indoor-coach", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        cache: "no-store",
        signal: abort.signal,
        // Original inputs only: no plan, no id, no room, no size, no ACH value.
        body: JSON.stringify({ language: locale, style: "plain", inputs }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!mounted.current) return;
      const read = readIndoorCoachEnvelope(payload);

      if (read.answer) {
        setAnswer(read.answer);
        setSummary(read.summary);
        setEvidenceIds(read.evidenceIds);
        setPhase("answered");
        return;
      }

      const code = read.failureCode ?? "AI_INVALID_OUTPUT";
      setFailure({ code, retryable: RETRYABLE.has(code) });
      setSummary(read.summary);
      setEvidenceIds(read.evidenceIds.length > 0 ? read.evidenceIds : local.bundleIds);
      setPhase("failed");
    } catch {
      if (!mounted.current) return;
      if (abort.signal.aborted) {
        setPhase("idle");
        setStopped(true);
        return;
      }
      setFailure({ code: "PROVIDER_UNAVAILABLE", retryable: true });
      setPhase("failed");
    } finally {
      if (controller.current === abort) controller.current = null;
    }
  }

  function stop(): void {
    controller.current?.abort();
  }

  const fallback = buildFallback({
    workflow: "indoor-coach",
    code: failure?.code ?? "AI_DISABLED",
    language: locale,
    evidenceIds,
  });

  const capped = local.capped;
  const shownSummary = summary ?? null;

  return (
    <section
      data-testid="indoor-coach"
      data-phase={phase}
      data-consent={consented ? "on" : "off"}
      data-configured={configured ? "true" : "false"}
      aria-labelledby="indoor-coach-heading"
      className="space-y-3 rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <h2
            id="indoor-coach-heading"
            className="t-h3 flex items-center gap-2 text-[var(--text-primary)]"
          >
            <Sparkles
              aria-hidden="true"
              className="size-4 text-[var(--teal-600)]"
              strokeWidth={1.75}
            />
            {t("indoors.coach.title")}
          </h2>
          <p className="t-caption max-w-[68ch] text-[var(--text-muted)]">
            {t("indoors.coach.lead")}
          </p>
        </div>
      </div>

      <ScopeChip scopes={COACH_SCOPES} householdIncluded={consented} />

      <ol data-testid="indoor-coach-det" className="space-y-2">
        {local.lines.map((line) => (
          <li key={line.key} className="t-sm max-w-[70ch] text-[var(--text-secondary)]">
            {t(line.key, line.params)}
          </li>
        ))}
      </ol>

      {capped ? (
        <p data-testid="indoor-coach-cap" className="t-caption text-[var(--text-muted)]">
          {t(capped.key, capped.params)}
        </p>
      ) : null}

      {!mayAsk ? (
        <div data-testid="indoor-coach-status" className="space-y-2">
          <p className="t-sm max-w-[70ch] text-[var(--text-secondary)]">
            {consented
              ? t("indoors.coach.status.notConfigured")
              : t("indoors.coach.status.consentOff")}
          </p>
          {consented ? null : (
            <Link
              href="/settings"
              className="t-sm inline-flex items-center gap-1 text-[var(--forest-700)] underline decoration-[var(--forest-200)] underline-offset-2 hover:decoration-[var(--forest-600)]"
            >
              {t("indoors.coach.settingsLink")}
            </Link>
          )}
        </div>
      ) : null}

      {mayAsk ? (
        <div className="space-y-3" data-testid="indoor-coach-ask">
          <div className="space-y-1 rounded-[var(--radius-md)] border border-[var(--border-ai)] bg-[var(--surface-ai)] p-3">
            <p className="t-label text-[var(--teal-700)]">{t("indoors.coach.disclosure.title")}</p>
            <p className="t-caption max-w-[70ch] text-[var(--teal-700)]">
              {t("indoors.coach.disclosure.sent")}
            </p>
            <p className="t-caption max-w-[70ch] text-[var(--text-muted)]">
              {t("indoors.coach.disclosure.never")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {phase === "asking" ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={stop}
                data-testid="indoor-coach-stop"
              >
                <Square aria-hidden="true" className="size-3.5" />
                {t("indoors.coach.stop")}
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  void ask();
                }}
                data-testid="indoor-coach-button"
              >
                <Sparkles aria-hidden="true" className="size-4" />
                {t("indoors.coach.button")}
              </Button>
            )}
            {phase === "asking" ? (
              <p role="status" className="t-caption text-[var(--text-muted)]">
                {t("indoors.coach.pending")}
              </p>
            ) : null}
          </div>
          <AiDisclosure householdIncluded />
        </div>
      ) : null}

      {stopped ? (
        <p
          role="status"
          data-testid="indoor-coach-stopped"
          className="t-caption text-[var(--text-muted)]"
        >
          {t("indoors.coach.stopped")}
        </p>
      ) : null}

      {phase === "answered" && answer ? (
        <AiSurface
          kind="generated"
          title={t("indoors.coach.answer.heading")}
          status={aiStatus}
          footer={
            <EvidenceChips
              ids={evidenceIds}
              bundleIds={[
                ...localIds,
                ...(shownSummary?.actionIds ?? []).map((id) => `rule.${id}`),
              ]}
            />
          }
        >
          <p>{answer.opening}</p>
          <p className="t-micro text-[var(--text-muted)]">
            {t("indoors.coach.answer.stepsHeading")}
          </p>
          <ol data-testid="indoor-coach-steps" className="space-y-2">
            {orderedCoachSteps(answer, plan).map((step) => (
              <li key={step.slug} className="space-y-0.5">
                <p className="font-medium text-[var(--text-primary)]">
                  {t(step.action.titleKey as MessageKey)}
                </p>
                <p>{step.sentence}</p>
              </li>
            ))}
          </ol>
          <p className="text-[var(--text-muted)]">{answer.limitation}</p>
          {shownSummary && shownSummary.bundleActions < shownSummary.actionCount ? (
            <p className="t-caption text-[var(--text-muted)]">
              {t("indoors.coach.capped", {
                shown: shownSummary.bundleActions,
                total: shownSummary.actionCount,
              })}
            </p>
          ) : null}
        </AiSurface>
      ) : null}

      {phase === "failed" && failure ? (
        <div className="space-y-2">
          <FallbackAnswer
            fallback={fallback}
            bundleIds={evidenceIds}
            status={aiStatus}
            live={false}
          />
          {failure.code === "AI_DISABLED" ? null : (
            <AiUnavailable
              code={failure.code}
              {...(failure.retryable
                ? {
                    onRetry: () => {
                      void ask();
                    },
                  }
                : {})}
            />
          )}
        </div>
      ) : null}

      {/* No footer limitation and no second badge: the fourth floor line states the
          limitation once, and the model badge lives inside the answer surface. */}
    </section>
  );
}
