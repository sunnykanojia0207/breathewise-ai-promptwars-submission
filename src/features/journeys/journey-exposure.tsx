"use client";

import { MapPin, Waves } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import { Badge } from "@/components/ui/badge";
import { BandMeter } from "@/components/ds/band-meter";
import type { BandOrdinal } from "@/contracts/air-quality";
import type { ExposureOpportunity } from "@/contracts/journey";
import { BAND_LABEL } from "@/features/journeys/journey-copy";
import { formatWithUnit } from "@/lib/i18n";

type PresentExposure = Extract<ExposureOpportunity, { state: "present" }>;

/**
 * The journey-level exposure panel. It appears **once** for the journey: the
 * forecast is a regional model grid, so repeating it per mode would present one
 * value as three measurements.
 *
 * The anchor's own timestamp is shown, plus how far it is from the departure, so a
 * reader can see that a three-hourly point is being used. The category keeps its
 * indicative qualification and the 24-hour/three-hourly disclosure.
 */
export function JourneyExposure({ exposure }: { exposure: PresentExposure }) {
  const { t, locale } = useLocale();

  return (
    <section
      aria-labelledby="journey-exposure-heading"
      data-testid="journey-exposure"
      data-band={exposure.bandOrdinal}
      data-indicative="true"
      className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id="journey-exposure-heading"
            className="t-h2 flex items-center gap-2 text-[var(--text-primary)]"
          >
            <Waves
              aria-hidden="true"
              className="size-5 text-[var(--forest-600)]"
              strokeWidth={1.75}
            />
            {t("journeys.exposure.title")}
          </h2>
          <p className="t-sm mt-1.5 max-w-[62ch] text-[var(--text-secondary)]">
            {t("journeys.exposure.scope")}
          </p>
        </div>
        <Badge tone="neutral" data-testid="journey-exposure-indicative">
          {t("journeys.exposure.indicative")}
        </Badge>
      </div>

      <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-2">
        <span
          className="t-metric-xl tabular-nums text-[var(--text-primary)]"
          data-testid="journey-exposure-value"
        >
          {formatWithUnit(exposure.anchor.value, exposure.anchor.unit, locale)}
        </span>
        <span className="t-h3 flex items-center gap-2 text-[var(--text-primary)]">
          <BandMeter ordinal={exposure.bandOrdinal as BandOrdinal} />
          <span data-testid="journey-exposure-band">{t(BAND_LABEL[exposure.bandNameKey])}</span>
        </span>
        <span className="t-caption text-[var(--text-muted)]">
          {t("journeys.exposure.anchorDistance", {
            minutes: exposure.anchor.minutesFromDeparture,
          })}
        </span>
      </div>

      <p
        className="t-caption mt-3 flex items-start gap-2 text-[var(--text-secondary)]"
        data-testid="journey-exposure-anchor"
      >
        <MapPin
          aria-hidden="true"
          className="mt-0.5 size-3.5 shrink-0 text-[var(--forest-500)]"
          strokeWidth={1.75}
        />
        {t("journeys.exposure.anchor", {
          date: exposure.anchor.localDate,
          time: exposure.anchor.localTime,
        })}
      </p>

      <div className="mt-4 space-y-1.5 border-t border-[var(--border-hairline)] pt-3">
        <p className="t-caption text-[var(--text-muted)]" data-testid="journey-exposure-disclosure">
          {t("band.averagingDisclosure")}
        </p>
        <p className="t-caption text-[var(--text-muted)]">{t("journeys.exposure.notDose")}</p>
      </div>
    </section>
  );
}
