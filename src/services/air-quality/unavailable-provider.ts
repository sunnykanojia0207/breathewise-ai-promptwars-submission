import "server-only";
import type { AirQualityProvider } from "@/services/air-quality/provider";

/**
 * A second provider that always fails, used only by the development scenario
 * `?state=unavailable` (and by tests) to render the unavailable state honestly.
 *
 * It is a real implementation of the contract, not a mock hidden inside the
 * fixture provider: the registry refuses to select it when
 * `NODE_ENV === "production"`, so a production request can never reach it and no
 * query parameter can switch it on.
 */
export const unavailableProvider: AirQualityProvider = {
  id: "dev-unavailable",
  label: "Unavailable (development scenario)",
  dataBasis: "synthetic",
  networkAccess: false,
  clockMode: "real",
  async fetchObservation() {
    return {
      ok: false,
      reason: "provider_unavailable",
      detail: "Development scenario: the provider was made unavailable on purpose.",
      retryable: true,
    };
  },
};
