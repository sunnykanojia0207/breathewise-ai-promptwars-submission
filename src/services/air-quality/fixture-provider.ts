import "server-only";
import type { Fixture } from "@/contracts/fixture";
import { DEMO_FIXTURE_ID, FixtureError, loadFixture } from "@/services/air-quality/fixture-source";
import type {
  AirQualityProvider,
  ProviderObservation,
  ProviderResult,
} from "@/services/air-quality/provider";

/**
 * The fixture-backed provider: the only air-quality provider enabled in this
 * build (decision O-4).
 *
 * It is deterministic — the same file always yields the same observation — and it
 * has no clock of its own: `fetchObservation` is handed the caller's time so the
 * interface matches a future network provider, but a fixture's timestamps are
 * never rewritten to that time.
 */

export function toObservation(fixture: Fixture): ProviderObservation {
  return {
    fixtureId: fixture.fixtureId,
    area: fixture.area,
    source: fixture.source,
    basis: fixture.basis,
    kind: fixture.kind,
    interval: fixture.interval,
    confidence: fixture.confidence,
    pollutant: fixture.pollutant,
    unit: fixture.unit,
    value: fixture.concentration,
    observedAt: fixture.observedAt,
    retrievedAt: fixture.retrievedAt,
    generatedAt: fixture.generatedAt,
    forecast: fixture.forecast.map((point) => ({ at: point.at, value: point.value })),
    limitationCodes: fixture.limitations,
  };
}

export function createFixtureProvider(fixtureId: string = DEMO_FIXTURE_ID): AirQualityProvider {
  return {
    id: "fixture-demo",
    label: "Local fixture",
    dataBasis: "synthetic",
    networkAccess: false,
    clockMode: "scenario",
    async fetchObservation({ area }): Promise<ProviderResult> {
      let fixture: Fixture;
      try {
        fixture = await loadFixture(fixtureId);
      } catch (error) {
        return {
          ok: false,
          reason: "provider_unavailable",
          detail: error instanceof FixtureError ? error.message : "The fixture could not be read.",
          retryable: false,
        };
      }

      if (fixture.area.id !== area) {
        return {
          ok: false,
          reason: "no_observation",
          detail: `The fixture serves "${fixture.area.id}" only.`,
          retryable: false,
        };
      }

      return { ok: true, observation: toObservation(fixture) };
    },
  };
}
