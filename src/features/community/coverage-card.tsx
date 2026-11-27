"use client";

import { MapPin, Radio, CalendarClock, Timer, FlaskConical } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import { EvidenceBar } from "@/components/ds/evidence-bar";
import { DemoBadge } from "@/components/ds/demo-badge";
import type { CommunityBrief } from "@/contracts/community";
import type { CommunityMeta } from "@/contracts/community-view";
import { formatDate, formatTime } from "@/lib/i18n";

/**
 * Coverage facts, stated plainly: a regional model grid, a twelve-hour forecast
 * horizon, the published period, the sample's generation time and — explicitly —
 * zero configured monitoring stations.
 *
 * The card never shows a kilometre figure (the grid size is unverified, R-4) and
 * never shows a station that does not exist.
 */
export function CoverageCard({ brief, meta }: { brief: CommunityBrief; meta: CommunityMeta }) {
  const { t, locale } = useLocale();
  const generated = brief.coverage.modelRun;

  const facts: { key: string; label: string; value: string; icon: typeof MapPin }[] = [
    {
      key: "scope",
      label: t("community.coverage.scopeLabel"),
      value: t("community.coverage.scopeValue"),
      icon: MapPin,
    },
    {
      key: "horizon",
      label: t("community.coverage.horizonLabel"),
      value: t("community.coverage.horizonValue", { hours: brief.coverage.horizonHours }),
      icon: CalendarClock,
    },
    {
      key: "periods",
      label: t("community.coverage.periodsLabel"),
      value: brief.coverage.periods,
      icon: Timer,
    },
    ...(brief.trend.state === "present"
      ? [
          {
            key: "cadence",
            label: t("community.coverage.cadenceLabel"),
            value: t("community.coverage.cadenceValue", { step: brief.trend.stepHours }),
            icon: CalendarClock,
          },
        ]
      : []),
    ...(generated
      ? [
          {
            key: "model-run",
            label: t("community.coverage.modelRunLabel"),
            value: t("community.coverage.modelRunValue", {
              when: `${formatDate(generated, locale)}, ${formatTime(generated, locale)}`,
            }),
            icon: FlaskConical,
          },
        ]
      : []),
    {
      key: "stations",
      label: t("community.coverage.stationsLabel"),
      value: t("community.coverage.stationsValue"),
      icon: Radio,
    },
  ];

  return (
    <section
      aria-labelledby="community-coverage-heading"
      data-testid="community-coverage"
      data-stations={brief.coverage.stationsConfigured}
      className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="community-coverage-heading" className="t-h3 text-[var(--text-primary)]">
          {t("community.coverage.title")}
        </h2>
        <DemoBadge provenance={meta.demoProvenance} />
      </div>

      <p className="t-sm mt-1.5 max-w-[68ch] text-[var(--text-secondary)]">
        {t("community.coverage.body")}
      </p>

      <dl className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {facts.map((fact) => (
          <div key={fact.key} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <fact.icon
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-[var(--forest-600)]"
              strokeWidth={1.75}
            />
            <dt className="t-micro shrink-0 uppercase text-[var(--text-muted)]">{fact.label}</dt>
            <dd className="t-caption min-w-0 text-[var(--text-primary)]">{fact.value}</dd>
          </div>
        ))}
      </dl>

      <p className="t-caption mt-4 max-w-[68ch] text-[var(--text-muted)]">
        {t("community.coverage.forecastNote")}
      </p>

      {brief.provenance ? (
        <EvidenceBar evidence={brief.provenance} variant="block" className="mt-4" />
      ) : null}
    </section>
  );
}
