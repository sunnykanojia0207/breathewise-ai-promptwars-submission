import "server-only";
import type { Env } from "@/lib/env";
import { createFixtureProvider } from "@/services/air-quality/fixture-provider";
import type { AirQualityProvider } from "@/services/air-quality/provider";
import { unavailableProvider } from "@/services/air-quality/unavailable-provider";
import type { DataScenario } from "@/services/air-quality/scenarios";

/**
 * Provider selection. Explicit, validated, and small on purpose — no DI container
 * and no runtime plugin loading for one provider.
 *
 * `AIR_QUALITY_PROVIDER` is already restricted to `demo` by `parseEnv`
 * (decision O-4), so an unapproved live provider fails at boot. This registry is
 * the only place where an env value becomes an implementation, and it refuses the
 * development-only unavailable provider in production.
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

  if (env.AIR_QUALITY_PROVIDER === "demo") return createFixtureProvider();

  throw new ProviderSelectionError(
    `AIR_QUALITY_PROVIDER="${env.AIR_QUALITY_PROVIDER}" has no enabled implementation. ` +
      "Live provider adapters are unapproved (decision O-4).",
  );
}
