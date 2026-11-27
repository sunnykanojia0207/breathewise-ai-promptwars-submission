"use client";

import { useState } from "react";
import { ChevronDown, ExternalLink } from "lucide-react";
import { EvidenceBar } from "@/components/ds/evidence-bar";
import { useLocale } from "@/components/providers/locale-provider";
import { FRESHNESS_LABEL_KEY } from "@/features/today/freshness-badge";
import type { FreshnessAssessment } from "@/domain/freshness";
import type { TodayClock } from "@/domain/today";
import { formatDate, formatTime, formatWithUnit, type MessageKey } from "@/lib/i18n";
import type { LimitationCode } from "@/contracts/fixture";
import { cn } from "@/lib/cn";

const LIMITATION_KEY: Record<LimitationCode, MessageKey> = {
  regional_grid_not_station: "limitation.regional_grid_not_station",
  hourly_mean_hides_peaks: "limitation.hourly_mean_hides_peaks",
  forecast_uncertainty: "limitation.forecast_uncertainty",
  sample_not_current: "limitation.sample_not_current",
  cpcb_24h_reference_3h_forecast: "limitation.cpcb_24h_reference_3h_forecast",
  cpcb_24h_reference_hourly_model: "limitation.cpcb_24h_reference_hourly_model",
};

export interface EvidenceDetailProps {
  fixtureId: string;
  generatedAt: string;
  source: { label: string; licence: string; attributionUrl: string };
  limitationCodes: readonly LimitationCode[];
  freshness: FreshnessAssessment;
  clock: TodayClock;
  /** Present only when the sample is expired: shown as a record, never as current. */
  recordedValue?: { value: number; unit: string } | null;
}

/**
 * Evidence disclosure. A real button with `aria-expanded` and a controlled region
 * — not a div, and not a tooltip that hides the caveats behind a hover.
 */
export function EvidenceDisclosure({
  fixtureId,
  generatedAt,
  source,
  limitationCodes,
  freshness,
  clock,
  recordedValue,
  evidence,
  className,
}: EvidenceDetailProps & {
  evidence: Parameters<typeof EvidenceBar>[0]["evidence"];
  className?: string;
}) {
  const { t, locale } = useLocale();
  const [open, setOpen] = useState(false);
  const regionId = "today-evidence-region";

  return (
    <div className={cn("space-y-4", className)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <EvidenceBar evidence={evidence} showDemo={false} />
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls={regionId}
          data-testid="evidence-toggle"
          className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-[0.8125rem] font-medium text-[var(--forest-700)] transition-colors duration-[var(--motion-fast)] hover:bg-[var(--action-ghost-hover)]"
        >
          {open ? t("today.evidence.hide") : t("today.evidence.toggle")}
          <ChevronDown
            aria-hidden="true"
            className={cn(
              "size-4 transition-transform duration-[var(--motion-base)]",
              open && "rotate-180",
            )}
          />
        </button>
      </div>

      <div
        id={regionId}
        hidden={!open}
        data-testid="evidence-region"
        className="rounded-[var(--radius-md)] border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-4"
      >
        <h3 className="t-micro mb-3 text-[var(--text-muted)]">{t("today.evidence.title")}</h3>

        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          <div className="flex items-baseline justify-between gap-3">
            <dt className="t-caption text-[var(--text-muted)]">{t("today.evidence.fixture")}</dt>
            <dd className="t-caption font-mono text-[var(--text-secondary)]">{fixtureId}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="t-caption text-[var(--text-muted)]">{t("today.evidence.freshness")}</dt>
            <dd className="t-caption text-[var(--text-secondary)]" data-testid="evidence-freshness">
              {t(FRESHNESS_LABEL_KEY[freshness.state])}
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="t-caption text-[var(--text-muted)]">
              {t("today.evidence.evaluatedAt")}
            </dt>
            <dd className="t-caption text-right text-[var(--text-secondary)]">
              {formatDate(freshness.effectiveAt, locale)},{" "}
              {formatTime(freshness.effectiveAt, locale)}
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="t-caption text-[var(--text-muted)]">{t("today.evidence.clock")}</dt>
            <dd className="t-caption text-right text-[var(--text-secondary)]">
              {t(clock.simulated ? "freshness.basis.scenario" : "freshness.basis.real")}
            </dd>
          </div>
          {recordedValue ? (
            <div className="flex items-baseline justify-between gap-3 sm:col-span-2">
              <dt className="t-caption text-[var(--text-muted)]">
                {t("today.evidence.recordedSample")}
              </dt>
              <dd className="t-caption text-right text-[var(--text-secondary)]">
                {formatWithUnit(recordedValue.value, recordedValue.unit, locale)}
              </dd>
            </div>
          ) : null}
          <div className="flex items-baseline justify-between gap-3">
            <dt className="t-caption text-[var(--text-muted)]">{t("today.evidence.generated")}</dt>
            <dd className="t-caption text-[var(--text-secondary)]">
              {formatDate(generatedAt, locale)}, {formatTime(generatedAt, locale)}
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="t-caption text-[var(--text-muted)]">{t("today.evidence.licence")}</dt>
            <dd className="t-caption text-right text-[var(--text-secondary)]">{source.licence}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="t-caption text-[var(--text-muted)]">
              {t("today.evidence.attribution")}
            </dt>
            <dd className="t-caption text-right">
              <a
                href={source.attributionUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-1 text-[var(--forest-700)] underline decoration-[var(--forest-200)] underline-offset-2 hover:decoration-[var(--forest-600)]"
              >
                {source.label}
                <ExternalLink aria-hidden="true" className="size-3" />
                <span className="sr-only">({t("today.evidence.attribution")})</span>
              </a>
            </dd>
          </div>
        </dl>

        <p className="t-caption mt-4 text-[var(--text-muted)]" data-testid="freshness-policy">
          {t("freshness.policyNote")}{" "}
          <span className="text-[var(--text-muted)]">
            {t("freshness.policyVersion", { version: freshness.policyVersion })}
          </span>
        </p>

        <div className="mt-4 space-y-2">
          <p className="t-micro text-[var(--text-muted)]">{t("today.evidence.notTold")}</p>
          <ul className="space-y-1.5">
            {limitationCodes.map((code) => (
              <li key={code} className="t-caption flex gap-2 text-[var(--text-secondary)]">
                <span aria-hidden="true" className="text-[var(--amber-600)]">
                  —
                </span>
                {t(LIMITATION_KEY[code])}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
