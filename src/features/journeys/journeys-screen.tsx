"use client";

import { useCallback, useRef, useState } from "react";
import { Compass } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import { ErrorState } from "@/components/ds/error-state";
import type { JourneyCompareInput, JourneyCompareOutput } from "@/contracts/journey";
import { indiaDateTime } from "@/domain/journey";
import type { JourneyContext, JourneyMeta } from "@/contracts/journey-view";
import { JourneyAbsence } from "@/features/journeys/journey-absence";
import { JourneyContextPanel } from "@/features/journeys/journey-context";
import { JourneyExposure } from "@/features/journeys/journey-exposure";
import { JourneyForm } from "@/features/journeys/journey-form";
import { JourneyLimitations } from "@/features/journeys/journey-limitations";
import { JourneyModes } from "@/features/journeys/journey-modes";
import { JourneyNotice } from "@/features/journeys/journey-notice";
import { JourneyPairs } from "@/features/journeys/journey-pairs";
import { JourneyProvenance } from "@/features/journeys/journey-provenance";
import { JourneyWhatIf, type ComparisonState } from "@/features/journeys/journey-what-if";

type ScreenState =
  | { kind: "idle" }
  | { kind: "pending" }
  | { kind: "ready"; output: JourneyCompareOutput; meta: JourneyMeta }
  | { kind: "rejected" }
  | { kind: "metadata" }
  | { kind: "source" }
  | { kind: "error" };

/** The `/journeys` screen: form, then one comparison at a time. */
export function JourneysScreen({ context }: { context: JourneyContext }) {
  const { t } = useLocale();
  const [state, setState] = useState<ScreenState>({ kind: "idle" });
  const requestRef = useRef(0);
  /**
   * The comparison before the current one (Phase 3.9). It is kept so the What-if card
   * can describe what changed — and it is only ever the **original input plus the
   * response the server produced**, never a re-derived payload.
   */
  const lastReady = useRef<ComparisonState | null>(null);
  const [pair, setPair] = useState<{
    previous: ComparisonState | null;
    current: ComparisonState;
  } | null>(null);

  const defaults = (() => {
    if (context.forecast.coverage) {
      return {
        date: context.forecast.coverage.fromLocalDate,
        time: context.forecast.coverage.fromLocalTime,
      };
    }
    const local = indiaDateTime(context.clock.effectiveAt);
    return { date: local.date, time: local.time };
  })();

  const compare = useCallback(async (input: JourneyCompareInput) => {
    const id = requestRef.current + 1;
    requestRef.current = id;
    setState({ kind: "pending" });

    let response: Response;
    try {
      response = await fetch("/api/journey/compare", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input),
        cache: "no-store",
      });
    } catch {
      if (requestRef.current === id) setState({ kind: "error" });
      return;
    }

    const body = (await response.json().catch(() => null)) as {
      data?: JourneyCompareOutput;
      meta?: JourneyMeta;
      code?: string;
    } | null;

    if (requestRef.current !== id) return;

    if (response.ok && body?.data && body?.meta) {
      const next: ComparisonState = { input, output: body.data, meta: body.meta };
      setState({ kind: "ready", output: body.data, meta: body.meta });
      setPair({ previous: lastReady.current, current: next });
      lastReady.current = next;
      return;
    }
    if (response.status === 400) {
      setState({ kind: "rejected" });
      return;
    }
    if (response.status === 503 && body?.code === "JOURNEY_METADATA_UNAVAILABLE") {
      setState({ kind: "metadata" });
      return;
    }
    if (response.status === 503 && body?.code === "JOURNEY_SOURCE_UNAVAILABLE") {
      setState({ kind: "source" });
      return;
    }
    setState({ kind: "error" });
  }, []);

  return (
    <div className="space-y-5">
      <JourneyNotice />
      <JourneyContextPanel context={context} />

      <JourneyForm
        defaults={defaults}
        coverage={
          context.forecast.coverage
            ? {
                fromLocalDate: context.forecast.coverage.fromLocalDate,
                fromLocalTime: context.forecast.coverage.fromLocalTime,
              }
            : null
        }
        pending={state.kind === "pending"}
        onCompare={compare}
      />

      <div
        data-testid="journey-results"
        data-state={state.kind}
        aria-live="polite"
        aria-busy={state.kind === "pending" ? true : undefined}
        role="region"
        aria-label={t("journeys.a11y.results")}
        className="space-y-5"
      >
        {state.kind === "idle" ? (
          <div className="rounded-[var(--radius-lg)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-sunken)] p-6 text-center">
            <Compass
              aria-hidden="true"
              className="mx-auto size-6 text-[var(--forest-500)]"
              strokeWidth={1.5}
            />
            <p className="t-h3 mt-2 text-[var(--text-primary)]">{t("journeys.state.idleTitle")}</p>
            <p className="t-sm mx-auto mt-1 max-w-[52ch] text-[var(--text-secondary)]">
              {t("journeys.state.idleBody")}
            </p>
          </div>
        ) : null}

        {state.kind === "pending" ? (
          <p className="t-sm text-[var(--text-secondary)]" data-testid="journey-loading">
            {t("journeys.state.loading")}
          </p>
        ) : null}

        {state.kind === "rejected" ? (
          <ErrorState
            title={t("journeys.state.rejectedTitle")}
            body={t("journeys.state.rejectedBody")}
          />
        ) : null}

        {state.kind === "metadata" ? (
          <ErrorState
            title={t("journeys.state.metadataTitle")}
            body={t("journeys.state.metadataBody")}
          />
        ) : null}

        {state.kind === "source" ? (
          <ErrorState
            title={t("journeys.state.sourceTitle")}
            body={t("journeys.state.sourceBody")}
            onRetry={() => setState({ kind: "idle" })}
          />
        ) : null}

        {state.kind === "error" ? (
          <ErrorState
            title={t("journeys.state.errorTitle")}
            body={t("journeys.state.errorBody")}
            onRetry={() => setState({ kind: "idle" })}
          />
        ) : null}

        {state.kind === "ready" ? (
          <>
            {state.output.exposure.state === "present" ? (
              <JourneyExposure exposure={state.output.exposure} />
            ) : (
              <JourneyAbsence reason={state.output.exposure.reason} />
            )}
            <JourneyModes modes={state.output.modes} />
            <JourneyPairs pairs={state.output.pairs} />
            <JourneyLimitations codes={state.output.limitationCodes} />
            {pair && pair.previous ? (
              <JourneyWhatIf
                key={JSON.stringify([pair.previous.input, pair.current.input])}
                previous={pair.previous}
                current={pair.current}
              />
            ) : null}
            <JourneyProvenance meta={state.meta} />
          </>
        ) : null}
      </div>
    </div>
  );
}
