import type { LimitationCode } from "@/contracts/fixture";

/**
 * Deterministic family plan (docs/UX_FLOWS.md §4: Situation → Meaning → Choice →
 * Consequence).
 *
 * Every item is derived from the fixture's forecast — no copy lives here, and no
 * activity is ever called "safe". The rule returns *which* window changes and
 * *why*, plus the evidence point that justifies it; the dictionary supplies the
 * words.
 */

export const PLAN_PERIODS = ["morning", "afternoon", "evening"] as const;
export type PlanPeriod = (typeof PLAN_PERIODS)[number];

export const PLAN_RULES = [
  "shift_outdoor_to_cleanest_window",
  "protect_sensitive_member_window",
  "ventilate_before_peak",
  "close_windows_during_peak",
  "hold_outdoor_time_during_peak",
] as const;
export type PlanRuleId = (typeof PLAN_RULES)[number];

/**
 * Why this item, for this household. The reason is a code, not a sentence, so the
 * dictionary owns the wording and the rule stays testable.
 */
export type HouseholdReason =
  "sensitive_member" | "indoor_combustion" | "kitchen_exhaust" | "purifier" | null;

export interface ForecastPoint {
  at: string;
  value: number;
}

export interface PlanEvidence {
  at: string;
  value: number;
  unit: string;
}

export interface PlanItem {
  ruleId: PlanRuleId;
  period: PlanPeriod;
  /** The forecast point the recommendation is derived from. */
  evidence: PlanEvidence;
  /** Lower when the forecast barely moves — a flat curve supports a weaker claim. */
  confidence: "medium" | "low";
  limitationCodes: readonly LimitationCode[];
  /** `null` when the item does not depend on a household answer. */
  householdReason: HouseholdReason;
}

/**
 * The ledger's identity space (ADR-027): the concrete (period, rule) pairs this
 * rule engine can actually produce. Identity is derived from domain properties —
 * never from a display string, a translated label or an array index — so renaming
 * copy or reordering the plan cannot move a check-in onto another action.
 *
 * A change to what an action *means*, or to when it is eligible, is a new action
 * and must take a new `ruleId`. That is the only change allowed to reset a
 * reader's check-in; a copy or translation edit must not.
 */
const PERIOD_RULES: Record<PlanPeriod, readonly PlanRuleId[]> = {
  morning: ["shift_outdoor_to_cleanest_window", "protect_sensitive_member_window"],
  afternoon: ["ventilate_before_peak"],
  evening: ["hold_outdoor_time_during_peak", "close_windows_during_peak"],
};

export type PlanItemId = `${PlanPeriod}:${PlanRuleId}`;

export const PLAN_ITEM_IDS: readonly PlanItemId[] = PLAN_PERIODS.flatMap((period) =>
  PERIOD_RULES[period].map((ruleId) => `${period}:${ruleId}` as PlanItemId),
);

const PLAN_ITEM_ID_SET: ReadonlySet<string> = new Set(PLAN_ITEM_IDS);

export function planItemId(item: Pick<PlanItem, "period" | "ruleId">): PlanItemId {
  return `${item.period}:${item.ruleId}`;
}

export function isPlanItemId(value: string): value is PlanItemId {
  return PLAN_ITEM_ID_SET.has(value);
}

/** The only household facts the rules may use (ADR-026). */
export interface PlanHouseholdContext {
  sensitiveMember: boolean;
  indoorCombustion: boolean;
  hasPurifier: boolean;
  kitchenExhaust: "yes" | "sometimes" | "no";
  focus: "outdoor" | "indoor" | "cost";
}

export interface PlanInput {
  forecast: readonly ForecastPoint[];
  unit: string;
  /** `true` when every point came from a synthetic fixture. */
  isSynthetic: boolean;
  /** `null`/absent = no answers yet; the plan must be identical to Phase 2.1. */
  household?: PlanHouseholdContext | null;
}

/** Spread below this fraction of the peak means the forecast is effectively flat. */
const FLAT_CURVE_THRESHOLD = 0.1;

export function isFlatCurve(forecast: readonly ForecastPoint[]): boolean {
  if (forecast.length < 2) return true;
  const values = forecast.map((point) => point.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (max === 0) return true;
  return (max - min) / max < FLAT_CURVE_THRESHOLD;
}

export function findCleanestWindow(forecast: readonly ForecastPoint[]): ForecastPoint | undefined {
  return forecast.reduce<ForecastPoint | undefined>(
    (best, point) => (best === undefined || point.value < best.value ? point : best),
    undefined,
  );
}

export function findPeakWindow(forecast: readonly ForecastPoint[]): ForecastPoint | undefined {
  return forecast.reduce<ForecastPoint | undefined>(
    (best, point) => (best === undefined || point.value > best.value ? point : best),
    undefined,
  );
}

/**
 * Returns at most three items, one per period, and only when the fixture has
 * enough forecast points to support them. An empty array is a legitimate result:
 * the UI then explains that there is not enough input, rather than inventing a plan.
 */
export function derivePlan(input: PlanInput): PlanItem[] {
  const { forecast, unit, isSynthetic, household } = input;
  if (forecast.length < 3) return [];

  const cleanest = findCleanestWindow(forecast);
  const peak = findPeakWindow(forecast);
  if (!cleanest || !peak) return [];

  const confidence: PlanItem["confidence"] = isFlatCurve(forecast) ? "low" : "medium";
  const baseLimitations: LimitationCode[] = isSynthetic
    ? ["sample_not_current", "forecast_uncertainty"]
    : ["forecast_uncertainty"];

  // Household answers change *which* action is chosen and *why*, never a number.
  const sensitive = household?.sensitiveMember ?? false;
  const combustion = household?.indoorCombustion ?? false;
  const indoorFirst = (household?.focus ?? "outdoor") === "indoor" || combustion;

  const items: PlanItem[] = [
    {
      ruleId: sensitive ? "protect_sensitive_member_window" : "shift_outdoor_to_cleanest_window",
      period: "morning",
      evidence: { at: cleanest.at, value: cleanest.value, unit },
      confidence,
      limitationCodes: baseLimitations,
      householdReason: sensitive ? "sensitive_member" : null,
    },
    {
      ruleId: "ventilate_before_peak",
      period: "afternoon",
      evidence: { at: peak.at, value: peak.value, unit },
      confidence,
      limitationCodes: baseLimitations,
      householdReason: combustion
        ? "indoor_combustion"
        : household && household.kitchenExhaust !== "yes"
          ? "kitchen_exhaust"
          : null,
    },
    {
      ruleId: indoorFirst ? "close_windows_during_peak" : "hold_outdoor_time_during_peak",
      period: "evening",
      evidence: { at: peak.at, value: peak.value, unit },
      confidence,
      limitationCodes:
        indoorFirst || !household
          ? [...baseLimitations, "hourly_mean_hides_peaks"]
          : baseLimitations,
      householdReason: combustion
        ? "indoor_combustion"
        : household?.hasPurifier
          ? "purifier"
          : null,
    },
  ];

  return items;
}
