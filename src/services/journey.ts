import "server-only";
import type { FreshnessAssessment } from "@/domain/freshness";
import type {
  JourneyCompareInput,
  JourneyCompareOutput,
  JourneyForecast,
} from "@/contracts/journey";
import type {
  JourneyContext,
  JourneyFailureReason,
  JourneyForecastMeta,
  JourneyMeta,
} from "@/contracts/journey-view";
import { ANCHOR_SELECTION_RULE, MAX_ANCHOR_DISTANCE_MINUTES } from "@/contracts/journey";
import { FORECAST_AVERAGING, PM25_REFERENCE_AVERAGING } from "@/contracts/air-quality";
import { compareJourneys, indiaDateTime } from "@/domain/journey";
import { getEnv } from "@/lib/env";
import { resolveAirQualityProvider } from "@/services/air-quality/provider-registry";
import { getAirQualitySnapshot, type AirQualitySnapshot } from "@/services/air-quality/snapshot";
import type { AirQualityProvider, ProviderObservation } from "@/services/air-quality/provider";
import type { DataScenario } from "@/services/air-quality/scenarios";

/**
 * Journey comparison service (Phase 3.2-b, ADR-029).
 *
 *   provider (fixture) → validated observation → snapshot (freshness vs a clock)
 *   → the pure journey engine → screen or API projection
 *
 * The client never supplies a forecast point, an anchor, a category, a threshold,
 * a source or a freshness label: `JourneyCompareInput` has no field for any of
 * them, and this module is the only place a forecast becomes an argument to
 * `compareJourneys`. The anchor is chosen by the domain from the departure
 * instant, so the same request always selects the same published point.
 */

export type { JourneyContext, JourneyFailureReason, JourneyForecastMeta, JourneyMeta };

/** A successful comparison, or a typed failure that carries the same meta. */
export interface JourneyResult {
  ok: true;
  output: JourneyCompareOutput;
  meta: JourneyMeta;
}

export interface JourneyFailure {
  ok: false;
  reason: JourneyFailureReason;
  /** Developer-facing detail; the API never sends it raw to a browser. */
  detail: string;
  meta: JourneyMeta;
}

export type JourneyComparison = JourneyResult | JourneyFailure;

/**
 * The measurement period is not optional: the band is a 24-hour CPCB reference
 * applied to a three-hourly value, and neither statement can be made if the
 * source does not tell us what period a point covers. A missing period is a typed
 * failure, not a silent "fresh".
 */
export class ForecastMetadataError extends Error {
  override readonly name = "ForecastMetadataError";
}

export function toJourneyForecast(
  observation: ProviderObservation,
  freshness: FreshnessAssessment["state"],
): JourneyForecast {
  const interval = observation.interval?.trim() ?? "";
  if (interval.length < 2) {
    throw new ForecastMetadataError(
      "The forecast does not state the measurement period of its points. The CPCB PM2.5 reference is a 24-hour average, so a category cannot be presented without it.",
    );
  }

  return {
    points: observation.forecast.map((point) => ({ at: point.at, value: point.value })),
    pollutant: observation.pollutant,
    unit: observation.unit,
    source: {
      sourceId: observation.source.id,
      sourceLabel: observation.source.label,
      resolution: observation.area.resolution,
      observedAt: observation.observedAt,
      isDemo: observation.basis === "synthetic" || observation.basis === "recorded",
    },
    freshness,
  };
}

function forecastMeta(observation: ProviderObservation): JourneyForecastMeta {
  const points = observation.forecast;
  if (points.length === 0) {
    return {
      interval: observation.interval,
      referencePeriod: PM25_REFERENCE_AVERAGING,
      forecastPeriod: FORECAST_AVERAGING,
      coverage: null,
      anchorRule: ANCHOR_SELECTION_RULE,
      maxAnchorDistanceMinutes: MAX_ANCHOR_DISTANCE_MINUTES,
    };
  }

  const from = points[0]!;
  const to = points[points.length - 1]!;
  const fromLocal = indiaDateTime(from.at);
  const toLocal = indiaDateTime(to.at);

  return {
    interval: observation.interval,
    referencePeriod: PM25_REFERENCE_AVERAGING,
    forecastPeriod: FORECAST_AVERAGING,
    coverage: {
      from: from.at,
      to: to.at,
      fromLocalDate: fromLocal.date,
      fromLocalTime: fromLocal.time,
      toLocalDate: toLocal.date,
      toLocalTime: toLocal.time,
    },
    anchorRule: ANCHOR_SELECTION_RULE,
    maxAnchorDistanceMinutes: MAX_ANCHOR_DISTANCE_MINUTES,
  };
}

