"use client";

import { Info } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import type { ExposureAbsenceReason } from "@/contracts/journey";
import { ABSENCE_BODY, ABSENCE_TITLE } from "@/features/journeys/journey-copy";

/**
 * Why the regional air context is unavailable — one of six reasons, each with its
 * own sentence. This is an honest empty state, not a hidden panel: it says which
 * fact is missing and never shows a placeholder number.
 */
export function JourneyAbsence({ reason }: { reason: ExposureAbsenceReason }) {
  const { t } = useLocale();

  return (
    <section
      aria-labelledby="journey-absence-heading"
      data-testid="journey-absence"
      data-reason={reason}
      className="rounded-[var(--radius-lg)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-sunken)] p-5 sm:p-6"
    >
      <h2
        id="journey-absence-heading"
        className="t-h3 flex items-center gap-2 text-[var(--text-primary)]"
      >
        <Info aria-hidden="true" className="size-4 text-[var(--forest-600)]" strokeWidth={1.75} />
        {t("journeys.absence.heading")}
      </h2>
      <p className="t-body mt-2 font-medium text-[var(--text-primary)]">
        {t(ABSENCE_TITLE[reason])}
      </p>
      <p className="t-sm mt-1 max-w-[62ch] text-[var(--text-secondary)]">
        {t(ABSENCE_BODY[reason])}
      </p>
    </section>
  );
}
