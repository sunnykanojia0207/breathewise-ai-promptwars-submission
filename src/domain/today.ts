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
import {
  isDemoMode,
  type AbsenceReason,
  type AbsentEvidence,
  type DataMode,
  type DemoProvenance,
  type PresentEvidence,
} from "@/domain/evidence";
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
  /** `live` = a provider response, never a fixture. */
  basis: Fixture["basis"] | "live";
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
  /** Live-only additions; absent for the fixture path. */
  location?: {
    areaId: string;
    latitude: number;
    longitude: number;
    timezone: string;
    resolution: string;
  };
  pollutants?: readonly { code: string; value: number | null; unit: string; interval: string }[];
  indices?: readonly {
    code: string;
    value: number | null;
    unit: string;
    standard: string;
    authority: string;
  }[];
  forecastByPollutant?: Partial<Record<string, readonly { at: string; value: number }[]>>;
  origin?: "live" | "cached";
  cacheAgeMs?: number;
}

/**
 * The live block the Today screen renders beside the PM2.5 hero.
 *
 * Every field here is provider-supplied and stays labelled as such: concentrations
 * with their own units, the provider's two indices with their own standards, the
 * coordinates the model answered for, and the attribution the licence requires.
 */
export interface TodayLiveExtras {
  location: {
    areaId: string;
    latitude: number;
    longitude: number;
    timezone: string;
    resolution: string;
  };
  pollutants: readonly { code: string; value: number | null; unit: string; interval: string }[];
  indices: readonly {
    code: string;
    value: number | null;
    unit: string;
    standard: string;
    authority: string;
  }[];
  pm10Forecast: readonly { at: string; value: number }[];
  attribution: { label: string; url: string; termsUrl: string };
  origin: "live" | "cached";
  cacheAgeMs: number | null;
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
  /** True only for the two demo modes; drives the sample-data badge everywhere. */
  isDemo: boolean;
  demoProvenance: DemoProvenance | null;
  /** `live` | `cached` | `demo` | `demo_fallback` — never inferred by a component. */
  dataMode: DataMode;
  /** Provider block for live/cached data; `null` for demo data. */
  live: TodayLiveExtras | null;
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
    isDemo: boolean;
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
  /** Defaults to `demo` so every existing fixture caller keeps its meaning. */
  dataMode?: DataMode;
}): TodayView {
  const { observation: fixture, freshness, clock } = input;
  const dataMode: DataMode = input.dataMode ?? (fixture.basis === "live" ? "live" : "demo");
  const isDemo = isDemoMode(dataMode);

  // Provider block, built once from the observation and never from the view.
  const live: TodayLiveExtras | null =
    fixture.basis === "live" && fixture.location && fixture.pollutants && fixture.indices
      ? {
          location: fixture.location,
          pollutants: fixture.pollutants,
          indices: fixture.indices,
          pm10Forecast: fixture.forecastByPollutant?.pm10 ?? [],
          attribution: {
            label: fixture.source.label,
            url: fixture.source.attributionUrl,
            termsUrl: "https://open-meteo.com/en/terms",
          },
          origin: fixture.origin ?? "live",
          cacheAgeMs: fixture.cacheAgeMs ?? null,
        }
      : null;

  const presentMeta = {
    sourceId: fixture.source.id,
    sourceLabel: fixture.source.label,
    observedAt: fixture.observedAt,
    retrievedAt: fixture.retrievedAt,
    resolution: fixture.area.resolution,
    interval: fixture.interval,
    confidence: fixture.confidence,
    isDemo,
    demoProvenance: fixture.basis === "live" ? null : fixture.basis,
    limitations: [],
    limitationCodes: fixture.limitationCodes,
  };

  const identity: TodayIdentity = {
    fixtureId: fixture.fixtureId,
    isDemo,
    demoProvenance: fixture.basis === "live" ? null : fixture.basis,
    dataMode,
    live,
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
      isDemo,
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
