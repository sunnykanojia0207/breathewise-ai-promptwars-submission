"use client";

import { ShieldAlert } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import type { JourneyLimitationCode } from "@/contracts/journey";
import { LIMITATION_LABEL } from "@/features/journeys/journey-copy";

/**
 * The limitation codes the comparison returned, verbatim and in order. They are
 * rendered rather than summarised so a reader sees the same list the API returns.
 */
export function JourneyLimitations({ codes }: { codes: readonly JourneyLimitationCode[] }) {
  const { t } = useLocale();

  return (
    <section
      aria-labelledby="journey-limitations-heading"
      data-testid="journey-limitations"
      data-codes={codes.join(" ")}
      className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-5 sm:p-6"
    >
      <h2
        id="journey-limitations-heading"
        className="t-h3 flex items-center gap-2 text-[var(--text-primary)]"
      >
        <ShieldAlert
          aria-hidden="true"
          className="size-4 text-[var(--forest-600)]"
          strokeWidth={1.75}
        />
        {t("journeys.limitations.title")}
      </h2>
      <ul className="mt-3 space-y-1.5">
        {codes.map((code) => (
          <li
            key={code}
            data-limitation={code}
            className="t-caption flex gap-2 text-[var(--text-secondary)]"
          >
            <span aria-hidden="true" className="text-[var(--forest-500)]">
              ·
            </span>
            {t(LIMITATION_LABEL[code])}
          </li>
        ))}
      </ul>
    </section>
  );
}
