import "server-only";
import { getEnv } from "@/lib/env";
import { buildTodayView, type TodayView } from "@/domain/today";
import { isCurrentFreshness } from "@/domain/freshness";
import { buildCommunityBrief, type CommunitySourceInput } from "@/domain/community";
import type { CommunityBrief } from "@/contracts/community";
import type { CommunityMeta } from "@/contracts/community-view";
import type { AirQualitySnapshot } from "@/services/air-quality/snapshot";
import { getAirQualitySnapshot } from "@/services/air-quality/snapshot";
import type { AirQualityProvider } from "@/services/air-quality/provider";
import { resolveAirQualityProvider } from "@/services/air-quality/provider-registry";
import type { DataScenario } from "@/services/air-quality/scenarios";

/**
 * The community brief, one hop from the same source Today uses:
 *
 *   provider (fixture) → validated observation → snapshot (freshness vs a clock)
 *   → Today view → pure community brief → screen or API projection
 *
 * There is no second forecast pipeline. The chart on `/community` is the same
 * `ForecastChart` component reading the same `TodayView`; the brief carries the
 * 12-hour window of the same published points so the API and the screen cannot
 * describe different air.
 *
 * `now` is injectable for tests; production passes the request time.
 */

export type CommunityResult =
  | {
      ok: true;
      brief: CommunityBrief;
      meta: CommunityMeta;
      /** The view the shared chart renders. Absent when the sample is not current. */
      view: TodayView;
    }
  | {
      ok: false;
      reason: "source_unavailable";
      detail: string;
      brief: CommunityBrief;
      meta: CommunityMeta;
      view: TodayView | null;
    };

export interface CommunityServiceOptions {
  now?: Date;
  scenario?: DataScenario | undefined;
  /** Test seam for a provider's clock; production always uses the request time. */
  provider?: AirQualityProvider;
}

function metaFor(snapshot: AirQualitySnapshot, brief: CommunityBrief): CommunityMeta {
  const observation = snapshot.observation;
  return {
    generatedAt: observation?.generatedAt ?? snapshot.clock.effectiveAt,
    dataKind: "modelled",
    isDemo: true,
    demoProvenance: snapshot.demoProvenance ?? "synthetic",
    fixtureId: observation?.fixtureId ?? "unknown",
    area: observation
      ? {
          id: observation.area.id,
          label: observation.area.label,
          resolution: observation.area.resolution,
        }
      : { id: "mumbai", label: "Mumbai", resolution: "regional model grid" },
    sources: observation ? [observation.source.id, "cpcb-pm25-concentration"] : [],
    confidence: observation?.confidence ?? "low",
    provider: {
      id: snapshot.provider.id,
      label: snapshot.provider.label,
      clockMode: snapshot.provider.clockMode,
      isLive: false,
    },
    freshness: snapshot.freshness,
    clock: snapshot.clock,
    coverage: {
      horizonHours: brief.coverage.horizonHours,
      periods: brief.coverage.periods,
      modelRun: brief.coverage.modelRun,
      hasStations: false,
    },
    trendUsable: brief.trend.state === "present",
  };
}

export async function getCommunityBrief(
  options: CommunityServiceOptions = {},
): Promise<CommunityResult> {
  const env = getEnv();
  const provider =
    options.provider ?? resolveAirQualityProvider({ env, scenario: options.scenario });

  const snapshot = await getAirQualitySnapshot({
    area: env.DEMO_AREA,
    provider,
    requestedNow: options.now ?? new Date(),
    scenario: options.scenario,
  });

  const observation = snapshot.observation;
  const view: TodayView | null = observation
    ? buildTodayView({
        observation,
        freshness: snapshot.freshness,
        clock: {
          basis: snapshot.clock.basis,
          effectiveAt: snapshot.clock.effectiveAt,
          simulated: snapshot.clock.simulated,
        },
      })
    : null;

  const currency = view?.currency ?? "unavailable";
  const source: CommunitySourceInput = {
    area: {
      id: "mumbai",
      label: observation?.area.label ?? "Mumbai",
      resolution: observation?.area.resolution ?? "regional model grid",
    },
    unit: "µg/m³",
    interval: observation?.interval ?? "not available",
    generatedAt: observation?.generatedAt ?? null,
    observedAt: observation?.observedAt ?? snapshot.clock.effectiveAt,
    retrievedAt: observation?.retrievedAt ?? snapshot.clock.effectiveAt,
    sourceId: observation?.source.id ?? "unavailable",
    sourceLabel: observation?.source.label ?? "No source configured",
    licence: observation?.source.licence ?? "",
    confidence: observation?.confidence ?? "low",
    demoProvenance: snapshot.demoProvenance ?? "synthetic",
    freshness: snapshot.freshness.state,
    limitationCodes: observation?.limitationCodes ?? [],
    forecast: observation?.forecast ?? [],
    currency,
    absenceReason: observation
      ? isCurrentFreshness(snapshot.freshness.state)
        ? null
        : "observation_expired"
      : snapshot.failure?.reason === "provider_unavailable"
        ? "source_unavailable"
        : "no_observation",
  };

  const brief = buildCommunityBrief(source);
  const meta = metaFor(snapshot, brief);

  if (!observation || !view) {
    return {
      ok: false,
      reason: "source_unavailable",
      detail: snapshot.failure?.detail ?? "The air-quality provider returned no observation.",
      brief,
      meta,
      view,
    };
  }

  return { ok: true, brief, meta, view };
}
