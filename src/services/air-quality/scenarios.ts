/**
 * Development-only data scenarios (`?state=` on Today, `?scenario=` on the API).
 *
 * They are a *clock offset and a provider choice*, not stored responses: the same
 * fixture, the same value and the same timestamps are served in every scenario —
 * only the effective "now" moves. That is why a scenario cannot fake an
 * observation that was never recorded.
 *
 * This module is pure data so the page and the API share one definition. The
 * registry refuses to apply it outside development (see
 * `resolveAirQualityProvider`), so a production request can never reach it.
 */

export const DATA_SCENARIOS = ["fresh", "aging", "stale", "expired", "unavailable"] as const;
export type DataScenario = (typeof DATA_SCENARIOS)[number];

/**
 * Offsets from the fixture's own scenario time (`generatedAt`, 09:00Z), which is
 * one hour after the observation (08:00Z). So the ages below are what the screen
 * actually reports: 1 h, 3 h, 8 h, 31 h.
 */
export const SCENARIO_OFFSET_MS: Record<Exclude<DataScenario, "unavailable">, number> = {
  fresh: 0,
  aging: 2 * 60 * 60 * 1000,
  stale: 7 * 60 * 60 * 1000,
  expired: 30 * 60 * 60 * 1000,
};

export function isDataScenario(value: string | undefined | null): value is DataScenario {
  return typeof value === "string" && (DATA_SCENARIOS as readonly string[]).includes(value);
}

export function scenarioOffsetMs(scenario: DataScenario | undefined): number {
  if (!scenario || scenario === "unavailable") return 0;
  return SCENARIO_OFFSET_MS[scenario];
}
