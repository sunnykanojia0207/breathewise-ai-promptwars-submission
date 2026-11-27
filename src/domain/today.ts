import type { Fixture, LimitationCode } from "@/contracts/fixture";
import { CONCENTRATION_BAND_BASIS } from "@/contracts/air-quality";
import {
  bandMeterPercent,
  classifyConcentration,
  meterIsCapped,
  type BandDefinition,
} from "@/domain/air-quality";
import {
  isCurrentFreshness,
  type FreshnessAssessment,
  type FreshnessState,
} from "@/domain/freshness";
import type { AbsenceReason, AbsentEvidence, PresentEvidence } from "@/domain/evidence";
import { describeTrend, type TrendDirection } from "@/domain/forecast";
import { derivePlan, findCleanestWindow, findPeakWindow, type PlanItem } from "@/domain/plan";

/**
 * The Today view model: one pure function from a validated fixture plus a
 * freshness assessment to everything the screen may render.
 *
 * It is a discriminated union on `currency` on purpose. An expired sample still
 * exists, but it is not "what the air is doing now", so the expired branch has no
 * band, no plan and no briefing at all — a component cannot accidentally render a
 * current-looking number from it.
 */

export interface TodayClock {
  basis: FreshnessAssessment["basis"];
  /** The moment the screen describes. Equal to the observation's scenario time. */
  effectiveAt: string;
  /** `true` when the fixture declares its own scenario clock. */
  simulated: boolean;
}

/**
 * The observation shape the view model needs. Declared in the domain, not in
 * services, so the domain stays independent of the provider layer while a
 * provider's observation is structurally assignable to it.
 */
export interface TodayObservationInput {
  fixtureId: string;
  area: Fixture["area"];
  source: Fixture["source"];
  basis: Fixture["basis"];
  kind: Fixture["kind"];
  interval: Fixture["interval"];
  confidence: Fixture["confidence"];
  pollutant: Fixture["pollutant"];
  unit: Fixture["unit"];
  value: number;
  observedAt: string;
  retrievedAt: string;
  generatedAt: string;
  forecast: readonly { at: string; value: number }[];
  limitationCodes: readonly LimitationCode[];
}

export interface TodayBriefing {
  band: BandDefinition;
  trend: TrendDirection;
  peak: { at: string; value: number };
  cleanest: { at: string; value: number };
  primaryRuleId: PlanItem["ruleId"] | null;
  limitationCodes: readonly LimitationCode[];
}

interface TodayIdentity {
  fixtureId: string;
  isDemo: true;
  demoProvenance: "synthetic" | "recorded";
  generatedAt: string;
  observedAt: string;
  area: Fixture["area"];
  source: Fixture["source"];
  /** Which pollutant these concentration categories belong to. Never "AQI". */
  pollutant: Fixture["pollutant"];
  bandBasis: typeof CONCENTRATION_BAND_BASIS;
  freshness: FreshnessAssessment;
  clock: TodayClock;
  limitationCodes: readonly LimitationCode[];
}

export interface CurrentTodayView extends TodayIdentity {
  currency: "current";
  concentration: PresentEvidence<number>;
  band: BandDefinition;
  /** 0–100 position of the concentration inside its own six-band scale. */
  ledgerPercent: number;
  /**
   * True when the marker is clipped at the display endpoint because the value is
   * above `METER_CEILING_UG_M3`. The value itself is never clipped.
   */
  meterCapped: boolean;
  /** Always indicative: CPCB 24-hour breakpoints on a three-hourly forecast. */
  bandIndicative: true;
  forecast: {
    points: { at: string; value: number }[];
    unit: string;
    interval: Fixture["interval"];
    isDemo: true;
  };
  plan: PlanItem[];
  planPeriods: ("morning" | "afternoon" | "evening")[];
  briefing: TodayBriefing;
}

export interface AbsentTodayView extends TodayIdentity {
  currency: "expired" | "unavailable";
  concentration: AbsentEvidence;
  /**
   * The fixture value, kept for the evidence panel only. The UI must label it as
   * a recorded sample and must never present it as the current hour.
   */
  recordedValue: { value: number; unit: string } | null;
  /** Why there is no current value: drives the explanation-of-absence copy. */
  absenceReason: AbsenceReason;
}

