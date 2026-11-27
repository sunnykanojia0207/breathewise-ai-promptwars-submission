"use client";

import { Clock } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import { INDOOR_SOURCE_LIBRARY } from "@/domain/indoor";
import type { IndoorPlanAction } from "@/contracts/indoor";
import { formatDate, type MessageKey } from "@/lib/i18n";

const EFFORT: Record<IndoorPlanAction["effort"], MessageKey> = {
  low: "indoors.plan.effort.low",
  medium: "indoors.plan.effort.medium",
  high: "indoors.plan.effort.high",
};

/**
 * One row of the plan — rendered from the domain object alone.
 *
 * The card cannot decide whether an action applies, change its tier, or add a
 * claim: title, reason, effort, optional instruction duration and citation all come
 * from `buildIndoorPlan`. `minutes` is labelled as an instruction, never as a
 * clearance time, because the cited sources publish no such figure.
 */
export function IndoorActionCard({
  action,
  position,
}: {
  action: IndoorPlanAction;
  position: number;
}) {
  const { t, locale } = useLocale();
  const source = INDOOR_SOURCE_LIBRARY[action.sourceId];
  // The contract stores copy keys as strings; the domain already validated them
  // against the indoor key shape, so this is a narrowing, not a choice.
  const titleKey = action.titleKey as MessageKey;
  const whyKey = action.whyKey as MessageKey;

  return (
    <li
      data-testid="indoor-action"
      data-action-id={action.id}
      data-tier={action.tier}
      data-position={position}
      className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 transition-colors duration-[var(--motion-fast)] hover:border-[var(--forest-200)] sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <h4 className="t-h3 text-[var(--text-primary)]">{t(titleKey)}</h4>
        <span className="t-micro shrink-0 rounded-[var(--radius-pill)] border border-[var(--border-hairline)] bg-[var(--bg-sunken)] px-2 py-1 text-[var(--text-secondary)]">
          {t("indoors.plan.effortLabel")}: {t(EFFORT[action.effort])}
        </span>
      </div>

      <p className="t-sm text-[var(--text-secondary)]">{t(whyKey)}</p>

      <div className="mt-auto space-y-2 border-t border-[var(--border-hairline)] pt-3">
        {action.minutes !== null ? (
          <div className="space-y-0.5">
            <p className="t-caption flex items-center gap-1.5 text-[var(--text-secondary)]">
              <Clock aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={1.75} />
              <span className="font-medium">
                {t("indoors.plan.minutes", { minutes: action.minutes })}
              </span>
            </p>
            <p className="t-caption pl-5 text-[var(--text-muted)]">
              {t("indoors.plan.minutesNote")}
            </p>
          </div>
        ) : null}

        <p className="t-caption text-[var(--text-muted)]">
          <span className="t-micro mr-1.5 uppercase text-[var(--text-muted)]">
            {t("indoors.plan.source")}
          </span>
          <a
            href={source.url}
            target="_blank"
            rel="noreferrer noopener"
            className="text-[var(--text-secondary)] underline decoration-[var(--border-strong)] underline-offset-2 hover:text-[var(--forest-700)] hover:decoration-[var(--forest-500)]"
          >
            {source.publisher}: {source.title}
          </a>
          <span className="mx-1.5 text-[var(--ink-300)]" aria-hidden="true">
            ·
          </span>
          {t("indoors.plan.retrieved", { date: formatDate(source.retrievedAt, locale) })}
        </p>
      </div>
    </li>
  );
}
