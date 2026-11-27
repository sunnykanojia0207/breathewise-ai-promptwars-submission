"use client";

import { useLocale } from "@/components/providers/locale-provider";
import type { FreshnessAssessment, FreshnessState } from "@/domain/freshness";
import { formatDate, formatTime, type MessageKey } from "@/lib/i18n";
import { cn } from "@/lib/cn";

export const FRESHNESS_LABEL_KEY: Record<FreshnessState, MessageKey> = {
  fresh: "freshness.label.fresh",
  aging: "freshness.label.aging",
  stale: "freshness.label.stale",
  expired: "freshness.label.expired",
  unavailable: "freshness.label.unavailable",
};

/** One tint family per state, from existing role tokens only (no new colours). */
const SURFACE: Record<FreshnessState, string> = {
  fresh: "border-[var(--forest-100)] bg-[var(--forest-50)] text-[var(--forest-700)]",
  aging: "border-[var(--border-hairline)] bg-[var(--bg-sunken)] text-[var(--ink-600)]",
  stale: "border-[var(--border-strong)] bg-[var(--bg-sunken)] text-[var(--text-primary)]",
  expired: "border-[var(--clay-100)] bg-[var(--surface-danger)] text-[var(--clay-700)]",
  unavailable: "border-[var(--border-hairline)] bg-[var(--bg-sunken)] text-[var(--text-secondary)]",
};

const DOT: Record<FreshnessState, string> = {
  fresh: "bg-[var(--forest-500)]",
  aging: "bg-[var(--ink-500)]",
  stale: "bg-[var(--ink-700)]",
  expired: "bg-[var(--clay-600)]",
  unavailable: "bg-[var(--ink-300)]",
};

export function ageText(freshness: FreshnessAssessment): MessageKey | null {
  if (!freshness.ageBucket) return null;
  const key: MessageKey =
    freshness.ageBucket.unit === "minutes"
      ? "freshness.age.minutes"
      : freshness.ageBucket.unit === "hours"
        ? "freshness.age.hours"
        : "freshness.age.days";
  return key;
}

/**
 * The freshness state, as a chip. It is rendered from the assessment the service
 * produced for *this* request — no component recalculates an age, and nothing here
 * reads a clock.
 */
export function FreshnessBadge({
  freshness,
  className,
}: {
  freshness: FreshnessAssessment;
  className?: string;
}) {
  const { t, locale } = useLocale();
  const key = ageText(freshness);
  const age = key && freshness.ageBucket ? t(key, { count: freshness.ageBucket.value }) : null;

  return (
    <span
      data-testid="freshness-badge"
      data-state={freshness.state}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] border px-2.5 py-1 text-[0.8125rem] leading-none",
        SURFACE[freshness.state],
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn("size-1.5 shrink-0 rounded-full", DOT[freshness.state])}
      />
      <span className="font-semibold">{t(FRESHNESS_LABEL_KEY[freshness.state])}</span>
      {age ? (
        <>
          <span aria-hidden="true" className="text-[var(--ink-300)]">
            ·
          </span>
          <span>{age}</span>
        </>
      ) : null}
      <span className="sr-only">
        {t("freshness.srLabel", {
          state: t(FRESHNESS_LABEL_KEY[freshness.state]),
          at: `${formatDate(freshness.effectiveAt, locale)}, ${formatTime(freshness.effectiveAt, locale)}`,
        })}
      </span>
    </span>
  );
}
