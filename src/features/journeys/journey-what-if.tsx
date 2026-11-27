"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Sparkles, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useConsent } from "@/components/providers/consent-provider";
import { useLocale } from "@/components/providers/locale-provider";
import { IMPACT_DIMENSIONS, whatIfAnswerSchema, type WhatIfAnswer } from "@/contracts/ai/what-if";
import type { JourneyCompareInput, JourneyCompareOutput } from "@/contracts/journey";
import type { JourneyMeta } from "@/contracts/journey-view";
import { AI_FAILURE_CODES, type AiFailureCode } from "@/contracts/errors";
import { buildFallback } from "@/domain/ai-fallback";
import {
  deterministicWhatIfExplanation,
  summarizeComparisonPair,
  whatIfBundleIds,
  whatIfComparisonSummarySchema,
  type WhatIfComparisonSummary,
} from "@/domain/what-if-briefing";
import { AiSurface } from "@/features/ai/ai-surface";
import { AiUnavailable } from "@/features/ai/ai-unavailable";
import { EvidenceChips } from "@/features/ai/evidence-chips";
import { FallbackAnswer } from "@/features/ai/fallback-answer";
import { ScopeChip } from "@/features/ai/scope-chip";
import { useAiStatus } from "@/features/ai/ai-status";
import type { MessageKey } from "@/lib/i18n";

/**
 * The What-if card (Phase 3.9, ADR-038).
 *
 * It sits in the `/journeys` results area, after the two comparisons' own panels and
 * before the provenance block, and explains **what changed between the previous search
 * and the current one**. Four properties matter more than the features:
 *
 *  1. **Only a click asks** (OD-3.23). Nothing is requested when the screen renders, when
 *     a comparison is submitted or when the pair changes; the reader presses the button.
 *  2. **Consent gates the request, not the card.** Narration consent alone is required —
 *     no household data is involved — and in this build `/api/health/ready` reports
 *     `configured:false`, so even a consented reader posts nothing.
 *  3. **Same distance only** (OD-3.25). Two different trips are not a what-if; the card
 *     says so and offers no button.
 *  4. **No winner.** The three dimensions are rendered as three equal rows, emissions
 *     always states its absence, and the deterministic floor repeats both facts.
 */

type Phase = "idle" | "asking" | "answered" | "failed";

const RETRYABLE = new Set<AiFailureCode>([
  "AI_TIMEOUT",
  "AI_INVALID_OUTPUT",
  "RATE_LIMITED",
  "AIR_QUALITY_UNAVAILABLE",
  "PROVIDER_UNAVAILABLE",
]);

const DIMENSION_LABEL: Record<(typeof IMPACT_DIMENSIONS)[number], MessageKey> = {
  exposure: "journeys.whatIf.dimension.exposure",
  emissions: "journeys.whatIf.dimension.emissions",
  cost: "journeys.whatIf.dimension.cost",
};

const CHANGED_LABEL: Record<string, MessageKey> = {
  departureAt: "journeys.whatIf.changed.departureAt",
  modes: "journeys.whatIf.changed.modes",
  fares: "journeys.whatIf.changed.fares",
  minutes: "journeys.whatIf.changed.minutes",
};

export interface ComparisonState {
  input: JourneyCompareInput;
  output: JourneyCompareOutput;
  meta: JourneyMeta;
}

function isFailureCode(value: unknown): value is AiFailureCode {
  return typeof value === "string" && (AI_FAILURE_CODES as readonly string[]).includes(value);
}

export interface WhatIfEnvelope {
  answer: WhatIfAnswer | null;
  summary: WhatIfComparisonSummary | null;
  failureCode: AiFailureCode | null;
  evidenceIds: string[];
  fallback: ReturnType<typeof buildFallback> | null;
}

/**
 * One guarded read of the response. An answer *or* a summary that fails its contract
 * is discarded together — the card never renders a validated answer beside an unvalidated
 * two-state block. When the response is unusable the deterministic floor stays and the
 * failure code is surfaced.
 */
export function readWhatIfEnvelope(body: unknown): WhatIfEnvelope {
  const record = (body ?? {}) as Record<string, unknown>;
  const summary = whatIfComparisonSummarySchema.safeParse(record.comparisonSummary);
  const parsed = whatIfAnswerSchema.safeParse(record.answer);
  const rawFallback = (record.fallback ?? null) as WhatIfEnvelope["fallback"];
  const code = isFailureCode(record.failureCode)
    ? record.failureCode
    : isFailureCode(record.code)
      ? record.code
      : null;

  if (parsed.success && summary.success) {
    return {
      answer: parsed.data,
      summary: summary.data,
      failureCode: null,
      evidenceIds: parsed.data.evidenceIds,
      fallback: null,
    };
  }

  return {
    answer: null,
    summary: summary.success ? summary.data : null,
    failureCode: code ?? "AI_INVALID_OUTPUT",
    evidenceIds:
      rawFallback && Array.isArray(rawFallback.evidenceIds)
        ? rawFallback.evidenceIds.filter((id): id is string => typeof id === "string")
        : [],
    fallback: rawFallback && rawFallback.kind === "fallback" ? rawFallback : null,
  };
}

