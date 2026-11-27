"use client";

import { useLocale } from "@/components/providers/locale-provider";
import type { TodayClock } from "@/domain/today";
import { formatDate, formatTime } from "@/lib/i18n";

/**
 * Says out loud where "now" came from.
 *
 * When a fixture declares its own scenario clock, the age on screen is measured
 * against the scenario, not the wall clock. Saying that in the same block as the
 * freshness chip is the difference between a demonstration and a false claim.
 */
export function ScenarioNote({ clock, className }: { clock: TodayClock; className?: string }) {
  const { t, locale } = useLocale();
  if (!clock.simulated) return null;

  return (
    <p data-testid="scenario-note" className={className ?? "t-caption text-[var(--text-muted)]"}>
      {t("freshness.scenarioNote", {
        time: `${formatDate(clock.effectiveAt, locale)}, ${formatTime(clock.effectiveAt, locale)}`,
      })}
    </p>
  );
}
