"use client";

import { useLocale } from "@/components/providers/locale-provider";
import { DemoBadge } from "@/components/ds/demo-badge";
import { formatDate, formatTime, type MessageKey } from "@/lib/i18n";
import type { Confidence, EvidenceValue } from "@/domain/evidence";
import { cn } from "@/lib/cn";

const CONFIDENCE_LABEL: Record<Confidence, MessageKey> = {
  high: "evidence.confidence.high",
  medium: "evidence.confidence.medium",
  low: "evidence.confidence.low",
};

/**
 * Provenance for one value: source, updated time, interval, resolution,
 * confidence — the five things the boards show and the brief requires.
 *
 * Resolution is a phrase, never a kilometre figure: the grid size is unverified
 * (risk R-4), so the product says "regional model grid".
 */
export function EvidenceBar({
  evidence,
  variant = "inline",
  showDemo = true,
  className,
}: {
  evidence: EvidenceValue<unknown>;
  variant?: "inline" | "block";
  showDemo?: boolean;
  className?: string;
}) {
  const { t, locale } = useLocale();

  const fields: { key: MessageKey; value: string }[] = [
    { key: "evidence.source", value: evidence.sourceLabel },
    {
      key: "evidence.updated",
      value: `${formatDate(evidence.observedAt, locale)}, ${formatTime(evidence.observedAt, locale)}`,
    },
    { key: "evidence.interval", value: evidence.interval },
    { key: "evidence.resolution", value: evidence.resolution },
    { key: "evidence.confidence", value: t(CONFIDENCE_LABEL[evidence.confidence]) },
  ];

  return (
    <div
      data-testid="evidence-bar"
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-1.5",
        variant === "block" &&
          "rounded-[var(--radius-md)] border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-3",
        className,
      )}
    >
      {showDemo && evidence.isDemo && evidence.demoProvenance ? (
        <DemoBadge provenance={evidence.demoProvenance} className="mr-1" />
      ) : null}
      {variant === "inline" ? (
        // Label above value on a phone, inline with separators from `sm` up: a
        // wrapped list that ends each line on a hanging "·" reads like an error.
        <dl className="grid w-full gap-1 sm:flex sm:flex-wrap sm:items-center sm:gap-x-3 sm:gap-y-1">
          {fields.map((field) => (
            <div
              key={field.key}
              className="flex items-baseline gap-1.5 sm:gap-1 sm:whitespace-nowrap sm:before:mr-1.5 sm:before:text-[var(--ink-300)] sm:before:content-['·'] sm:first:before:hidden"
            >
              <dt className="t-caption shrink-0 text-[var(--text-muted)]">{t(field.key)}</dt>
              <dd className="t-caption text-[var(--text-secondary)]">{field.value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <dl className="grid w-full grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
          {fields.map((field, index) => (
            <div
              key={field.key}
              className={cn(
                "flex items-baseline justify-between gap-3",
                index === fields.length - 1 && fields.length % 2 === 1 && "sm:col-span-2",
              )}
            >
              <dt className="t-caption text-[var(--text-muted)]">{t(field.key)}</dt>
              <dd className="t-caption text-right text-[var(--text-secondary)]">{field.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
