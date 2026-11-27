import { NextResponse } from "next/server";
import { getEnv, getPublicConfig, type Env } from "@/lib/env";
import { resolveAirQualityProvider } from "@/services/air-quality/provider-registry";

export const dynamic = "force-dynamic";

/**
 * Readiness: can this process serve an honest request?
 *
 * Everything here is **derived from runtime selection**, never typed in by hand:
 *
 *  - `provider.mode` and `provider.liveCalls` come from the same registry the
 *    request path uses (`resolveAirQualityProvider`), so a report cannot drift
 *    from the adapter that is actually serving traffic. This route previously
 *    hardcoded `liveCalls: "disabled"` and `dataSource.kind: "fixtures"`, which
 *    became false the moment the Open-Meteo provider shipped;
 *  - `ai.configured` is true only when the flag is on **and** a key is present, and
 *    `model` is reported only in that case — a build with the flag on but no key
 *    must not advertise a model it cannot call;
 *  - no key, token or credential is ever part of this payload. `model` is a public
 *    model id, which is exactly what the UI is allowed to display.
 *
 * The endpoint reports; it does not call Open-Meteo or Gemini. `liveCalls` means
 * "this provider is a network provider and is selected", not "a call just
 * succeeded" — a successful readiness answer must not cost a provider request.
 */

export type ReadinessProvider = "demo" | "open-meteo";

export interface ReadinessChecks {
  env: "ok";
  provider: {
    mode: ReadinessProvider;
    /** `enabled` when the selected provider makes network calls. */
    liveCalls: "enabled" | "disabled";
    /** Coarse provenance of the numbers this process will serve. */
    dataKind: "modelled" | "synthetic";
  };
  ai: {
    configured: boolean;
    /** Public model id when configured, otherwise `null`. Never a credential. */
    model: string | null;
    /** `google` only when a call could actually be made. */
    provider: "google" | null;
    note: string;
  };
  dataSource: {
    kind: "open-meteo-model" | "fixtures";
    area: string;
    demoProvenance: "synthetic" | "recorded" | null;
  };
}

/** Pure so a test can hold the report to the registry without HTTP. */
export function buildReadiness(env: Env): ReadinessChecks {
  const config = getPublicConfig(env);
  const provider = resolveAirQualityProvider({ env });
  const mode = provider.id === "open-meteo" ? "open-meteo" : "demo";
  const live = provider.networkAccess === true;
  const configured = config.aiConfigured;

  return {
    env: "ok",
    provider: {
      mode,
      liveCalls: live ? "enabled" : "disabled",
      dataKind: live ? "modelled" : "synthetic",
    },
    ai: {
      configured,
      model: configured ? config.model : null,
      provider: configured ? "google" : null,
      note: configured
        ? "Gemini is configured; this endpoint reports configuration and makes no model call."
        : "AI is not configured: no model call is possible and every answer is the deterministic fallback.",
    },
    dataSource: live
      ? { kind: "open-meteo-model", area: config.area, demoProvenance: null }
      : { kind: "fixtures", area: config.area, demoProvenance: "synthetic" },
  };
}

export function GET() {
  try {
    const env = getEnv();

    return NextResponse.json(
      {
        status: "ready",
        checks: buildReadiness(env),
        timestamp: new Date().toISOString(),
      },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (error) {
    return NextResponse.json(
      {
        status: "not_ready",
        checks: { env: "invalid" },
        error: error instanceof Error ? error.message : "Unknown environment error",
        timestamp: new Date().toISOString(),
      },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
}
