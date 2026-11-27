"use client";

import { Compass, Info, Leaf, Wallet } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";

/**
 * The scope notice. A comparison screen is where a reader is most likely to assume
 * a route measurement, an emissions estimate or a recommendation, so the limits are
 * stated before the form rather than after the result (DESIGN.md §16).
 */
export function JourneyNotice() {
  const { t } = useLocale();

  const bullets = [
    { icon: Compass, key: "journeys.notice.bulletRegional" as const },
    { icon: Leaf, key: "journeys.notice.bulletEmissions" as const },
    { icon: Wallet, key: "journeys.notice.bulletCost" as const },
  ];

  return (
    <section
      aria-labelledby="journey-notice-heading"
      data-testid="journey-notice"
      className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-5 sm:p-6"
    >
      <h2
        id="journey-notice-heading"
        className="t-h3 flex items-center gap-2 text-[var(--text-primary)]"
      >
        <Info aria-hidden="true" className="size-4 text-[var(--forest-600)]" strokeWidth={1.75} />
        {t("journeys.notice.title")}
      </h2>
      <p className="t-sm mt-1.5 max-w-[68ch] text-[var(--text-secondary)]">
        {t("journeys.notice.body")}
      </p>
      <ul className="mt-4 grid gap-2.5 sm:grid-cols-3">
        {bullets.map(({ icon: Icon, key }) => (
          <li key={key} className="flex gap-2 text-[var(--text-secondary)]">
            <Icon
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-[var(--forest-500)]"
              strokeWidth={1.75}
            />
            <span className="t-caption">{t(key)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
