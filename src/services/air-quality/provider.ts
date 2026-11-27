import type { Fixture, LimitationCode } from "@/contracts/fixture";

/**
 * The air-quality provider contract (docs/ARCHITECTURE.md §5).
 *
 * A provider does one thing: return the *observation* — value, timestamps,
 * provenance — or a typed failure. It never returns a freshness label, a band or
 * a sentence, because those are derived per request and belong to the application
 * layer. That is what makes it impossible to cache "fresh" next to an observation.
 *
 * The only implementation in this build is the local fixture provider (decision
 * O-4: no live request). The contract exists so a licensed provider can be added
 * later without touching the domain, the API or the screen.
 */

export type AirQualityProviderId = "fixture-demo" | "dev-unavailable";

/** Where the effective "now" comes from. `scenario` = declared by the fixture. */
export type ProviderClockMode = "scenario" | "real";

export interface ProviderObservation {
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
  /** ISO 8601 — when the source says the value applies. Never rewritten. */
  observedAt: string;
  /** ISO 8601 — when the fixture/provider produced it. */
  retrievedAt: string;
  /** ISO 8601 — the scenario's own "now" for a fixture with a scenario clock. */
  generatedAt: string;
  forecast: readonly { at: string; value: number }[];
  limitationCodes: readonly LimitationCode[];
}

export type ProviderFailureReason = "provider_unavailable" | "no_observation";

export interface ProviderFailure {
  ok: false;
  reason: ProviderFailureReason;
  /** Developer-facing detail. The UI never renders it raw (see docs/SECURITY.md). */
  detail: string;
  retryable: boolean;
}

export interface ProviderSuccess {
  ok: true;
  observation: ProviderObservation;
}

export type ProviderResult = ProviderSuccess | ProviderFailure;

export interface AirQualityProvider {
  readonly id: AirQualityProviderId;
  readonly label: string;
  /**
   * What the provider's values are, even when it fails: `synthetic` for the demo
   * fixture. Lets a failure panel keep the "Sample data" badge without guessing.
   */
  readonly dataBasis: "synthetic" | "recorded" | null;
  /** `false` in every provider this build ships. Asserted by tests. */
  readonly networkAccess: false;
  readonly clockMode: ProviderClockMode;
  fetchObservation(input: { area: string; now: Date }): Promise<ProviderResult>;
}

export function isProviderFailure(result: ProviderResult): result is ProviderFailure {
  return !result.ok;
}
