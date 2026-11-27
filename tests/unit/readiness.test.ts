import { describe, expect, it } from "vitest";
import { buildReadiness } from "../../app/api/health/ready/route";
import { parseEnv, type Env } from "@/lib/env";
import { resolveAirQualityProvider } from "@/services/air-quality/provider-registry";

/**
 * Phase 7: readiness diagnostics must not drift from runtime behaviour.
 *
 * The endpoint previously hardcoded `provider.liveCalls: "disabled"` and
 * `dataSource.kind: "fixtures"`. Both became false the moment the Open-Meteo
 * provider shipped, so a health check reported a build that no longer existed.
 * These tests hold the report to the *registry* and to the *environment*, which is
 * the same code the request path uses.
 */

const KEY = "k".repeat(24);

function env(overrides: Record<string, string> = {}): Env {
  return parseEnv(overrides);
}

describe("readiness report", () => {
  it("reports the selected live provider as enabled, and its data as modelled", () => {
    const e = env({ AIR_QUALITY_PROVIDER: "open-meteo" });
    const report = buildReadiness(e);
    const provider = resolveAirQualityProvider({ env: e });

    expect(report.provider.mode).toBe("open-meteo");
    expect(report.provider.mode).toBe(provider.id);
    expect(report.provider.liveCalls).toBe(provider.networkAccess ? "enabled" : "disabled");
    expect(report.provider.liveCalls).toBe("enabled");
    expect(report.provider.dataKind).toBe("modelled");
    expect(report.dataSource.kind).toBe("open-meteo-model");
    // A live source has no demo provenance at all — not `"synthetic"`, not `null`
    // pretending to be one.
    expect(report.dataSource.demoProvenance).toBeNull();
  });

  it("reports demo mode as the fixture provider with no live calls", () => {
    const e = env({ AIR_QUALITY_PROVIDER: "demo" });
    const report = buildReadiness(e);
    const provider = resolveAirQualityProvider({ env: e });

    expect(report.provider.mode).toBe("demo");
    expect(report.provider.liveCalls).toBe(provider.networkAccess ? "enabled" : "disabled");
    expect(report.provider.liveCalls).toBe("disabled");
    expect(report.provider.dataKind).toBe("synthetic");
    expect(report.dataSource.kind).toBe("fixtures");
    expect(report.dataSource.demoProvenance).toBe("synthetic");
  });

  it("reports Gemini as configured with the exact model when a key is present", () => {
    const report = buildReadiness(
      env({
        AI_ENABLED: "true",
        GEMINI_API_KEY: KEY,
        GEMINI_MODEL: "gemini-3.5-flash-lite",
      }),
    );

    expect(report.ai.configured).toBe(true);
    expect(report.ai.model).toBe("gemini-3.5-flash-lite");
    expect(report.ai.provider).toBe("google");
    expect(report.ai.note).toMatch(/configured/i);
  });

  it("reports Gemini as disabled with a null model when AI is off", () => {
    const report = buildReadiness(env({ AI_ENABLED: "false", GEMINI_API_KEY: KEY }));

    expect(report.ai.configured).toBe(false);
    expect(report.ai.model).toBeNull();
    expect(report.ai.provider).toBeNull();
    expect(report.ai.note).toMatch(/deterministic fallback/i);
  });

  it("never contains the API key anywhere in the payload", () => {
    const report = buildReadiness(
      env({ AI_ENABLED: "true", GEMINI_API_KEY: "sk-secret-value-0123456789" }),
    );
    const serialised = JSON.stringify(report);

    expect(serialised).not.toContain("sk-secret-value");
    expect(serialised).not.toContain("0123456789");
    // The only AI identifier the payload may carry is the public model id.
    expect(serialised).toContain("gemini-3.5-flash-lite");
  });

  it("keeps the model id null when the flag is on but the key is absent at runtime", () => {
    // `parseEnv` refuses this combination, so it can only be reached by a runtime
    // object — the case a future refactor could introduce.
    const e = { ...env({}), AI_ENABLED: true, GEMINI_API_KEY: undefined } as Env;
    const report = buildReadiness(e);

    expect(report.ai.configured).toBe(false);
    expect(report.ai.model).toBeNull();
  });
});
