import "server-only";
import type { Env } from "@/lib/env";
import { createFixtureProvider } from "@/services/air-quality/fixture-provider";
import { createOpenMeteoProvider } from "@/services/air-quality/open-meteo/provider";
import type { AirQualityProvider } from "@/services/air-quality/provider";
import { unavailableProvider } from "@/services/air-quality/unavailable-provider";
import type { DataScenario } from "@/services/air-quality/scenarios";

/**
 * Provider selection. Explicit, validated, and small on purpose — no DI container
 * and no runtime plugin loading.
 *
 * `AIR_QUALITY_PROVIDER` is a closed enum (`demo` | `open-meteo`), so an
 * unapproved provider fails at boot. This registry is the only place where an env
 * value becomes an implementation, and it refuses the development-only
 * unavailable provider in production.
 *
 * A development **scenario** always selects the fixture: the scenario hooks exist
 * to render states (stale, expired, unavailable) deterministically, which a live
 * provider cannot do on demand. That also keeps the E2E suite deterministic.
 */
export class ProviderSelectionError extends Error {
  override readonly name = "ProviderSelectionError";
}

export function resolveAirQualityProvider({
  env,
  scenario,
}: {
  env: Env;
  scenario?: DataScenario | undefined;
}): AirQualityProvider {
  if (scenario === "unavailable") {
    if (env.NODE_ENV === "production") {
      throw new ProviderSelectionError(
        "The unavailable development provider is not available in production builds.",
      );
    }
    return unavailableProvider;
  }

  // A declared scenario is a fixture concern; never mix it with a live response.
  if (scenario) return createFixtureProvider();

  if (env.AIR_QUALITY_PROVIDER === "demo") return createFixtureProvider();
  if (env.AIR_QUALITY_PROVIDER === "open-meteo") return createOpenMeteoProvider();

  throw new ProviderSelectionError(
    `AIR_QUALITY_PROVIDER="${env.AIR_QUALITY_PROVIDER}" has no enabled implementation.`,
  );
}

/** The demo provider, used as the explicit fallback when a live call fails. */
export function resolveFallbackProvider(): AirQualityProvider {
  return createFixtureProvider();
}
