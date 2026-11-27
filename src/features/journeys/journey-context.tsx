"use client";

import { CalendarRange } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import { DemoBadge } from "@/components/ds/demo-badge";
import { FreshnessBadge } from "@/features/today/freshness-badge";
import type { JourneyContext } from "@/contracts/journey-view";
import { formatDate } from "@/lib/i18n";

/**
 * The published window, its freshness and its provenance — rendered from the same
 * server snapshot the comparison will use. The window is shown so a reader can pick
 * a departure inside it; it is never used to derive an anchor in the browser.
 */
export function JourneyContextPanel({ context }: { context: JourneyContext }) {
  const { t, locale } = useLocale();
  const coverage = context.forecast.coverage;

  const windowText = coverage
    ? t("journeys.context.window", {
        from: `${formatDate(coverage.from, locale)} · ${coverage.fromLocalTime}`,
        to: `${formatDate(coverage.to, locale)} · ${coverage.toLocalTime}`,
      })
    : t("journeys.context.noWindow");

  return (
    <section
      aria-labelledby="journey-context-heading"
      data-testid="journey-context"
      data-available={context.available ? "true" : "false"}
      className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          id="journey-context-heading"
          className="t-h3 flex items-center gap-2 text-[var(--text-primary)]"
        >
          <CalendarRange
            aria-hidden="true"
            className="size-4 text-[var(--forest-600)]"
            strokeWidth={1.75}
          />
          {t("journeys.context.title")}
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <DemoBadge provenance={context.demoProvenance} />
          <FreshnessBadge freshness={context.freshness} />
        </div>
      </div>

      <p className="t-sm mt-1.5 max-w-[68ch] text-[var(--text-secondary)]">
        {t("journeys.context.body")}
      </p>
      <p className="t-caption mt-3 text-[var(--text-primary)]" data-testid="journey-coverage">
        {windowText}
      </p>
      {coverage ? (
        <p className="t-caption mt-1 text-[var(--text-muted)]">
          {t("journeys.context.interval", { interval: context.forecast.interval })}
        </p>
      ) : null}
    </section>
  );
}
