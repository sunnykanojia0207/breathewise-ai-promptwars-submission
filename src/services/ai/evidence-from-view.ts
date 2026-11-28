import "server-only";

import type { AiEvidenceItem, AiRuleItem } from "@/services/ai/context";
import type { ProviderObservation } from "@/services/air-quality/provider";
import type { DataMode } from "@/services/air-quality/snapshot";
import { evidenceFromObservation } from "@/services/ai/evidence-from-observation";
import type { CurrentTodayView } from "@/domain/today";
import type { Pollutant } from "@/contracts/fixture";

/**
 * The view carries a provider code (`pm2_5`); a reader reads "PM2.5". A live
 * answer wrote "a pm2_5 concentration of 50.8 µg/m³" because the label was the
 * raw code, so the label is now the reader's word. Exhaustive by type: a new
 * pollutant cannot ship without a name.
 */
const POLLUTANT_LABEL: Record<Pollutant, string> = { pm2_5: "PM2.5" };

export interface TodayEvidenceExtras {
  /** The provider observation the view was built from, when there is one. */
  observation?: ProviderObservation | null;
  /** Snapshot mode, so live model data is never labelled as a recording. */
  dataMode?: DataMode;
}

/**
 * Evidence for a Copilot request, derived from the same today view the screen
 * renders. The client cannot supply evidence: a request carries a question and a
 * language only, so a caller cannot introduce a number the application did not
 * compute (AGENTS.md §5.1).
 *
 * The band travels as a categorical item with `value: null` — a band name is not a
 * reading, and `0` would be a fabricated one.
 */
export function evidenceFromTodayView(
  view: CurrentTodayView,
  extras: TodayEvidenceExtras = {},
): {
  evidence: AiEvidenceItem[];
  rules: AiRuleItem[];
} {
  const at = view.clock.effectiveAt;
  const resolution = "regional model grid";
  const limitations = [...view.limitationCodes].slice(0, 6);
  // A fixture view says so itself; a live view is labelled from the snapshot mode.
  const isDemo =
    extras.dataMode === undefined
      ? view.forecast.isDemo
      : extras.dataMode === "demo" || extras.dataMode === "demo_fallback";

  const evidence: AiEvidenceItem[] = [
    {
      id: "aq.current",
      scope: "aq",
      label: `${POLLUTANT_LABEL[view.pollutant]} concentration`,
      kind: view.concentration.kind,
      value: view.concentration.value,
      unit: view.concentration.unit,
      at,
      isDemo,
      resolution,
      limitationCodes: limitations,
    },
    {
      id: "band.current",
      scope: "band",
      label: view.band.nameKey,
      kind: "modelled",
      value: null,
      unit: null,
      at,
      isDemo,
      resolution,
      limitationCodes: limitations,
    },
    {
      id: "aq.peak",
      scope: "aq",
      label: "forecast peak",
      kind: "modelled",
      value: view.briefing.peak.value,
      unit: view.concentration.unit,
      at: view.briefing.peak.at,
      isDemo,
      resolution,
      limitationCodes: limitations,
    },
    {
      id: "aq.cleanest",
      scope: "aq",
      label: "cleanest forecast window",
      kind: "modelled",
      value: view.briefing.cleanest.value,
      unit: view.concentration.unit,
      at: view.briefing.cleanest.at,
      isDemo,
      resolution,
      limitationCodes: limitations,
    },
  ];

  // Companion pollutants and the provider's own US/European indices, only when the
  // live provider returned them. PM2.5 is already `aq.current` above.
  for (const item of evidenceFromObservation({
    observation: extras.observation ?? null,
    dataMode: extras.dataMode,
    limitationCodes: view.limitationCodes,
    fallbackResolution: resolution,
  })) {
    if (evidence.some((existing) => existing.id === item.id)) continue;
    evidence.push(item);
  }

  const seen = new Set<string>();
  const rules: AiRuleItem[] = [];
  for (const item of view.plan) {
    if (seen.has(item.ruleId)) continue;
    seen.add(item.ruleId);
    rules.push({
      id: `rule.${item.ruleId}`,
      scope: "rule",
      ruleId: item.ruleId,
      period: item.period,
    });
  }

  return { evidence, rules };
}