export type TodayView = CurrentTodayView | AbsentTodayView;

const ABSENCE_REASON: Record<FreshnessState, AbsenceReason> = {
  fresh: "not_provided",
  aging: "not_provided",
  stale: "not_provided",
  expired: "observation_expired",
  unavailable: "source_unavailable",
};

const UNAVAILABLE_REASON: Record<NonNullable<FreshnessAssessment["reason"]>, AbsenceReason> = {
  no_observation: "no_observation",
  provider_unavailable: "source_unavailable",
  invalid_timestamp: "observation_invalid",
  future_timestamp: "observation_in_future",
};

function absenceReasonFor(freshness: FreshnessAssessment): AbsenceReason {
  if (freshness.state !== "unavailable") return ABSENCE_REASON[freshness.state];
  return freshness.reason ? UNAVAILABLE_REASON[freshness.reason] : "source_unavailable";
}

export function buildTodayView(input: {
  observation: TodayObservationInput;
  freshness: FreshnessAssessment;
  clock: TodayClock;
}): TodayView {
  const { observation: fixture, freshness, clock } = input;

  const presentMeta = {
    sourceId: fixture.source.id,
    sourceLabel: fixture.source.label,
    observedAt: fixture.observedAt,
    retrievedAt: fixture.retrievedAt,
    resolution: fixture.area.resolution,
    interval: fixture.interval,
    confidence: fixture.confidence,
    isDemo: true as const,
    demoProvenance: fixture.basis,
    limitations: [],
    limitationCodes: fixture.limitationCodes,
  };

  const identity: TodayIdentity = {
    fixtureId: fixture.fixtureId,
    isDemo: true,
    demoProvenance: fixture.basis,
    generatedAt: fixture.generatedAt,
    observedAt: fixture.observedAt,
    area: fixture.area,
    source: fixture.source,
    pollutant: fixture.pollutant,
    bandBasis: CONCENTRATION_BAND_BASIS,
    freshness,
    clock,
    limitationCodes: fixture.limitationCodes,
  };

  if (!isCurrentFreshness(freshness.state)) {
    return {
      ...identity,
      currency: freshness.state === "expired" ? "expired" : "unavailable",
      concentration: {
        ...presentMeta,
        state: "absent",
        reason: absenceReasonFor(freshness),
      },
      recordedValue: { value: fixture.value, unit: fixture.unit },
      absenceReason: absenceReasonFor(freshness),
    };
  }

  const band = classifyConcentration(fixture.pollutant, fixture.value);
  const cleanest = findCleanestWindow(fixture.forecast);
  const peak = findPeakWindow(fixture.forecast);

  const concentration: PresentEvidence<number> = {
    ...presentMeta,
    state: "present",
    kind: fixture.kind,
    value: fixture.value,
    unit: fixture.unit,
  };

  const plan = derivePlan({
    forecast: fixture.forecast,
    unit: fixture.unit,
    isSynthetic: fixture.basis === "synthetic",
  });

  return {
    ...identity,
    currency: "current",
    concentration,
    band,
    ledgerPercent: bandMeterPercent(fixture.pollutant, fixture.value),
    meterCapped: meterIsCapped(fixture.value),
    bandIndicative: true,
    forecast: {
      points: fixture.forecast.map((point) => ({ at: point.at, value: point.value })),
      unit: fixture.unit,
      interval: fixture.interval,
      isDemo: true,
    },
    plan,
    planPeriods: plan.map((item) => item.period),
    briefing: {
      band,
      trend: describeTrend(fixture.forecast),
      peak: peak
        ? { at: peak.at, value: peak.value }
        : { at: fixture.observedAt, value: fixture.value },
      cleanest: cleanest
        ? { at: cleanest.at, value: cleanest.value }
        : { at: fixture.observedAt, value: fixture.value },
      primaryRuleId: plan[0]?.ruleId ?? null,
      limitationCodes: fixture.limitationCodes,
    },
  };
}
