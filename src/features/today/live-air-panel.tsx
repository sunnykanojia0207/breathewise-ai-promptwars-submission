"use client";

import { ExternalLink } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import type { FreshnessAssessment } from "@/domain/freshness";
import type { TodayLiveExtras } from "@/domain/today";
import { formatDate, formatTime, formatWithUnit, type MessageKey } from "@/lib/i18n";

/**
 * The provider block: what Open-Meteo actually returned, in its own units, with
 * its own indices and its own attribution.
 *
 * Three rules this component exists to enforce:
 *
 *   1. **A model is not a station.** The disclaimer sits above the values, and no
 *      station name is invented anywhere in the product.
 *   2. **A missing value stays missing.** A `null` pollutant renders as
 *      "Not available" with the reason; it is never dropped from the grid, which
 *      would imply the provider does not measure it.
 *   3. **Indices are not interchangeable.** US AQI and European AQI are labelled
 *      with their own standards and carry a line saying neither is CPCB.
 */

const POLLUTANT_LABEL: Record<string, MessageKey> = {
  pm2_5: "live.pollutant.pm2_5",
  pm10: "live.pollutant.pm10",
  carbon_monoxide: "live.pollutant.carbon_monoxide",
  nitrogen_dioxide: "live.pollutant.nitrogen_dioxide",
  sulphur_dioxide: "live.pollutant.sulphur_dioxide",
  ozone: "live.pollutant.ozone",
};

const INDEX_LABEL: Record<string, MessageKey> = {
  us_aqi: "live.index.us_aqi",
  european_aqi: "live.index.european_aqi",
};

const CARD =
  "rounded-[var(--radius-lg)] border border-[var(--forest-100)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-raised)] sm:p-6";

export function LiveAirPanel({
  live,
  observedAt,
  retrievedAt,
  freshness,
}: {
  live: TodayLiveExtras;
  observedAt: string;
  retrievedAt: string;
  freshness: FreshnessAssessment;
}) {
  const { t, locale } = useLocale();
  const cacheMinutes = live.cacheAgeMs === null ? 0 : Math.round(live.cacheAgeMs / 60_000);
  const attribution = t("live.attribution");
  const modeDetail =
    live.origin === "cached"
      ? t("live.mode.cachedDetail", { minutes: cacheMinutes })
      : t("live.mode.liveDetail");

  return (
    <section
      data-testid="live-air-panel"
      data-origin={live.origin}
      data-freshness={freshness.state}
      aria-labelledby="live-air-heading"
      className={CARD}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="t-micro text-[var(--text-muted)]">{t("live.eyebrow")}</p>
          <h2 id="live-air-heading" className="t-h3 mt-1 text-[var(--text-primary)]">
            {t("live.title")}
          </h2>
        </div>
        <span className="t-caption text-[var(--text-muted)]" data-testid="live-mode-detail">
          {modeDetail}
        </span>
      </div>

      <p className="t-sm mt-3 text-[var(--text-secondary)]" data-testid="live-model-note">
        {t("live.modelNote")} {t("live.stationNote")}
      </p>

      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <div>
          <h3 className="t-micro text-[var(--text-muted)]">{t("live.pollutants")}</h3>
          <dl className="mt-2 space-y-1.5" data-testid="live-pollutants">
            {live.pollutants.map((pollutant) => (
              <div key={pollutant.code} className="flex items-baseline justify-between gap-3">
                <dt className="t-sm text-[var(--text-secondary)]">
                  {t(POLLUTANT_LABEL[pollutant.code] ?? "live.pollutants")}
                </dt>
                <dd
                  className="t-sm tabular-nums text-[var(--text-primary)]"
                  data-testid={`pollutant-${pollutant.code}`}
                  data-value={pollutant.value === null ? "null" : String(pollutant.value)}
                >
                  {pollutant.value === null ? (
                    <span className="text-[var(--text-muted)]" title={t("live.notAvailableReason")}>
                      {t("live.notAvailable")}
                    </span>
                  ) : (
                    formatWithUnit(pollutant.value, pollutant.unit, locale)
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <div>
          <h3 className="t-micro text-[var(--text-muted)]">{t("live.indices")}</h3>
          <dl className="mt-2 space-y-1.5" data-testid="live-indices">
            {live.indices.map((index) => (
              <div key={index.code} className="flex items-baseline justify-between gap-3">
                <dt className="t-sm text-[var(--text-secondary)]">
                  {t(INDEX_LABEL[index.code] ?? "live.indices")}
                  <span className="t-caption ml-1 block text-[var(--text-muted)]">
                    {index.standard}
                  </span>
                </dt>
                <dd
                  className="t-sm tabular-nums text-[var(--text-primary)]"
                  data-testid={`index-${index.code}`}
                  data-unit={index.unit}
                  data-cpcb="false"
                >
                  {index.value === null ? (
                    <span className="text-[var(--text-muted)]">{t("live.notAvailable")}</span>
                  ) : (
                    formatWithUnit(index.value, index.unit, locale, 0)
                  )}
                </dd>
              </div>
            ))}
          </dl>
          <p className="t-caption mt-3 text-[var(--text-muted)]" data-testid="live-index-note">
            {t("live.index.note")}
          </p>
        </div>
      </div>

      <dl className="mt-5 grid gap-2 border-t border-[var(--border-hairline)] pt-4 sm:grid-cols-2">
        <div className="flex items-baseline justify-between gap-3 sm:justify-start">
          <dt className="t-caption text-[var(--text-muted)]">{t("live.observed")}</dt>
          <dd className="t-caption text-[var(--text-secondary)]" data-testid="live-observed-at">
            {formatDate(observedAt, locale)}, {formatTime(observedAt, locale)}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-3 sm:justify-start">
          <dt className="t-caption text-[var(--text-muted)]">{t("live.retrieved")}</dt>
          <dd className="t-caption text-[var(--text-secondary)]" data-testid="live-retrieved-at">
            {formatDate(retrievedAt, locale)}, {formatTime(retrievedAt, locale)}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-3 sm:justify-start">
          <dt className="t-caption text-[var(--text-muted)]">{t("live.coordinates")}</dt>
          <dd className="t-caption text-[var(--text-secondary)]" data-testid="live-coordinates">
            {live.location.latitude.toFixed(4)}, {live.location.longitude.toFixed(4)} ·{" "}
            {live.location.timezone}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-3 sm:justify-start">
          <dt className="t-caption text-[var(--text-muted)]">{t("live.sourceLabel")}</dt>
          <dd className="t-caption text-[var(--text-secondary)]">
            <a
              className="inline-flex items-center gap-1 underline decoration-[var(--border-strong)] underline-offset-2 hover:text-[var(--text-primary)]"
              href={live.attribution.url}
              target="_blank"
              rel="noreferrer noopener"
            >
              {attribution}
              <ExternalLink aria-hidden="true" className="size-3" strokeWidth={2} />
            </a>
            <span className="mx-1" aria-hidden="true">
              ·
            </span>
            <a
              className="underline decoration-[var(--border-strong)] underline-offset-2 hover:text-[var(--text-primary)]"
              href={live.attribution.termsUrl}
              target="_blank"
              rel="noreferrer noopener"
            >
              {t("live.terms")}
            </a>
          </dd>
        </div>
      </dl>
    </section>
  );
}
