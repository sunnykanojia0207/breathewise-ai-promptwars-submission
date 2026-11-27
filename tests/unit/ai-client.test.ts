import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * The SDK boundary (OD-3.1). `@google/genai` is mocked so the test asserts on
 * construction, not on a network call: the disabled path must not even reach the
 * constructor, and an enabled-but-keyless configuration must not either.
 */

const { constructorSpy } = vi.hoisted(() => ({ constructorSpy: vi.fn() }));

vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    public models = { generateContent: vi.fn() };
    constructor(options: unknown) {
      constructorSpy(options);
    }
  },
}));

const {
  getAiClient,
  resetAiClientStatsForTests,
  aiClientStats,
  requestGeneration,
  resolveAiClient,
} = await import("@/services/ai/client");

afterEach(() => {
  constructorSpy.mockClear();
  resetAiClientStatsForTests();
});

describe("AI client boundary", () => {
  it("is disabled by default and constructs nothing", () => {
    const state = getAiClient();
    expect(state).toEqual({ status: "disabled", failureCode: "AI_DISABLED" });
    expect(constructorSpy).not.toHaveBeenCalled();
    expect(aiClientStats.constructions).toBe(0);
  });

  it("constructs no client when the flag is off, even with a key present", () => {
    const state = resolveAiClient({
      AI_ENABLED: false,
      GEMINI_API_KEY: "AIza-not-a-real-key-not-a-real-key",
      GEMINI_MODEL: "gemini-3.8-flash",
    });
    expect(state.status).toBe("disabled");
    expect(constructorSpy).not.toHaveBeenCalled();
  });

  it("refuses an enabled configuration without a key", () => {
    const state = resolveAiClient({ AI_ENABLED: true, GEMINI_MODEL: "gemini-3.8-flash" });
    expect(state).toEqual({ status: "disabled", failureCode: "AI_DISABLED" });
    expect(constructorSpy).not.toHaveBeenCalled();
  });

  it("throws the SDK out only when both the flag and the key exist", () => {
    const state = resolveAiClient({
      AI_ENABLED: true,
      GEMINI_API_KEY: "AIza-not-a-real-key-not-a-real-key",
      GEMINI_MODEL: "gemini-3.6-flash",
    });
    expect(state.status).toBe("ready");
    if (state.status !== "ready") return;
    expect(state.model).toBe("gemini-3.6-flash");
    expect(constructorSpy).toHaveBeenCalledTimes(1);
  });

  it("returns the disabled fallback outcome without attempting a request", async () => {
    const outcome = await requestGeneration({ system: "s", user: "u" });
    expect(outcome).toEqual({ ok: false, text: null, failureCode: "AI_DISABLED", durationMs: 0 });
    expect(aiClientStats.requests).toBe(0);
    expect(constructorSpy).not.toHaveBeenCalled();
  });
});
