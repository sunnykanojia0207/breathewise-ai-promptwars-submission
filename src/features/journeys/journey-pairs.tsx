"use client";

import { Calculator } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import type { PairwiseComparison } from "@/contracts/journey";
import { MODE_LABEL } from "@/features/journeys/journey-copy";
import { formatCurrency } from "@/lib/i18n";

/**
 * Fare differences, and only that.
 *
 * A pair appears when both fares were entered. The figure is a signed difference
 * between two alternatives, never a summed trip cost and never a "saving": no mode
 * is called cheaper, because nothing here establishes that one is the better trip.
 */
export function JourneyPairs({ pairs }: { pairs: readonly PairwiseComparison[] }) {
  const { t, locale } = useLocale();
  const comparable = pairs.filter((pair) => pair.cost.state === "comparable");

  return (
    <section
      aria-labelledby="journey-pairs-heading"
      data-testid="journey-pairs"
      className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6"
    >
      <h2
        id="journey-pairs-heading"
        className="t-h2 flex items-center gap-2 text-[var(--text-primary)]"
      >
        <Calculator
          aria-hidden="true"
          className="size-5 text-[var(--forest-600)]"
          strokeWidth={1.75}
        />
        {t("journeys.pairs.title")}
      </h2>
      <p className="t-sm mt-1.5 max-w-[62ch] text-[var(--text-secondary)]">
        {t("journeys.pairs.body")}
      </p>

      {comparable.length === 0 ? (
        <p className="t-caption mt-3 text-[var(--text-muted)]" data-testid="journey-pairs-none">
          {t("journeys.pairs.none")}
        </p>
      ) : (
        <ul className="mt-3 space-y-1.5">
          {comparable.map((pair) => {
            if (pair.cost.state !== "comparable") return null;
            const difference = pair.cost.differenceInr;
            // One minus sign, the same character in every language: the value is a
            // signed difference between two alternatives, not a currency total.
            const amount = `${difference < 0 ? "−" : difference > 0 ? "+" : ""}${formatCurrency(
              Math.abs(difference),
              locale,
            )}`;
            const label =
              difference === 0
                ? t("journeys.pairs.same", {
                    a: t(MODE_LABEL[pair.a]),
                    b: t(MODE_LABEL[pair.b]),
                  })
                : t("journeys.pairs.difference", {
                    a: t(MODE_LABEL[pair.a]),
                    b: t(MODE_LABEL[pair.b]),
                    amount,
                  });
            return (
              <li
                key={`${pair.a}-${pair.b}`}
                data-testid="journey-pair"
                data-pair={`${pair.a}-${pair.b}`}
                className="t-sm border-b border-[var(--border-hairline)] py-1.5 text-[var(--text-secondary)] last:border-b-0"
              >
                {label}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
