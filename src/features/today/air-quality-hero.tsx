"use client";

import { useLocale } from "@/components/providers/locale-provider";
import { scopeKeyFor } from "@/lib/provenance-copy";
import type { DataMode } from "@/contracts/air-quality";
import { AirLedger } from "@/components/ds/air-ledger";
import { AbsenceNote } from "@/components/ds/absence-note";
import { BandMeter } from "@/components/ds/band-meter";
import { DemoBadge } from "@/components/ds/demo-badge";
import { EvidenceDisclosure } from "@/features/today/evidence-disclosure";
import { ProviderModeBadge } from "@/features/today/provider-mode-badge";
import { FreshnessBadge } from "@/features/today/freshness-badge";
import { ScenarioNote } from "@/features/today/scenario-note";
import type { CurrentTodayView, TodayView } from "@/domain/today";
import { formatWithUnit, type MessageKey, type Translate } from "@/lib/i18n";
import type { AgeBucket } from "@/domain/freshness";
import { cn } from "@/lib/cn";

type BandNameKey = CurrentTodayView["band"]["nameKey"];

const MEANING_KEY: Record<BandNameKey, MessageKey> = {
  good: "today.hero.meaning.good",
  satisfactory: "today.hero.meaning.satisfactory",
  moderate: "today.hero.meaning.moderate",
  poor: "today.hero.meaning.poor",
  veryPoor: "today.hero.meaning.veryPoor",
  severe: "today.hero.meaning.severe",
};

const BAND_KEY: Record<BandNameKey, MessageKey> = {
  good: "band.good",
  satisfactory: "band.satisfactory",
  moderate: "band.moderate",
  poor: "band.poor",
  veryPoor: "band.veryPoor",
  severe: "band.severe",
};

const CARD =
  "rounded-[var(--radius-lg)] border border-[var(--forest-100)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-raised)] sm:p-6 lg:p-8";

/**
 * The focal point of the screen. One number, one band, one sentence of meaning,
 * then the provenance — in that order, because that is the order a person needs
 * them (DESIGN.md §19.1).
 *
 * The header is shared between the two currencies of the view model so the
 * freshness chip, the sample badge and the evidence disclosure always appear in
 * the same place — whether or not there is a number to show.
 */
/** Age as a phrase, via the same keys the chip uses. */
function agePhrase(t: Translate, bucket: AgeBucket | null): string | null {
  if (!bucket) return null;
  const key: MessageKey =
    bucket.unit === "minutes"
      ? "freshness.age.minutes"
      : bucket.unit === "hours"
        ? "freshness.age.hours"
        : "freshness.age.days";
  return t(key, { count: bucket.value });
}

