"use client";

import { ShieldAlert } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import type { MessageKey } from "@/lib/i18n";

const POINTS: MessageKey[] = [
  "indoors.notice.point1",
  "indoors.notice.point2",
  "indoors.notice.point3",
  "indoors.notice.point4",
];

/**
 * The standing limitation, above the recommendations and not dismissible
 * (AGENTS.md §5.4, ADR-028 §5).
 *
 * It says the four things a reader needs before trusting anything below it: there
 * is no sensor, no indoor concentration exists, the steps are general and sourced,
 * and personalisation moves order and wording rather than a measured result.
 */
export function IndoorNotice() {
  const { t } = useLocale();

  return (
    <section
      data-testid="indoors-notice"
      aria-labelledby="indoors-notice-heading"
      className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)]"
    >
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:gap-5 sm:p-6">
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-[var(--radius-pill)] bg-[var(--forest-50)] text-[var(--forest-700)]">
          <ShieldAlert aria-hidden="true" className="size-5" strokeWidth={1.75} />
        </span>
        <div className="min-w-0 space-y-3">
          <div className="space-y-1">
            <h2 id="indoors-notice-heading" className="t-h3 text-[var(--text-primary)]">
              {t("indoors.notice.title")}
            </h2>
            <p className="t-caption text-[var(--text-muted)]">{t("indoors.notice.standing")}</p>
          </div>
          <ul className="grid gap-2 sm:grid-cols-2 sm:gap-x-6">
            {POINTS.map((key) => (
              <li
                key={key}
                className="t-sm flex gap-2.5 text-[var(--text-secondary)] before:mt-[0.55rem] before:size-1.5 before:shrink-0 before:rounded-full before:bg-[var(--forest-300)] before:content-['']"
              >
                {t(key)}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
