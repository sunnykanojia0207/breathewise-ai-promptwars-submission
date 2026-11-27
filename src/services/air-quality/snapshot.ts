import "server-only";
import { assessFreshness, type ClockInfo, type FreshnessAssessment } from "@/domain/freshness";
import type { ProviderObservation } from "@/services/air-quality/provider";
import { isProviderFailure, type AirQualityProvider } from "@/services/air-quality/provider";
import type { ProviderFailure } from "@/services/air-quality/provider";
import { scenarioOffsetMs, type DataScenario } from "@/services/air-quality/scenarios";

/**
 * The application service: the one place where an observation meets a clock.
 *
 * Provider → observation → freshness, on every call. Nothing in this file caches
 * a freshness label: `freshness` is recomputed from `observedAt` and the injected
 * effective time, which is what makes the "same observation, later" test in
 * `tests/unit/snapshot-service.test.ts` meaningful.
 */

export type { ClockInfo };

export interface AirQualitySnapshot {
  provider: { id: string; label: string; clockMode: "scenario" | "real"; live: false };
  area: ProviderObservation["area"] | null;
  observation: ProviderObservation | null;
  failure: ProviderFailure | null;
  freshness: FreshnessAssessment;
  clock: ClockInfo;
  /** `synthetic`/`recorded` even when the provider failed; `null` for a live source. */
  demoProvenance: "synthetic" | "recorded" | null;
}

function realClock(now: Date): ClockInfo {
  return {
    basis: "real",
    effectiveAt: now.toISOString(),
    anchorAt: null,
    offsetMs: 0,
    simulated: false,
  };
}

/**
 * Where "now" comes from.
 *
 * - `real` providers are evaluated against the request time.
 * - `scenario` providers (the fixture) declare the moment they depict. Their
 *   timestamps are never rewritten; the scenario time is surfaced to the UI and
 *   API as `basis: "scenario"` so nothing claims it is today.
 */
export function resolveClock({
  provider,
  observation,
  requestedNow,
  scenario,
}: {
  provider: AirQualityProvider;
  observation: ProviderObservation | null;
  requestedNow: Date;
  scenario?: DataScenario | undefined;
}): ClockInfo {
  if (provider.clockMode !== "scenario" || !observation) return realClock(requestedNow);

  const anchor = Date.parse(observation.generatedAt);
  if (Number.isNaN(anchor)) return realClock(requestedNow);

  const offsetMs = scenarioOffsetMs(scenario);
  return {
    basis: "scenario",
    effectiveAt: new Date(anchor + offsetMs).toISOString(),
    anchorAt: observation.generatedAt,
    offsetMs,
    simulated: true,
  };
}

export async function getAirQualitySnapshot({
  area,
  provider,
  requestedNow,
  scenario,
}: {
  area: string;
  provider: AirQualityProvider;
  requestedNow: Date;
  scenario?: DataScenario | undefined;
}): Promise<AirQualitySnapshot> {
  const result = await provider.fetchObservation({ area, now: requestedNow });

  const providerInfo = {
    id: provider.id,
    label: provider.label,
    clockMode: provider.clockMode,
    live: false as const,
  };

  if (isProviderFailure(result)) {
    const clock = realClock(requestedNow);
    return {
      provider: providerInfo,
      area: null,
      observation: null,
      failure: result,
      demoProvenance: provider.dataBasis,
      freshness: assessFreshness({
        observedAt: null,
        effectiveAt: new Date(clock.effectiveAt),
        basis: clock.basis,
        providerUnavailable: { reason: result.reason },
      }),
      clock,
    };
  }

  const clock = resolveClock({ provider, observation: result.observation, requestedNow, scenario });
  const freshness = assessFreshness({
    observedAt: result.observation.observedAt,
    effectiveAt: new Date(clock.effectiveAt),
    basis: clock.basis,
  });

  return {
    provider: providerInfo,
    area: result.observation.area,
    observation: result.observation,
    failure: null,
    demoProvenance: result.observation.basis,
    freshness,
    clock,
  };
}
