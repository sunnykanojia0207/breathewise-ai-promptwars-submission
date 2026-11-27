import "server-only";
import { getEnv } from "@/lib/env";
import { buildTodayView, type TodayView } from "@/domain/today";
import {
  resolveAirQualityProvider,
  resolveFallbackProvider,
} from "@/services/air-quality/provider-registry";
import { getAirQualitySnapshot, type AirQualitySnapshot } from "@/services/air-quality/snapshot";
import type { DataScenario } from "@/services/air-quality/scenarios";

/**
 * Today's data path, one hop:
 *
 *   provider (live Open-Meteo, or the fixture) → validated observation
 *   → snapshot (freshness vs a clock, data mode) → pure view model
 *   → screen or API projection
 *
 * The page and `/api/air-quality` both call this; neither computes freshness.
 * `now` is injectable for tests; production passes the request time.
 *
 * **Fallback is explicit, never silent.** If the live provider is selected and
 * returns nothing, the synthetic fixture stands in — and the snapshot is marked
 * `demo_fallback` with the provider that failed, so every surface can say "this is
 * sample data because Open-Meteo did not answer". The two datasets are never
 * blended: the fallback replaces the observation wholesale or not at all.
 */

export interface TodayResult {
  view: TodayView;
  snapshot: AirQualitySnapshot;
}

export async function getTodayResult({
  now = new Date(),
  scenario,
}: {
  now?: Date;
  scenario?: DataScenario | undefined;
} = {}): Promise<TodayResult> {
  const env = getEnv();
  const provider = resolveAirQualityProvider({ env, scenario });
  let snapshot = await getAirQualitySnapshot({
    area: env.DEMO_AREA,
    provider,
    requestedNow: now,
    scenario,
  });

  // A live provider that produced nothing may be stood in for by the demo fixture,
  // clearly marked. The fixture path never falls back — there is nothing behind it.
  if (!snapshot.observation && provider.networkAccess) {
    const fallback = await getAirQualitySnapshot({
      area: env.DEMO_AREA,
      provider: resolveFallbackProvider(),
      requestedNow: now,
      fallbackFrom: {
        providerId: provider.id,
        reason: snapshot.failure?.reason ?? "provider_unavailable",
      },
    });
    if (fallback.observation) snapshot = fallback;
  }

  if (!snapshot.observation) {
    throw new SnapshotUnavailableError(snapshot);
  }

  const view = buildTodayView({
    observation: snapshot.observation,
    freshness: snapshot.freshness,
    clock: {
      basis: snapshot.clock.basis,
      effectiveAt: snapshot.clock.effectiveAt,
      simulated: snapshot.clock.simulated,
    },
    dataMode: snapshot.dataMode,
  });

  return { view, snapshot };
}

export async function getTodayView(
  options: {
    now?: Date;
    scenario?: DataScenario | undefined;
  } = {},
): Promise<TodayView> {
  const { view } = await getTodayResult(options);
  return view;
}

/** The provider returned no observation: the page renders an absence, the API a 503. */
export class SnapshotUnavailableError extends Error {
  override readonly name = "SnapshotUnavailableError";
  readonly snapshot: AirQualitySnapshot;

  constructor(snapshot: AirQualitySnapshot) {
    super(snapshot.failure?.detail ?? "The air-quality provider returned no observation.");
    this.snapshot = snapshot;
  }
}
