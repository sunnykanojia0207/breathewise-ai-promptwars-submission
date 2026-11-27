"use client";

import Link from "next/link";
import { ArrowRight, Home } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import { useHousehold } from "@/components/providers/household-provider";
import { Badge } from "@/components/ui/badge";
import { deriveHouseholdSignals } from "@/domain/household";
import type { MessageKey } from "@/lib/i18n";

/**
 * The household strip on Today: what the plan is ordered for, and the way back
 * to change it. It states the *shape* of the answers (chips) and never a number,
 * a name or a condition.
 */
export function HouseholdSummary() {
  const { t } = useLocale();
  const { status, household, profile } = useHousehold();
  const signals = deriveHouseholdSignals(household);

  const chips: { key: MessageKey; className: string }[] = [];
  if (signals) {
    if (signals.sensitiveMember) chips.push({ key: "household.summary.sensitive", className: "" });
    if (signals.indoorCombustion)
      chips.push({ key: "household.summary.combustion", className: "" });
    if (signals.hasPurifier) chips.push({ key: "household.summary.purifier", className: "" });
    if (signals.kitchenExhaust !== "yes")
      chips.push({ key: "household.summary.exhaust", className: "" });
  }

  if (status === "loading") {
    // Reserved height: the strip never pushes the plan down when the read lands.
    return (
      <div aria-hidden="true" className="min-h-[86px]" data-testid="household-summary-loading" />
    );
  }

  if (!household) {
    return (
      <section
        data-testid="household-summary"
        data-state="empty"
        aria-labelledby="household-summary-heading"
        className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 sm:flex-row sm:p-6 sm:items-center sm:justify-between"
      >
        <div className="flex items-start gap-3">
          <span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-pill)] bg-[var(--forest-50)] text-[var(--forest-600)]">
            <Home aria-hidden="true" className="size-4" />
          </span>
          <div>
            <h2 id="household-summary-heading" className="t-h3 text-[var(--text-primary)]">
              {t("household.summary.emptyTitle")}
            </h2>
            <p className="t-sm mt-1 max-w-[58ch] text-[var(--text-secondary)]">
              {t("household.summary.emptyBody")}
            </p>
            <p className="t-caption mt-1 text-[var(--text-muted)]">
              {profile ? t("household.summary.prefsOnly") : t("household.summary.privacy")}
            </p>
          </div>
        </div>
        <Link
          href="/onboarding"
          className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-[var(--radius-pill)] bg-[var(--forest-600)] px-4 py-2 text-sm font-medium text-[var(--bg-surface)] transition-colors duration-[var(--motion-fast)] hover:bg-[var(--forest-700)] sm:self-auto"
        >
          {t("household.summary.emptyCta")}
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </section>
    );
  }

  return (
    <section
      data-testid="household-summary"
      data-state="ready"
      aria-labelledby="household-summary-heading"
      className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 id="household-summary-heading" className="t-h3 text-[var(--text-primary)]">
            {t("household.summary.title")}
          </h2>
          <Badge tone="neutral" data-testid="household-badge">
            {t("household.summary.badge")}
          </Badge>
        </div>
        <Link
          href="/settings#household"
          className="inline-flex items-center gap-1 text-[0.8125rem] font-medium text-[var(--forest-700)] underline decoration-[var(--forest-200)] underline-offset-2 hover:decoration-[var(--forest-600)]"
        >
          {t("household.summary.edit")}
        </Link>
      </div>

      <ul className="mt-4 flex flex-wrap gap-2" data-testid="household-chips">
        {chips.length === 0 ? (
          <li className="t-sm text-[var(--text-secondary)]">{t("household.summary.neutral")}</li>
        ) : (
          chips.map((chip) => (
            <li
              key={chip.key}
              className="rounded-[var(--radius-pill)] border border-[var(--forest-100)] bg-[var(--forest-50)] px-2.5 py-1 text-[0.8125rem] text-[var(--forest-700)]"
            >
              {t(chip.key)}
            </li>
          ))
        )}
      </ul>

      <p className="t-caption mt-3 text-[var(--text-muted)]" data-testid="household-privacy">
        {t("household.summary.privacy")}
      </p>
    </section>
  );
}
