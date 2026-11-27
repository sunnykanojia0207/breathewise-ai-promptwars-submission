import type { Fixture, LimitationCode } from "@/contracts/fixture";
import type { OpenMeteoIndex, OpenMeteoPollutant } from "@/contracts/open-meteo";

/**
 * The air-quality provider contract (docs/ARCHITECTURE.md §5).
 *
 * A provider does one thing: return the *observation* — value, timestamps,
 * provenance — or a typed failure. It never returns a freshness label, a band or
 * a sentence, because those are derived per request and belong to the application
 * layer. That is what makes it impossible to cache "fresh" next to an observation.
 *
 * Two implementations ship:
 *   - `fixture-demo`   — the synthetic demo fixture (no network).
 *   - `open-meteo`     — the live Open-Meteo model (network, server-only).
 *
 * Live extras (`pollutants`, `indices`, `location`) are additive and optional, so
 * a fixture observation remains a valid observation and no existing consumer has
 * to change shape.
 */

export type AirQualityProviderId = "fixture-demo" | "open-meteo" | "dev-unavailable";

/** Where the effective "now" comes from. `scenario` = declared by the fixture. */
export type ProviderClockMode = "scenario" | "real";

/**
 * What the numbers are:
 *   - `synthetic` — illustrative demo data (never live, always badged);
 *   - `recorded`  — a captured real response;
 *   - `live`      — fetched from the provider for this request or a bounded cache.
 */
export type ObservationBasis = "synthetic" | "recorded" | "live";

/**
 * One provider-supplied pollutant concentration.
 *
 * `value: null` means the provider returned null for that grid cell. It is kept
 * as a null and rendered as "Not available"; it is never coerced to 0 and never
 * filled from another pollutant (AGENTS.md §5.2, §5.11).
 */
export interface PollutantReading {
  code: OpenMeteoPollutant;
  value: number | null;
  /** The provider's own unit string for this field, preserved verbatim. */
  unit: string;
  /** A model value, always. Never `measured`. */
  kind: "modelled";
  interval: "1 h mean";
}

/**
 * A provider-supplied AQI index.
 *
 * These are *not* this application's CPCB concentration categories, and they are
 * not each other's equivalents: `us_aqi` uses EPA breakpoints, `european_aqi`
 * uses EEA bands. `isCpcb: false` is a literal so no code path can quietly
 * present either one as the Indian index.
 */
export interface ProviderIndexReading {
  code: OpenMeteoIndex;
  value: number | null;
  /** `USAQI` / `EAQI` exactly as the provider returns it. */
  unit: string;
  standard: string;
  authority: string;
  isCpcb: false;
}

/** Where the numbers came from, to coarse precision. Never a street address. */
export interface ProviderLocation {
  areaId: string;
  latitude: number;
  longitude: number;
  timezone: string;
  /** Human phrasing for the evidence panel, e.g. "model grid cell (city centre)". */
  resolution: string;
}

export interface ProviderObservation {
  fixtureId: string;
  area: Fixture["area"];
  source: Fixture["source"];
  basis: ObservationBasis;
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
  /** Live-only additions. Absent for fixtures. */
  location?: ProviderLocation;
  pollutants?: readonly PollutantReading[];
  indices?: readonly ProviderIndexReading[];
  /** Forecast series for the companion pollutants, when the provider supplies it. */
  forecastByPollutant?: Partial<
    Record<OpenMeteoPollutant, readonly { at: string; value: number }[]>
  >;
  /** `live` when fetched for this request, `cached` when served from the cache. */
  origin?: "live" | "cached";
  /** Age of the cached payload in ms when `origin === "cached"`. */
  cacheAgeMs?: number;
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
   * fixture, `null` for a live source that has produced nothing yet.
   */
  readonly dataBasis: "synthetic" | "recorded" | "live" | null;
  /**
   * `true` only for the live provider. The fixture provider's `false` is asserted
   * by tests, so a network call cannot appear in the demo path unnoticed.
   */
  readonly networkAccess: boolean;
  readonly clockMode: ProviderClockMode;
  fetchObservation(input: { area: string; now: Date }): Promise<ProviderResult>;
}

export function isProviderFailure(result: ProviderResult): result is ProviderFailure {
  return !result.ok;
}
