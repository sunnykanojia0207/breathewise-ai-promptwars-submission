"use client";

import { Check } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import { JOURNEY_MODES, MODES_MAX, type JourneyMode } from "@/contracts/journey";
import { MODE_LABEL } from "@/features/journeys/journey-copy";
import { cn } from "@/lib/cn";

/**
 * Mode selection: real buttons with `aria-pressed`, in the canonical order the
 * contract defines. Two to four modes; at the limit an unselected mode is disabled
 * rather than silently dropping a previous choice.
 */
export function ModeChoice({
  value,
  onChange,
  describedBy,
  invalid,
}: {
  value: readonly JourneyMode[];
  onChange: (next: JourneyMode[]) => void;
  describedBy?: string | undefined;
  invalid?: boolean;
}) {
  const { t } = useLocale();
  const atLimit = value.length >= MODES_MAX;

  function toggle(mode: JourneyMode) {
    if (value.includes(mode)) {
      onChange(value.filter((entry) => entry !== mode));
      return;
    }
    if (atLimit) return;
    onChange([...value, mode]);
  }

  return (
    <div
      role="group"
      aria-label={t("journeys.a11y.modes")}
      aria-describedby={describedBy}
      data-invalid={invalid ? "true" : undefined}
      data-testid="journey-modes"
      className="grid grid-cols-2 gap-2 sm:grid-cols-4"
    >
      {JOURNEY_MODES.map((mode) => {
        const selected = value.includes(mode);
        const disabled = !selected && atLimit;
        return (
          <button
            key={mode}
            type="button"
            data-mode={mode}
            aria-pressed={selected}
            disabled={disabled}
            onClick={() => toggle(mode)}
            className={cn(
              "flex items-center justify-between gap-2 rounded-[var(--radius-md)] border px-3.5 py-2.5 text-left text-sm transition-colors duration-[var(--motion-fast)]",
              selected
                ? "border-[var(--forest-600)] bg-[var(--forest-50)] text-[var(--forest-700)]"
                : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]",
              disabled && "opacity-45",
            )}
          >
            <span className="font-medium">{t(MODE_LABEL[mode])}</span>
            {selected ? <Check aria-hidden="true" className="size-4 shrink-0" /> : null}
          </button>
        );
      })}
    </div>
  );
}
