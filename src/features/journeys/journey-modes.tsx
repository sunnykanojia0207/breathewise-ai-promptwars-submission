"use client";

import { Ban, MoveRight } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import type { ModeComparison, UserCost } from "@/contracts/journey";
import { MODE_LABEL } from "@/features/journeys/journey-copy";
import { formatCurrency } from "@/lib/i18n";

function CostValue({ cost }: { cost: UserCost }) {
  const { t, locale } = useLocale();
  if (cost.state === "not-modelled") {
    return <span className="text-[var(--text-muted)]">{t("journeys.modes.costNotModelled")}</span>;
  }
  return (
    <span className="text-[var(--text-primary)]">
      {t("journeys.modes.costProvided", { amount: formatCurrency(cost.amountInr, locale) })}
    </span>
  );
}

/**
 * One row per mode, with emissions and cost as separate columns.
 *
 * No score, no rank, no "best" marker — and no exposure column, because that value
 * belongs to the journey, not to a mode. Emissions are unavailable for every mode,
 * so the state is identical in every row rather than styled to look comparative.
 */
export function JourneyModes({ modes }: { modes: readonly ModeComparison[] }) {
  const { t } = useLocale();

  return (
    <section
      aria-labelledby="journey-modes-heading"
      data-testid="journey-mode-list"
      className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6"
    >
      <h2 id="journey-modes-heading" className="t-h2 text-[var(--text-primary)]">
        {t("journeys.modes.title")}
      </h2>
      <p className="t-sm mt-1.5 max-w-[62ch] text-[var(--text-secondary)]">
        {t("journeys.modes.body")}
      </p>

      <ul className="mt-4 divide-y divide-[var(--border-hairline)]">
        {modes.map((row) => (
          <li
            key={row.mode}
            data-testid="journey-mode"
            data-mode={row.mode}
            className="grid gap-2 py-3 sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1fr)] sm:items-center sm:gap-4"
          >
            <p className="t-body flex items-center gap-2 font-medium text-[var(--text-primary)]">
              <MoveRight
                aria-hidden="true"
                className="size-4 text-[var(--forest-500)]"
                strokeWidth={1.75}
              />
              {t(MODE_LABEL[row.mode])}
            </p>

            <div className="space-y-0.5" data-testid="journey-emissions">
              <p className="t-caption text-[var(--text-muted)]">{t("journeys.modes.emissions")}</p>
              <p className="t-sm flex items-center gap-1.5 text-[var(--text-secondary)]">
                <Ban aria-hidden="true" className="size-3.5 text-[var(--ink-400)]" />
                {t("journeys.modes.emissionsUnavailable")}
              </p>
            </div>

            <div className="space-y-0.5" data-testid="journey-cost">
              <p className="t-caption text-[var(--text-muted)]">{t("journeys.modes.cost")}</p>
              <p className="t-sm tabular-nums">
                <CostValue cost={row.cost} />
              </p>
            </div>
          </li>
        ))}
      </ul>

      <div className="mt-3 space-y-1 border-t border-[var(--border-hairline)] pt-3">
        <p className="t-caption text-[var(--text-muted)]">{t("journeys.modes.emissionsNote")}</p>
        <p className="t-caption text-[var(--text-muted)]">{t("journeys.modes.durationNote")}</p>
      </div>
    </section>
  );
}