/** The three trade-offs in the contract's order, whatever order the model used. */
export function orderedTradeoffs(answer: WhatIfAnswer): WhatIfAnswer["tradeoffs"] {
  return [...answer.tradeoffs].sort(
    (a, b) => IMPACT_DIMENSIONS.indexOf(a.dimension) - IMPACT_DIMENSIONS.indexOf(b.dimension),
  );
}

export function JourneyWhatIf({
  previous,
  current,
}: {
  previous: ComparisonState;
  current: ComparisonState;
}) {
  const { t, locale } = useLocale();
  const { snapshot } = useConsent();
  const aiStatus = useAiStatus();

  const local = useMemo(() => summarizeComparisonPair({ previous, current }), [previous, current]);
  const localIds = useMemo(() => whatIfBundleIds(local), [local]);
  const floor = useMemo(() => deterministicWhatIfExplanation(local), [local]);

  const [phase, setPhase] = useState<Phase>("idle");
  const [answer, setAnswer] = useState<WhatIfAnswer | null>(null);
  const [summary, setSummary] = useState<WhatIfComparisonSummary | null>(null);
  const [evidenceIds, setEvidenceIds] = useState<string[]>(localIds);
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

  // A different pair remounts this card (the screen keys it by both inputs), so an
  // explanation for the previous pair can never be read beside the new numbers.

  const configured = aiStatus.state === "ready" && aiStatus.configured;
  const consented = snapshot.aiNarration;
  const mayAsk = consented && configured;
  const sameDistance = local.sameDistance;
  const changed = local.changed;

  async function ask(): Promise<void> {
    if (!mayAsk || !sameDistance) return;
    const abort = new AbortController();
    controller.current = abort;
    setPhase("asking");
    setStopped(false);
    setFailure(null);

    try {
      const response = await fetch("/api/ai/what-if", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        cache: "no-store",
        signal: abort.signal,
        // The two original inputs and nothing else: no output, no delta, no score.
        body: JSON.stringify({
          language: locale,
          style: "plain",
          previous: previous.input,
          current: current.input,
        }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!mounted.current) return;
      const read = readWhatIfEnvelope(payload);

      if (read.answer && read.summary) {
        setAnswer(read.answer);
        setSummary(read.summary);
        setEvidenceIds(read.evidenceIds);
        setPhase("answered");
        return;
      }

      const code = read.failureCode ?? "AI_INVALID_OUTPUT";
      setFailure({ code, retryable: RETRYABLE.has(code) });
      setSummary(read.summary);
      setEvidenceIds(read.evidenceIds.length > 0 ? read.evidenceIds : localIds);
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

  // Two identical searches are not a what-if: there is nothing to explain.
  if (sameDistance && changed.length === 0) return null;

  const shown = summary ?? local;
  const fallback = buildFallback({
    workflow: "what-if",
    code: failure?.code ?? "AI_DISABLED",
    language: locale,
    evidenceIds,
  });

  return (
    <section
      data-testid="journey-what-if"
      data-phase={phase}
      data-consent={consented ? "on" : "off"}
      data-configured={configured ? "true" : "false"}
      data-same-distance={sameDistance ? "true" : "false"}
      aria-labelledby="journey-what-if-heading"
      className="space-y-4 rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6"
    >
      <div className="space-y-1">
        <h2
          id="journey-what-if-heading"
          className="t-h3 flex items-center gap-2 text-[var(--text-primary)]"
        >
          <Sparkles
            aria-hidden="true"
            className="size-4 text-[var(--teal-600)]"
            strokeWidth={1.75}
          />
          {t("journeys.whatIf.title")}
        </h2>
        <p className="t-caption max-w-[68ch] text-[var(--text-muted)]">
          {t("journeys.whatIf.lead")}
        </p>
      </div>

      {!sameDistance ? (
        <div data-testid="journey-what-if-blocked" className="space-y-1">
          <p className="t-sm font-medium text-[var(--text-primary)]">
            {t("journeys.whatIf.blocked.title")}
          </p>
          <p className="t-sm max-w-[70ch] text-[var(--text-secondary)]">
            {t("journeys.whatIf.blocked.body")}
          </p>
        </div>
      ) : (
        <>
          <div className="space-y-2">
            <p className="t-label text-[var(--text-primary)]">
              {t("journeys.whatIf.changed.title")}
            </p>
            <ul
              data-testid="journey-what-if-changed"
              className="flex flex-wrap items-center gap-x-3 gap-y-1"
            >
              {changed.map((field) => (
                <li key={field} className="t-caption text-[var(--text-secondary)]">
                  {t(CHANGED_LABEL[field] ?? "journeys.whatIf.changed.departureAt")}
                </li>
              ))}
              <li className="t-caption text-[var(--text-muted)]">
                {t("journeys.whatIf.states.sameDistance", { km: previous.input.distanceKm })}
              </li>
            </ul>
          </div>

          <dl className="grid gap-3 sm:grid-cols-2">
            {(["previous", "current"] as const).map((side) => {
              const state = side === "previous" ? shown.previous : shown.current;
              return (
                <div
                  key={side}
                  data-testid={`journey-what-if-${side}`}
                  className="space-y-1 rounded-[var(--radius-md)] border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-3"
                >
                  <dt className="t-micro text-[var(--text-muted)]">
                    {t(
                      side === "previous"
                        ? "journeys.whatIf.states.previous"
                        : "journeys.whatIf.states.current",
                    )}
                  </dt>
                  <dd className="t-sm text-[var(--text-primary)]">
                    {state.departureLocalTime}
                    {" · "}
                    {state.exposure.state === "present"
                      ? t(`band.${state.exposure.bandNameKey}` as MessageKey)
                      : t(`journeys.absence.${state.exposure.reason}.title` as MessageKey)}
                  </dd>
                </div>
              );
            })}
          </dl>

          <ScopeChip scopes={["journey"]} householdIncluded={false} />

          <ol data-testid="journey-what-if-floor" className="space-y-2">
            {floor.map((line) => (
              <li key={line.key} className="t-sm max-w-[70ch] text-[var(--text-secondary)]">
                {t(
                  line.key,
                  line.reasonKey
                    ? { ...line.params, reason: t(line.reasonKey) }
                    : (line.params ?? {}),
                )}
              </li>
            ))}
          </ol>

          <p className="t-caption max-w-[70ch] text-[var(--text-muted)]">
            {t("journeys.whatIf.note.forecast")}
          </p>

          {mayAsk && phase !== "answered" ? (
            <div className="space-y-3" data-testid="journey-what-if-ask">
              <div className="space-y-1 rounded-[var(--radius-md)] border border-[var(--border-ai)] bg-[var(--surface-ai)] p-3">
                <p className="t-label text-[var(--teal-700)]">
                  {t("journeys.whatIf.disclosure.title")}
                </p>
                <p className="t-caption max-w-[70ch] text-[var(--text-secondary)]">
                  {t("journeys.whatIf.disclosure.sent")}
                </p>
                <p className="t-caption max-w-[70ch] text-[var(--text-muted)]">
                  {t("journeys.whatIf.disclosure.never")}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {phase === "asking" ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={stop}
                    data-testid="journey-what-if-stop"
                  >
                    <Square aria-hidden="true" className="size-3.5" />
                    {t("journeys.whatIf.stop")}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      void ask();
                    }}
                    data-testid="journey-what-if-button"
                  >
                    <Sparkles aria-hidden="true" className="size-4" />
                    {t("journeys.whatIf.button")}
                  </Button>
                )}
                {phase === "asking" ? (
                  <p role="status" className="t-caption text-[var(--text-muted)]">
                    {t("journeys.whatIf.pending")}
                  </p>
                ) : null}
              </div>
            </div>
          ) : mayAsk ? null : (
            <div data-testid="journey-what-if-status" className="space-y-2">
              <p className="t-sm max-w-[70ch] text-[var(--text-secondary)]">
                {consented
                  ? t("journeys.whatIf.status.notConfigured")
                  : t("journeys.whatIf.status.consentOff")}
              </p>
              {consented ? null : (
                <Link
                  href="/settings"
                  className="t-sm inline-flex items-center gap-1 text-[var(--forest-700)] underline decoration-[var(--forest-200)] underline-offset-2 hover:decoration-[var(--forest-600)]"
                >
                  {t("journeys.whatIf.settingsLink")}
                </Link>
              )}
            </div>
          )}

          {stopped ? (
            <p
              role="status"
              data-testid="journey-what-if-stopped"
              className="t-caption text-[var(--text-muted)]"
            >
              {t("journeys.whatIf.stopped")}
            </p>
          ) : null}

          {phase === "answered" && answer ? (
            <AiSurface
              kind="generated"
              title={t("journeys.whatIf.answer.heading")}
              status={aiStatus}
              footer={<EvidenceChips ids={evidenceIds} bundleIds={whatIfBundleIds(shown)} />}
            >
              <p data-testid="journey-what-if-headline">{answer.headline}</p>
              <ol data-testid="journey-what-if-tradeoffs" className="space-y-2">
                {orderedTradeoffs(answer).map((entry) => (
                  <li
                    key={entry.dimension}
                    data-dimension={entry.dimension}
                    className="space-y-0.5"
                  >
                    <p className="t-label text-[var(--text-primary)]">
                      {t(DIMENSION_LABEL[entry.dimension])}
                    </p>
                    <p>{entry.sentence}</p>
                  </li>
                ))}
              </ol>
              <p className="text-[var(--text-muted)]">{answer.caveat}</p>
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
        </>
      )}
    </section>
  );
}
