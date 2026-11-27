"use client";

import { useLocale } from "@/components/providers/locale-provider";
import { ChoiceGroup, type ChoiceOption } from "@/features/household/choice-group";
import { INDOOR_HVAC, type IndoorHvac } from "@/contracts/indoor";
import type { MessageKey } from "@/lib/i18n";

const LABELS: Record<IndoorHvac, MessageKey> = {
  yes: "indoors.hvac.yes",
  no: "indoors.hvac.no",
  "not-sure": "indoors.hvac.notSure",
};

const OPTIONS: readonly ChoiceOption<IndoorHvac>[] = INDOOR_HVAC.map((id) => ({
  id,
  labelKey: LABELS[id],
}));

/**
 * The one indoor-specific question (ADR-028 §4).
 *
 * It exists because a filter step is only honest for a home with a ducted system
 * that takes a filter — a split or window unit does not qualify. The answer lives
 * in this component's parent for the length of the visit: it is not saved, not
 * added to the household profile and not sent anywhere.
 */
export function IndoorHvacQuestion({
  value,
  onChange,
}: {
  value: IndoorHvac | null;
  onChange: (next: IndoorHvac) => void;
}) {
  const { t } = useLocale();

  return (
    <section
      data-testid="indoors-hvac"
      data-value={value ?? "unanswered"}
      aria-labelledby="indoors-hvac-heading"
      className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6"
    >
      <div className="space-y-1.5">
        <h2 id="indoors-hvac-heading" className="t-h3 text-[var(--text-primary)]">
          {t("indoors.hvac.title")}
        </h2>
        <p className="t-sm max-w-[68ch] text-[var(--text-secondary)]">{t("indoors.hvac.body")}</p>
      </div>

      <div className="mt-4">
        <ChoiceGroup
          label={t("indoors.hvac.title")}
          options={OPTIONS}
          value={value}
          onChange={onChange}
          t={t}
          testId="indoors-hvac-choices"
        />
      </div>

      <div className="mt-3 space-y-1">
        <p className="t-caption max-w-[68ch] text-[var(--text-muted)]">
          {t("indoors.hvac.clarify")}
        </p>
        <p className="t-caption text-[var(--text-muted)]">{t("indoors.hvac.session")}</p>
      </div>
    </section>
  );
}