export function buildJourneyMeta(snapshot: AirQualitySnapshot): JourneyMeta {
  const observation = snapshot.observation;
  const effectiveAt = snapshot.clock.effectiveAt;

  const base = {
    generatedAt: observation?.generatedAt ?? effectiveAt,
    dataKind: "modelled" as const,
    isDemo: true as const,
    demoProvenance: snapshot.demoProvenance ?? "synthetic",
    fixtureId: observation?.fixtureId ?? "unknown",
    area: observation
      ? {
          id: observation.area.id,
          label: observation.area.label,
          resolution: observation.area.resolution,
        }
      : { id: "unknown", label: "Unknown", resolution: "regional model grid" },
    sources: observation ? [observation.source.id, "cpcb-naqi"] : [],
    confidence: observation?.confidence ?? "low",
    provider: {
      id: snapshot.provider.id,
      label: snapshot.provider.label,
      clockMode: snapshot.provider.clockMode,
      isLive: false as const,
    },
    freshness: snapshot.freshness,
    clock: snapshot.clock,
  };

  if (!observation) {
    return {
      ...base,
      forecast: {
        interval: "unknown",
        referencePeriod: PM25_REFERENCE_AVERAGING,
        forecastPeriod: FORECAST_AVERAGING,
        coverage: null,
        anchorRule: ANCHOR_SELECTION_RULE,
        maxAnchorDistanceMinutes: MAX_ANCHOR_DISTANCE_MINUTES,
      },
      exposureUsable: false,
    };
  }

  return { ...base, forecast: forecastMeta(observation), exposureUsable: false };
}

export interface JourneyServiceOptions {
  now?: Date;
  scenario?: DataScenario | undefined;
  /** Test seam for a provider's clock; production always uses the request time. */
  provider?: AirQualityProvider;
}

/**
 * Load the snapshot once, then compare. Nothing here reads the wall clock except
 * the snapshot's freshness assessment, which is exactly where it belongs.
 */
export async function getJourneyComparison(
  input: JourneyCompareInput,
  options: JourneyServiceOptions = {},
): Promise<JourneyComparison> {
  const env = getEnv();
  const provider =
    options.provider ?? resolveAirQualityProvider({ env, scenario: options.scenario });

  const snapshot = await getAirQualitySnapshot({
    area: env.DEMO_AREA,
    provider,
    requestedNow: options.now ?? new Date(),
    scenario: options.scenario,
  });

  const meta = buildJourneyMeta(snapshot);

  if (!snapshot.observation) {
    return {
      ok: false,
      reason:
        snapshot.failure?.reason === "provider_unavailable"
          ? "provider_unavailable"
          : "no_observation",
      detail: snapshot.failure?.detail ?? "The provider returned no observation.",
      meta,
    };
  }

  let forecast: JourneyForecast;
  try {
    forecast = toJourneyForecast(snapshot.observation, snapshot.freshness.state);
  } catch (error) {
    return {
      ok: false,
      reason: "forecast_metadata_unavailable",
      detail:
        error instanceof ForecastMetadataError
          ? error.message
          : "The forecast could not be described, so no category is presented.",
      meta,
    };
  }

  const output = compareJourneys({ input, forecast });

  return {
    ok: true,
    output,
    meta: { ...meta, exposureUsable: output.exposure.state === "present" },
  };
}

export async function getJourneyContext(
  options: JourneyServiceOptions = {},
): Promise<JourneyContext> {
  const env = getEnv();
  const provider =
    options.provider ?? resolveAirQualityProvider({ env, scenario: options.scenario });
  const snapshot = await getAirQualitySnapshot({
    area: env.DEMO_AREA,
    provider,
    requestedNow: options.now ?? new Date(),
    scenario: options.scenario,
  });
  const meta = buildJourneyMeta(snapshot);

  return {
    available: snapshot.observation !== null && snapshot.observation.interval.trim().length >= 2,
    forecast: meta.forecast,
    freshness: meta.freshness,
    demoProvenance: meta.demoProvenance,
    provider: meta.provider,
    clock: meta.clock,
    reason: snapshot.observation
      ? snapshot.observation.interval.trim().length >= 2
        ? null
        : "forecast_metadata_unavailable"
      : snapshot.failure?.reason === "provider_unavailable"
        ? "provider_unavailable"
        : "no_observation",
  };
}
