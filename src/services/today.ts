import "server-only";
import { getEnv } from "@/lib/env";
import { buildTodayView, type TodayView } from "@/domain/today";
import { resolveAirQualityProvider } from "@/services/air-quality/provider-registry";
import { getAirQualitySnapshot, type AirQualitySnapshot } from "@/services/air-quality/snapshot";
import type { DataScenario } from "@/services/air-quality/scenarios";

/**
 * Today's data path, one hop:
 *
 *   provider (fixture) → validated observation → snapshot (freshness vs a clock)
 *   → pure view model → screen or API projection
 *
 * The page and `/api/air-quality` both call this; neither computes freshness.
 * `now` is injectable for tests; production passes the request time.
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
  const snapshot = await getAirQualitySnapshot({
    area: env.DEMO_AREA,
    provider,
    requestedNow: now,
    scenario,
  });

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
