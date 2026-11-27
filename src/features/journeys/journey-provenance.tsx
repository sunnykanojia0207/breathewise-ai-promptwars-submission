"use client";

import { useLocale } from "@/components/providers/locale-provider";
import type { JourneyMeta } from "@/contracts/journey-view";
import { formatDate, formatTime } from "@/lib/i18n";

/**
 * Source and timing of the forecast the comparison used. These come from the
 * server `meta`, so the page and the API cannot disagree about provenance.
 */
export function JourneyProvenance({ meta }: { meta: JourneyMeta }) {
  const { t, locale } = useLocale();
  const { forecast } = meta;

  return (
    <section
      aria-labelledby="journey-provenance-heading"
      data-testid="journey-provenance"
      className="text-[var(--text-muted)]"
    >
      <h2 id="journey-provenance-heading" className="t-label text-[var(--text-primary)]">
        {t("journeys.provenance.title")}
      </h2>
      <ul className="mt-2 space-y-1">
        <li className="t-caption" data-testid="journey-provenance-source">
          {t("journeys.provenance.source", { source: meta.sources.join(", ") })}
        </li>
        <li className="t-caption">
          {t("journeys.provenance.generated", {
            when: `${formatDate(meta.generatedAt, locale)}, ${formatTime(meta.generatedAt, locale)}`,
          })}
        </li>
        <li className="t-caption">
          {t("journeys.provenance.period", { interval: forecast.interval })}
        </li>
        <li className="t-caption">
          {t("journeys.provenance.provider", { provider: meta.provider.label })}
        </li>
      </ul>
    </section>
  );
}
