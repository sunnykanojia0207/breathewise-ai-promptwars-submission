import type { MessageKey } from "@/lib/i18n";
import type { LimitationCode } from "@/contracts/fixture";
import type { CurrentTodayView } from "@/domain/today";
import type { HouseholdReason, PlanItem, PlanRuleId } from "@/domain/plan";

/**
 * The deterministic Daily Briefing (Phase 3.6).
 *
 * Four parts, every one of them derived from the same `CurrentTodayView` the screen
 * renders: what today looks like, what it means, exactly one next action, and the
 * limitation. Nothing here is written by a model, and nothing here can invent a
 * value — the numbers are the view's own numbers, and the action is a rule the
 * plan engine already selected.
 *
 * It lives in `domain/` for the same reason the fallback does (ADR-032): the card
 * that renders it is UI code, and a UI component may not import a service. It is
 * also the *equality* guarantee behind the UI tests — the initial render, the
 * post-failure render and the server-side fallback all come from this one function,
 * so "the fallback is the fallback" is not a coincidence anyone has to maintain.
 */

const ACTION_KEY: Record<PlanRuleId, MessageKey> = {
  shift_outdoor_to_cleanest_window: "today.plan.rule.shift_outdoor_to_cleanest_window.action",
  protect_sensitive_member_window: "today.plan.rule.protect_sensitive_member_window.action",
  ventilate_before_peak: "today.plan.rule.ventilate_before_peak.action",
  close_windows_during_peak: "today.plan.rule.close_windows_during_peak.action",
  hold_outdoor_time_during_peak: "today.plan.rule.hold_outdoor_time_during_peak.action",
};

const WHY_KEY: Record<PlanRuleId, MessageKey> = {
  shift_outdoor_to_cleanest_window: "today.plan.rule.shift_outdoor_to_cleanest_window.reason",
  protect_sensitive_member_window: "today.plan.rule.protect_sensitive_member_window.reason",
  ventilate_before_peak: "today.plan.rule.ventilate_before_peak.reason",
  close_windows_during_peak: "today.plan.rule.close_windows_during_peak.reason",
  hold_outdoor_time_during_peak: "today.plan.rule.hold_outdoor_time_during_peak.reason",
};

const HOUSEHOLD_KEY: Record<Exclude<HouseholdReason, null>, MessageKey> = {
  sensitive_member: "household.because.sensitive_member",
  indoor_combustion: "household.because.indoor_combustion",
  kitchen_exhaust: "household.because.kitchen_exhaust",
  purifier: "household.because.purifier",
};

/**
 * Which limitation the briefing states, when several apply. The averaging one is
 * the fact a reader is most likely to get wrong (a three-hourly value read as an
 * official 24-hour AQI), so it wins; the regional-grid fact is next because it is
 * the one that blocks a street-level reading.
 */
const LIMITATION_PRIORITY: readonly LimitationCode[] = [
  "cpcb_24h_reference_3h_forecast",
  "regional_grid_not_station",
  "sample_not_current",
  "forecast_uncertainty",
  "hourly_mean_hides_peaks",
];

/** The plan's own copy for a rule — the only titles a briefing may show. */
export function planActionKey(ruleId: PlanRuleId): MessageKey {
  return ACTION_KEY[ruleId];
}

export function planWhyKey(ruleId: PlanRuleId): MessageKey {
  return WHY_KEY[ruleId];
}

export interface BriefingAction {
  ruleId: PlanRuleId;
  titleKey: MessageKey;
  whyKey: MessageKey;
  householdReason: HouseholdReason;
  householdKey: MessageKey | null;
  period: PlanItem["period"];
  /** The evidence id the answer may cite for this action. */
  evidenceId: string;
}

export interface DeterministicBriefing {
  /** Part 1 — what today looks like. Rendered with `today.briefing.summary`. */
  summary: {
    bandKey: MessageKey;
    value: number;
    unit: string;
    peak: { at: string; value: number };
    cleanest: { at: string; value: number };
  };
  /** Part 2 — what it means. One fixed sentence, no numbers. */
  meaningKey: MessageKey;
  /** Part 3 — exactly one next action, or null when the plan is empty. */
  action: BriefingAction | null;
  /** Part 4 — the limitation, as a code plus the key that names it. */
  limitation: { code: LimitationCode; key: MessageKey };
  /** Ids of the facts this briefing actually rests on. A subset of the bundle. */
  evidenceIds: readonly string[];
  /**
   * Everything the server put in the request bundle: the four air-quality facts
   * plus every plan rule. A generated answer may cite any of these, so the client
   * checks citations against this set rather than against `evidenceIds`.
   */
  bundleIds: readonly string[];
}

const BAND_KEY = {
  good: "band.good",
  satisfactory: "band.satisfactory",
  moderate: "band.moderate",
  poor: "band.poor",
  veryPoor: "band.veryPoor",
  severe: "band.severe",
} as const satisfies Record<CurrentTodayView["band"]["nameKey"], MessageKey>;

/**
 * @param primaryRuleId Overrides which plan rule leads. The card passes the
 *   household-personalised primary; the default is the plan engine's own order.
 */
export function deterministicBriefing(
  view: CurrentTodayView,
  primaryRuleId?: PlanRuleId,
): DeterministicBriefing {
  const primary =
    (primaryRuleId === undefined
      ? undefined
      : view.plan.find((item) => item.ruleId === primaryRuleId)) ??
    view.plan[0] ??
    null;

  const action: BriefingAction | null = primary
    ? {
        ruleId: primary.ruleId,
        titleKey: ACTION_KEY[primary.ruleId],
        whyKey: WHY_KEY[primary.ruleId],
        householdReason: primary.householdReason,
        householdKey: primary.householdReason ? HOUSEHOLD_KEY[primary.householdReason] : null,
        period: primary.period,
        evidenceId: `rule.${primary.ruleId}`,
      }
    : null;

  const code =
    LIMITATION_PRIORITY.find((candidate) => view.limitationCodes.includes(candidate)) ??
    ("regional_grid_not_station" as LimitationCode);

  const evidenceIds = [
    "aq.current",
    "band.current",
    "aq.peak",
    "aq.cleanest",
    ...(action ? [action.evidenceId] : []),
  ];

  const bundleIds = [
    "aq.current",
    "band.current",
    "aq.peak",
    "aq.cleanest",
    ...view.plan.map((item) => `rule.${item.ruleId}`),
  ];

  return {
    summary: {
      bandKey: BAND_KEY[view.band.nameKey],
      value: view.concentration.value,
      unit: view.concentration.unit,
      peak: view.briefing.peak,
      cleanest: view.briefing.cleanest,
    },
    meaningKey: "today.briefing.meaning",
    action,
    limitation: { code, key: `limitation.${code}` as MessageKey },
    evidenceIds,
    bundleIds,
  };
}
