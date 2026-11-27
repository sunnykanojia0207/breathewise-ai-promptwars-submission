import type { IndoorPlan, IndoorPlanAction } from "@/contracts/indoor";
import { DEFAULT_ACH } from "@/contracts/indoor";
import { planActionIds } from "@/domain/indoor";
import type { MessageKey } from "@/lib/i18n";

/**
 * The Indoor Coach's deterministic floor (Phase 3.8, ADR-037).
 *
 * The coach explains a plan that already exists, so the version without a model has
 * to be worth reading: it states what the plan is built from, the order it uses, what
 * the purifier arithmetic assumes, and what none of it can know. This module owns
 * that text so the first paint, the post-failure render and the server fallback are
 * the same sentences (ADR-032: presentation text lives in `domain/`).
 *
 * Two rules are structural here:
 *  - the bundle is the **first six actions in plan order** (OD-3.18). The engine can
 *    produce nine; the answer contract can express six. A cap that is not stated is a
 *    silent omission, so `cappedLine` exists and the UI shows it whenever the plan is
 *    longer than the bundle.
 *  - nothing here is a measurement. The only number is the documented air-change
 *    assumption, and it is explicitly *not* the reader's calculator setting: the
 *    sizing card lets them change ACH, and this text says so (owner check, §3).
 */

/** How many of the plan's actions can travel in one bundle. */
export const INDOOR_BUNDLE_ACTION_CAP = 6;

/** The action id the engine uses, without the `indoor.` evidence prefix. */
export function indoorActionSlug(action: IndoorPlanAction): string {
  return action.id.replace("/", "-");
}

/** Evidence id for an action — exactly what `src/domain/indoor.ts` assigns. */
export function indoorActionEvidenceId(action: IndoorPlanAction): string {
  return `indoor.${indoorActionSlug(action)}`;
}

/** Rule id the coach may cite for an action (the guard strips the `rule.` prefix). */
export function indoorActionRuleId(action: IndoorPlanAction): string {
  return `rule.${indoorActionSlug(action)}`;
}

/**
 * The deterministic prefix of the plan that the bundle carries: plan order, which is
 * the order the reader sees on screen.
 */
export function indoorBundleActions(plan: IndoorPlan): IndoorPlanAction[] {
  return plan.groups.flatMap((group) => group.actions).slice(0, INDOOR_BUNDLE_ACTION_CAP);
}

/** Every evidence id a coach answer may cite, derived on the client from its own plan. */
export function indoorCitableEvidenceIds(plan: IndoorPlan): string[] {
  return [
    ...indoorBundleActions(plan).map(indoorActionEvidenceId),
    ...SIZING_EVIDENCE_IDS,
    BAND_EVIDENCE_ID,
  ];
}

/** The two sizing-method items and the outdoor band item, by id. */
export const SIZING_EVIDENCE_IDS = ["indoor.sizing-ach", "indoor.sizing-method"] as const;
export const BAND_EVIDENCE_ID = "band.current";

export interface IndoorExplanatoryLine {
  key: MessageKey;
  params?: Readonly<Record<string, string | number>>;
}

/**
 * The four deterministic lines, in the order a reader needs them: what the plan is,
 * how it is ordered, what the sizing arithmetic assumes, and what none of it knows.
 */
export function deterministicIndoorExplanation(plan: IndoorPlan): {
  lines: IndoorExplanatoryLine[];
  bundleIds: string[];
  capped: IndoorExplanatoryLine | null;
} {
  const bundled = indoorBundleActions(plan);
  const actionCount = planActionIds(plan).length;

  const lines: IndoorExplanatoryLine[] = [
    { key: "indoors.coach.det.sources" },
    { key: "indoors.coach.det.order" },
    { key: "indoors.coach.det.sizing", params: { ach: DEFAULT_ACH } },
    { key: "indoors.coach.det.limit" },
  ];

  return {
    lines,
    bundleIds: bundled.map(indoorActionEvidenceId),
    capped:
      actionCount > bundled.length
        ? {
            key: "indoors.coach.capped",
            params: { shown: bundled.length, total: actionCount },
          }
        : null,
  };
}

/** Server-side summary of what the bundle actually covered (never client-supplied). */
export interface IndoorPlanSummary {
  actionCount: number;
  bundleActions: number;
  actionIds: string[];
}

export function indoorPlanSummary(plan: IndoorPlan): IndoorPlanSummary {
  const bundled = indoorBundleActions(plan);
  return {
    actionCount: planActionIds(plan).length,
    bundleActions: bundled.length,
    actionIds: bundled.map(indoorActionSlug),
  };
}
