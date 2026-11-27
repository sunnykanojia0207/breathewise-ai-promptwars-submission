"use client";

import { Check } from "lucide-react";
import type { MessageKey } from "@/lib/i18n";
import { cn } from "@/lib/cn";

/**
 * The only two answer controls in the product (DESIGN.md §11).
 *
 * Real buttons with `aria-pressed`, inside a labelled group — not divs, not a
 * custom select. Keyboard and screen-reader behaviour come from the platform.
 */
export interface ChoiceOption<T extends string> {
  id: T;
  labelKey: MessageKey;
}

const BASE =
  "flex w-full items-center justify-between gap-3 rounded-[var(--radius-md)] border px-4 py-3 text-left text-sm transition-colors duration-[var(--motion-fast)]";
const SELECTED = "border-[var(--forest-600)] bg-[var(--forest-50)] text-[var(--forest-700)]";
const UNSELECTED =
  "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]";

export function ChoiceGroup<T extends string>({
  label,
  options,
  value,
  onChange,
  t,
  testId,
}: {
  label: string;
  options: readonly ChoiceOption<T>[];
  value: T | null;
  onChange: (next: T) => void;
  t: (key: MessageKey) => string;
  testId?: string;
}) {
  return (
    <div role="group" aria-label={label} data-testid={testId} className="grid gap-2 sm:grid-cols-3">
      {options.map((option) => {
        const selected = value === option.id;
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.id)}
            className={cn(BASE, selected ? SELECTED : UNSELECTED)}
          >
            <span className="font-medium">{t(option.labelKey)}</span>
            {selected ? <Check aria-hidden="true" className="size-4 shrink-0" /> : null}
          </button>
        );
      })}
    </div>
  );
}

export function MultiChoiceGroup<T extends string>({
  label,
  options,
  values,
  onChange,
  t,
  exclusiveId,
  testId,
}: {
  label: string;
  options: readonly ChoiceOption<T>[];
  values: readonly T[];
  onChange: (next: T[]) => void;
  t: (key: MessageKey) => string;
  /** Selecting this option clears the others; selecting another clears it. */
  exclusiveId: T;
  testId?: string;
}) {
  function toggle(id: T) {
    if (id === exclusiveId) {
      onChange([exclusiveId]);
      return;
    }
    const withoutExclusive = values.filter((value) => value !== exclusiveId);
    onChange(
      withoutExclusive.includes(id)
        ? withoutExclusive.filter((value) => value !== id)
        : [...withoutExclusive, id],
    );
  }

  return (
    <div role="group" aria-label={label} data-testid={testId} className="grid gap-2 sm:grid-cols-2">
      {options.map((option) => {
        const selected = values.includes(option.id);
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={selected}
            onClick={() => toggle(option.id)}
            className={cn(BASE, selected ? SELECTED : UNSELECTED)}
          >
            <span className="font-medium">{t(option.labelKey)}</span>
            {selected ? <Check aria-hidden="true" className="size-4 shrink-0" /> : null}
          </button>
        );
      })}
    </div>
  );
}