export function AirQualityHero({
  view,
  dataMode,
}: {
  view: TodayView;
  dataMode?: DataMode | undefined;
}) {
  const { t, locale } = useLocale();
  const age = agePhrase(t, view.freshness.ageBucket);

  const header = (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="t-micro text-[var(--text-muted)]">
          {view.currency === "current" ? t("today.hero.eyebrow") : t("freshness.eyebrow")}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <FreshnessBadge freshness={view.freshness} />
          {view.demoProvenance ? <DemoBadge provenance={view.demoProvenance} /> : null}
          {view.dataMode === "live" || view.dataMode === "cached" ? (
            <ProviderModeBadge mode={view.dataMode} />
          ) : null}
        </div>
      </div>
    </div>
  );

  if (view.currency !== "current") {
    return (
      <section
        data-testid="air-quality-hero"
        data-currency={view.currency}
        aria-labelledby="today-hero-heading"
        className={CARD}
      >
        {header}
        <h2
          id="today-hero-heading"
          className="t-h1 mt-4 text-[var(--text-primary)]"
          data-testid="hero-absence-title"
        >
          {t("freshness.absent.title")}
        </h2>
        <p className="t-body-lg measure mt-2 text-[var(--text-secondary)]">
          {age ? t("freshness.absent.body", { age }) : t("freshness.absent.bodyUnavailable")}
        </p>

        <AbsenceNote reason={view.absenceReason} className="mt-4" />

        {view.recordedValue ? (
          <div
            data-testid="recorded-sample"
            className="mt-4 rounded-[var(--radius-md)] border border-dashed border-[var(--border-hairline)] bg-[var(--bg-sunken)] px-4 py-3"
          >
            <p className="t-micro text-[var(--text-muted)]">{t("freshness.recordedSample")}</p>
            <p className="t-h3 mt-1 text-[var(--text-secondary)]">
              {formatWithUnit(view.recordedValue.value, view.recordedValue.unit, locale)}
            </p>
          </div>
        ) : null}

        <div className="mt-6 border-t border-[var(--border-hairline)] pt-4">
          <EvidenceDisclosure
            fixtureId={view.fixtureId}
            generatedAt={view.generatedAt}
            source={view.source}
            limitationCodes={view.limitationCodes}
            freshness={view.freshness}
            clock={view.clock}
            recordedValue={view.recordedValue}
            evidence={view.concentration}
          />
        </div>

        <ScenarioNote clock={view.clock} className="t-caption mt-4 text-[var(--text-muted)]" />
        <p className="t-caption mt-2 text-[var(--text-muted)]">{t("today.hero.disclaimer")}</p>
      </section>
    );
  }

  const bandName = t(BAND_KEY[view.band.nameKey]);
  const notice =
    view.freshness.state === "stale"
      ? t("freshness.notice.stale")
      : view.freshness.state === "aging"
        ? t("freshness.notice.aging")
        : null;

  return (
    <section
      data-testid="air-quality-hero"
      data-currency="current"
      data-freshness={view.freshness.state}
      aria-labelledby="today-hero-heading"
      className={CARD}
    >
      {header}

      {view.dataMode === "demo_fallback" ? (
        <p
          data-testid="fallback-notice"
          className="t-sm mt-4 rounded-[var(--radius-sm)] border border-[var(--amber-100)] bg-[var(--surface-caution)] px-3 py-2 text-[var(--text-secondary)]"
        >
          {t("live.mode.demoFallbackDetail")}
        </p>
      ) : null}

      <div className="mt-3">
        <p className="flex items-baseline gap-2">
          <span className="t-metric-xl text-[var(--text-primary)]" data-testid="pm25-value">
            {formatWithUnit(view.concentration.value, "", locale).trim()}
          </span>
          <span className="t-h3 font-medium text-[var(--text-secondary)]">
            {view.concentration.unit}
          </span>
          <span className="sr-only">{t("today.hero.unitNote")}</span>
        </p>

        <p className="mt-3 flex flex-wrap items-center gap-3">
          <BandMeter ordinal={view.band.ordinal} />
          <span className="t-h3 text-[var(--text-primary)]" data-testid="band-name">
            {bandName}
          </span>
          <span className="t-caption text-[var(--text-muted)]">{view.concentration.interval}</span>
        </p>
        <h2 id="today-hero-heading" className="sr-only">
          {t("page.today.title")} — {bandName}
        </h2>
      </div>

      <p className="t-body-lg measure mt-4 text-[var(--text-secondary)]">
        {t(MEANING_KEY[view.band.nameKey], { scope: t(scopeKeyFor(dataMode)) })}
      </p>

      {notice ? (
        <p
          data-testid="freshness-notice"
          className={cn(
            "t-sm mt-4 rounded-[var(--radius-sm)] border px-3 py-2 text-[var(--text-secondary)]",
            view.freshness.state === "stale"
              ? "border-[var(--border-strong)] bg-[var(--bg-sunken)]"
              : "border-[var(--border-hairline)] bg-[var(--bg-sunken)]",
          )}
        >
          {notice}
        </p>
      ) : null}

      <AirLedger
        ordinal={view.band.ordinal}
        percent={view.ledgerPercent}
        capped={view.meterCapped}
        className="mt-6"
      />

      <div className="mt-6 border-t border-[var(--border-hairline)] pt-4">
        <EvidenceDisclosure
          fixtureId={view.fixtureId}
          generatedAt={view.generatedAt}
          source={view.source}
          limitationCodes={view.limitationCodes}
          freshness={view.freshness}
          clock={view.clock}
          evidence={view.concentration}
        />
      </div>

      <ScenarioNote clock={view.clock} className="t-caption mt-4 text-[var(--text-muted)]" />
      <p className="t-caption mt-2 text-[var(--text-muted)]">{t("today.hero.disclaimer")}</p>
    </section>
  );
}
