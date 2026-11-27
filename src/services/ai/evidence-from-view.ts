import "server-only";

import type { AiEvidenceItem, AiRuleItem } from "@/services/ai/context";
import type { CurrentTodayView } from "@/domain/today";

/**
 * Evidence for a Copilot request, derived from the same today view the screen
 * renders. The client cannot supply evidence: a request carries a question and a
 * language only, so a caller cannot introduce a number the application did not
 * compute (AGENTS.md §5.1).
 *
 * The band travels as a categorical item with `value: null` — a band name is not a
 * reading, and `0` would be a fabricated one.
 */
export function evidenceFromTodayView(view: CurrentTodayView): {
  evidence: AiEvidenceItem[];
  rules: AiRuleItem[];
} {
  const at = view.clock.effectiveAt;
  const resolution = "regional model grid";
  const limitations = [...view.limitationCodes].slice(0, 6);

  const evidence: AiEvidenceItem[] = [
    {
      id: "aq.current",
      scope: "aq",
      label: `${view.pollutant} concentration`,
      kind: view.concentration.kind,
      value: view.concentration.value,
      unit: view.concentration.unit,
      at,
      isDemo: true,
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
      isDemo: true,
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
      isDemo: true,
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
      isDemo: true,
      resolution,
      limitationCodes: limitations,
    },
  ];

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
