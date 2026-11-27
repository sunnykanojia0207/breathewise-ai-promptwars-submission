"use client";

import { useLocale } from "@/components/providers/locale-provider";
import type { CopilotScope } from "@/contracts/ai/copilot";
import type { MessageKey } from "@/lib/i18n";

/**
 * Three suggested questions, derived locally (Phase 3.7).
 *
 * They are *not* model output and they are not fetched: each one is a fixed sentence
 * with at most one fact interpolated from the view the page already rendered (the
 * band name, the peak time, the trend window). So the suggestions cannot describe air
 * the screen is not showing, and asking one costs exactly one Copilot request — the
 * same as typing it.
 *
 * When the view is unavailable there is no band and no peak to name, so the set falls
 * back to questions that need no fact at all.
 */

export interface CopilotSuggestions {
  /** The band's plain-language name, already translated by the page. */
  band: string;
  /** The forecast peak's clock time, already formatted by the page. */
  peak: string;
  /** The community brief's window in hours. */
  hours: number;
}

export interface SuggestedPrompt {
  key: string;
  labelKey: MessageKey;
  params?: Record<string, string | number>;
}

export function suggestedPrompts(
  scope: CopilotScope,
  facts: CopilotSuggestions | null,
): SuggestedPrompt[] {
  if (scope === "community") {
    return [
      { key: "trend", labelKey: "copilot.suggest.trend", params: { hours: facts?.hours ?? 12 } },
      { key: "stations", labelKey: "copilot.suggest.stations" },
      { key: "actions", labelKey: "copilot.suggest.actions" },
    ];
  }

  if (facts === null) {
    return [
      { key: "limits", labelKey: "copilot.suggest.limits" },
      { key: "scope", labelKey: "copilot.suggest.scopeToday" },
      { key: "refuse", labelKey: "copilot.suggest.refuse" },
    ];
  }

  return [
    { key: "band", labelKey: "copilot.suggest.band", params: { band: facts.band } },
    { key: "peak", labelKey: "copilot.suggest.peak", params: { time: facts.peak } },
    { key: "limits", labelKey: "copilot.suggest.limits" },
  ];
}

export function SuggestedPrompts({
  scope,
  facts,
  onPick,
  disabled,
}: {
  scope: CopilotScope;
  facts: CopilotSuggestions | null;
  onPick: (question: string) => void;
  disabled: boolean;
}) {
  const { t } = useLocale();
  const prompts = suggestedPrompts(scope, facts);

  return (
    <section data-testid="copilot-suggestions" className="space-y-2">
      <h2 className="t-label text-[var(--text-primary)]">{t("copilot.suggest.heading")}</h2>
      <ul className="flex flex-wrap gap-2">
        {prompts.map((prompt, index) => {
          const label = t(prompt.labelKey, prompt.params);
          return (
            <li key={prompt.key}>
              <button
                type="button"
                data-testid={`copilot-suggestion-${index}`}
                disabled={disabled}
                onClick={() => onPick(label)}
                className="t-caption rounded-[var(--radius-pill)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-left text-[var(--text-secondary)] transition-colors hover:border-[var(--border-ai)] hover:bg-[var(--surface-ai)] hover:text-[var(--teal-700)] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {label}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
