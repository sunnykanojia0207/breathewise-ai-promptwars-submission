import "server-only";

import { DEFAULT_ACH, SIZING_FORMULA } from "@/contracts/indoor";
import type { IndoorPlan } from "@/contracts/indoor";
import type { CurrentTodayView } from "@/domain/today";
import {
  indoorActionEvidenceId,
  indoorActionRuleId,
  indoorActionSlug,
  indoorBundleActions,
  indoorPlanSummary,
  type IndoorPlanSummary,
} from "@/domain/indoor-briefing";
import type { AiEvidenceItem, AiRuleItem } from "@/services/ai/context";

/**
 * The Indoor Coach bundle (Phase 3.8, ADR-037).
 *
 * Everything here is derived from a plan the **server** recomputed, so no id, tier,
 * number or sentence can arrive from the browser. What the bundle deliberately does
 * not contain is as important as what it does:
 *
 *  - **no room, no volume, no CADR** (OD-3.16). The reader's dimensions never leave
 *    their browser, so nothing here can leak them back in a citation;
 *  - **no action minutes**. The cards show a duration; a model that restated one
 *    would fail the numeric guard, so the coach explains *why* an action applies
 *    rather than how long it takes;
 *  - **no outdoor concentration**. Indoor guidance must not become a reading, so the
 *    band travels as a categorical fact and `aq.*` never appears;
 *  - **no plan check state** — the ledger is not a source for this workflow.
 *
 * The band item is conditional (OD-3.19): an expired outdoor sample removes the
 * cross-reference, it does not block indoor guidance.
 */

const RESOLUTION = "household answers + cited action library";
const SIZING_RESOLUTION = "documented method, not a measurement";
const SIZING_LIMITATIONS = [
  "sizing-arithmetic",
  "ach-assumption",
  "not-a-measurement",
  "single-room",
] as const;

export interface IndoorEvidenceBundle {
  evidence: AiEvidenceItem[];
  rules: AiRuleItem[];
  summary: IndoorPlanSummary;
}

export function evidenceFromIndoorPlan(
  plan: IndoorPlan,
  options: { view?: CurrentTodayView | null; at: string } = { at: new Date(0).toISOString() },
): IndoorEvidenceBundle {
  const view = options.view ?? null;
  const at = view?.clock.effectiveAt ?? options.at;
  const bundled = indoorBundleActions(plan);

  const evidence: AiEvidenceItem[] = [];
  const rules: AiRuleItem[] = [];

  if (view !== null) {
    evidence.push({
      id: "band.current",
      scope: "band",
      label: view.band.nameKey,
      kind: "modelled",
      // A band name is not a reading. `0` here would be a fabricated concentration.
      value: null,
      unit: null,
      at,
      isDemo: true,
      resolution: "regional model grid",
      limitationCodes: [...view.limitationCodes].slice(0, 6),
    });
  }

  for (const action of bundled) {
    evidence.push({
      id: indoorActionEvidenceId(action),
      scope: "indoor",
      label: action.titleKey,
      kind: "modelled",
      value: null,
      unit: null,
      at,
      isDemo: true,
      resolution: RESOLUTION,
      limitationCodes: ["not-a-measurement"],
    });

    rules.push({
      id: indoorActionRuleId(action),
      scope: "rule",
      ruleId: indoorActionSlug(action),
      // The reference library has one indoor period; the coach never claims a time.
      period: "indoor",
    });
  }

  evidence.push({
    id: "indoor.sizing-ach",
    scope: "indoor",
    label: "documented air-change assumption",
    kind: "estimated",
    value: DEFAULT_ACH,
    unit: null,
    at,
    isDemo: true,
    resolution: RESOLUTION,
    limitationCodes: [...SIZING_LIMITATIONS],
  });

  evidence.push({
    id: "indoor.sizing-method",
    scope: "indoor",
    label: SIZING_FORMULA.id,
    kind: "estimated",
    // The formula and its citation travel as a categorical fact; no computed size does.
    value: null,
    unit: null,
    at,
    isDemo: true,
    resolution: SIZING_RESOLUTION,
    limitationCodes: [...SIZING_LIMITATIONS],
  });

  return { evidence, rules, summary: indoorPlanSummary(plan) };
}
