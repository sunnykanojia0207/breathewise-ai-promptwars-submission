import { describe, expect, it } from "vitest";
import { MODEL_ALLOWLIST, getPublicConfig, parseEnv } from "@/lib/env";

describe("environment contract", () => {
  it("defaults to the live Open-Meteo provider with no AI configured", () => {
    const env = parseEnv({});
    expect(env.AIR_QUALITY_PROVIDER).toBe("open-meteo");
    expect(env.AI_ENABLED).toBe(false);
    expect(env.GEMINI_MODEL).toBe("gemini-3.5-flash-lite");
    expect(getPublicConfig(env).aiConfigured).toBe(false);
  });

  it("accepts both implemented providers and refuses anything else", () => {
    expect(parseEnv({ AIR_QUALITY_PROVIDER: "open-meteo" }).AIR_QUALITY_PROVIDER).toBe(
      "open-meteo",
    );
    expect(parseEnv({ AIR_QUALITY_PROVIDER: "demo" }).AIR_QUALITY_PROVIDER).toBe("demo");
    // An unapproved provider cannot be selected by an environment variable.
    expect(() => parseEnv({ AIR_QUALITY_PROVIDER: "openaq" })).toThrow(/Invalid environment/i);
  });

  it("refuses a model id outside the stable allowlist", () => {
    expect(() => parseEnv({ GEMINI_MODEL: "gemini-3-flash-preview" })).toThrow(
      /Invalid environment/i,
    );
    for (const model of MODEL_ALLOWLIST) {
      expect(parseEnv({ GEMINI_MODEL: model }).GEMINI_MODEL).toBe(model);
    }
  });

  it("targets gemini-3.5-flash-lite and passes it through verbatim, never substituted", () => {
    expect(MODEL_ALLOWLIST).toContain("gemini-3.5-flash-lite");
    const env = parseEnv({
      AI_ENABLED: "true",
      GEMINI_API_KEY: "k".repeat(24),
      GEMINI_MODEL: "gemini-3.5-flash-lite",
    });
    expect(env.GEMINI_MODEL).toBe("gemini-3.5-flash-lite");
    expect(getPublicConfig(env).model).toBe("gemini-3.5-flash-lite");
  });

  it("never advertises a model when the flag is on but no key exists", () => {
    const env = parseEnv({ AI_ENABLED: "true" });
    expect(getPublicConfig(env).model).toBeNull();
    expect(getPublicConfig(env).aiConfigured).toBe(false);
  });

  it("keeps AI disabled — never broken — when the flag is on but no key exists", () => {
    // A half-configured deployment must serve the deterministic fallback, not 503.
    const env = parseEnv({ AI_ENABLED: "true" });
    expect(env.AI_ENABLED).toBe(true);
    expect(getPublicConfig(env).aiConfigured).toBe(false);
    expect(getPublicConfig(env).model).toBeNull();
  });

  it("rejects a coordinate-shaped area", () => {
    expect(() => parseEnv({ DEMO_AREA: "19.0760,72.8777" })).toThrow(/coarse area slug/i);
  });

  it("clamps timeouts and rate limits to sane ranges", () => {
    expect(() => parseEnv({ AI_TIMEOUT_MS: "10" })).toThrow(/Invalid environment/i);
    expect(() => parseEnv({ AI_RATE_LIMIT_PER_MIN: "500" })).toThrow(/Invalid environment/i);
    expect(parseEnv({ AI_TIMEOUT_MS: "9000" }).AI_TIMEOUT_MS).toBe(9000);
  });

  it("never exposes the API key through the public config", () => {
    const env = parseEnv({ AI_ENABLED: "true", GEMINI_API_KEY: "secret-key-value-1234" });
    expect(JSON.stringify(getPublicConfig(env))).not.toContain("secret-key-value");
  });
});
