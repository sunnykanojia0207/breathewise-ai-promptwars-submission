/* eslint-disable @typescript-eslint/no-explicit-any -- the response envelope is asserted field by field. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * POST /api/ai/briefing — AI-1 Daily Briefing (Phase 3.6, OD-3.7).
 *
 * The proof the phase needs, in one file:
 *
 *  1. in this build the route builds no client and returns the deterministic
 *     fallback with `generated:false`, `fallbackUsed:true` and a precise reason;
 *  2. every handled failure (timeout, upstream 429, invalid schema, unknown
 *     evidence, numeric mismatch, unit mismatch, empty answer, spent budget)
 *     resolves to that same envelope with its own reason code;
 *  3. a `factsId` from another day or area is `400`, never narrated;
 *  4. the facts come from `getTodayResult`, and household facts only appear when
 *     the caller asserts them.
 *
 * The SDK is mocked and its constructor count is asserted to stay at zero. No test
 * changes the runtime to enabled.
 */

const { constructorSpy, generateSpy } = vi.hoisted(() => ({
  constructorSpy: vi.fn(),
  generateSpy: vi.fn(),
}));

vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    public models = { generateContent: generateSpy };
    constructor(options: unknown) {
      constructorSpy(options);
    }
  },
}));

const { POST } = await import("../../app/api/ai/briefing/route");
const { briefingFactsId, requestBriefing } = await import("@/services/ai/briefing");
const { getTodayView } = await import("@/services/today");
const { buildFallback } = await import("@/services/ai/fallback");
const { resetAiRateLimitForTests, checkAiRateLimit } = await import("@/services/ai/rate-limit");
const { resetAiClientStatsForTests, aiClientStats } = await import("@/services/ai/client");
const { resetAiTelemetryForTests, aiTelemetrySnapshot } = await import("@/services/ai/telemetry");
const { resetAiCacheForTests } = await import("@/services/ai/cache");
const { deterministicBriefing } = await import("@/domain/briefing");
const { evidenceFromTodayView } = await import("@/services/ai/evidence-from-view");
const { resetEnvForTests } = await import("@/lib/env");

const URL_BASE = "http://127.0.0.1:3201/api/ai/briefing";

type Envelope = Record<string, any>;

async function post(body: unknown): Promise<{ response: Response; json: Envelope }> {
  const response = await POST(
    new Request(URL_BASE, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
  return { response, json: (await response.json()) as Envelope };
}

async function currentView() {
  const view = await getTodayView();
  if (view.currency !== "current") throw new Error("the fixture must be current");
  return view;
}

async function factsId(): Promise<string> {
  return briefingFactsId(await currentView());
}

beforeEach(async () => {
  resetAiRateLimitForTests();
  resetAiClientStatsForTests();
  resetAiTelemetryForTests();
  resetAiCacheForTests();
  constructorSpy.mockClear();
  generateSpy.mockReset();
});

afterEach(() => resetAiRateLimitForTests());

describe("POST /api/ai/briefing — the disabled runtime", () => {
  it("returns the deterministic fallback, no-store, and builds no client", async () => {
    const { response, json } = await post({ factsId: await factsId(), language: "en" });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(json.generated).toBe(false);
    expect(json.fallbackUsed).toBe(true);
    expect(json.failureCode).toBe("AI_DISABLED");
    expect(json.meta).toMatchObject({ generated: false, fallback: true, model: null });
    expect(json.answer).toBeNull();
    expect(json.fallback).toMatchObject({
      kind: "fallback",
      workflow: "briefing",
      code: "AI_DISABLED",
      language: "en",
      generated: false,
      model: null,
    });
    expect(json.fallback.evidenceIds).toEqual(
      expect.arrayContaining(["aq.current", "band.current"]),
    );
    expect(constructorSpy).not.toHaveBeenCalled();
    expect(generateSpy).not.toHaveBeenCalled();
    expect(aiClientStats.constructions).toBe(0);
    expect(aiClientStats.requests).toBe(0);
  });

  it("equals the deterministic fallback for the same reason code, exactly", async () => {
    const view = await currentView();
    const { evidence, rules } = evidenceFromTodayView(view);
    const bundleIds = [...evidence, ...rules].map((item) => item.id);
    const { json } = await post({ factsId: briefingFactsId(view), language: "hi" });
    expect(json.fallback).toEqual(
      buildFallback({
        workflow: "briefing",
        code: "AI_DISABLED",
        language: "hi",
        evidenceIds: bundleIds,
      }),
    );
    // And the Hindi copy really is Hindi, not the English template.
    expect(json.fallback.reason).not.toBe(
      buildFallback({ workflow: "briefing", code: "AI_DISABLED", language: "en" }).reason,
    );
  });

  it("derives the facts from getTodayResult, not from the request", async () => {
    const view = await currentView();
    const { evidence, rules } = evidenceFromTodayView(view);
    const { json } = await post({ factsId: briefingFactsId(view), language: "en" });
    expect(json.fallback.evidenceIds).toEqual([...evidence, ...rules].map((item) => item.id));
    // The four parts are computed from the same view, so the action is a plan rule.
    const briefing = deterministicBriefing(view);
    expect(json.fallback.evidenceIds).toContain(briefing.action?.evidenceId);
  });
});

describe("POST /api/ai/briefing — facts identity", () => {
  it("rejects a factsId from another observation with 400 and narrates nothing", async () => {
    const view = await currentView();
    // The id is keyed to the observation instant, which is what "these facts"
    // means. A request built against a different observation describes a screen
    // this answer would not be about.
    const otherObservation = briefingFactsId({
      ...view,
      concentration: { ...view.concentration, observedAt: "2026-11-19T09:00:00.000Z" },
    });
    const { response, json } = await post({ factsId: otherObservation, language: "en" });
    expect(response.status).toBe(400);
    expect(json.code).toBe("INVALID_INPUT");
    expect(json.detail).toMatch(/factsId/);
    expect(json.answer).toBeUndefined();
    expect(json.fallback).toBeUndefined();
  });

  it("is stable across the wall clock, so a real page and its request agree", async () => {
    // Regression: hashing `clock.effectiveAt` (a millisecond timestamp) meant the
    // server's recomputation could never match the id the page rendered, and every
    // real briefing request answered 400.
    const view = await currentView();
    const rendered = briefingFactsId(view);
    const requested = briefingFactsId({
      ...view,
      clock: { ...view.clock, effectiveAt: new Date(Date.now() + 7_000).toISOString() },
    });
    expect(requested).toBe(rendered);
  });

  it("rejects a factsId from another area with 400", async () => {
    const view = await currentView();
    const otherArea = briefingFactsId({ ...view, area: { ...view.area, id: "thane" } });
    const { response } = await post({ factsId: otherArea, language: "en" });
    expect(response.status).toBe(400);
  });

  it("rejects a fabricated factsId with 400", async () => {
    const { response, json } = await post({ factsId: "0".repeat(32), language: "en" });
    expect(response.status).toBe(400);
    expect(json.code).toBe("INVALID_INPUT");
  });
});

describe("POST /api/ai/briefing — request validation", () => {
  it.each([
    ["an unknown key", { language: "en", aiEnabled: true }],
    ["a missing factsId", { language: "en" }],
    ["a bad language", { factsId: "x".repeat(32), language: "fr" }],
    ["a bad style", { factsId: "x".repeat(32), style: "poetic" }],
    [
      "a household with a free-text field",
      { factsId: "x".repeat(32), household: { name: "Asha" } },
    ],
  ])("rejects %s with 400 INVALID_INPUT", async (_label, body) => {
    const { response, json } = await post(body);
    expect(response.status).toBe(400);
    expect(json.code).toBe("INVALID_INPUT");
    expect(json.retryable).toBe(false);
  });

  it("rejects a request that tries to supply its own air-quality facts", async () => {
    const { response, json } = await post({
      factsId: await factsId(),
      language: "en",
      concentration: 12,
      band: "severe",
      threshold: 30,
      source: "open-meteo",
      rules: ["ventilate_before_peak"],
    });
    expect(response.status).toBe(400);
    expect(json.code).toBe("INVALID_INPUT");
    // The detail names the offending key, so a caller learns the body is closed.
    expect(json.detail).toMatch(/concentration|unrecognized|Unrecognized/i);
  });

  it("accepts the closed household shape and never echoes it", async () => {
    const { response, json } = await post({
      factsId: await factsId(),
      language: "en",
      household: {
        sensitiveMember: true,
        indoorCombustion: false,
        hasPurifier: false,
        kitchenExhaust: "sometimes",
        focus: "outdoor",
      },
    });
    expect(response.status).toBe(200);
    expect(JSON.stringify(json)).not.toContain("sensitiveMember");
    expect(JSON.stringify(json)).not.toContain("kitchenExhaust");
  });

  it("answers 429 with Retry-After on the seventh request in a minute", async () => {
    const id = await factsId();
    for (let index = 0; index < 6; index += 1) {
      const { response } = await post({ factsId: id, language: "en" });
      expect(response.status).toBe(200);
    }
    const { response, json } = await post({ factsId: id, language: "en" });
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toMatch(/^\d+$/);
    expect(json.code).toBe("RATE_LIMITED");
    expect(json.fallback.code).toBe("RATE_LIMITED");
  });
});

/**
 * The failure ladder, driven through the service with a mocked client.
 *
 * `requestBriefing` is the same function the route calls, so these cases exercise
 * the real pipeline (context → guard → cache → client → schema → guards → fallback)
 * with only the SDK replaced. The runtime itself stays disabled.
 */
function answerClient(text: string | (() => Promise<never>)) {
  generateSpy.mockImplementation(async () => {
    if (typeof text === "function") return text();
    return { text };
  });
  return {
    AI_ENABLED: true,
    GEMINI_API_KEY: "test-key-not-used-0123456789",
    GEMINI_MODEL: "gemini-3.5-flash-lite" as const,
  };
}

const VALID_ANSWER = {
  summary: "Air is moderate across the sample window and eases towards the evening.",
  meaning: "The band is indicative: 24-hour breakpoints applied to a three-hourly forecast.",
  actions: [
    { ruleId: "ventilate_before_peak", sentence: "Air the rooms before the evening rise." },
  ],
  limitation: "A regional model grid value describes an area, not a monitor on your street.",
  evidenceIds: ["aq.current", "band.current", "rule.ventilate_before_peak"],
};

/**
 * Runs one call with the client *available*, using the env test seam. This is a
 * test-only configuration: no route, flag or body field can set it, and the
 * environment is restored (and re-parsed) immediately afterwards, so the disabled
 * path is what every other test — and the application — sees.
 */
async function withEnabledEnv<T>(run: () => Promise<T>): Promise<T> {
  process.env.AI_ENABLED = "true";
  process.env.GEMINI_API_KEY = "test-key-not-used-0123456789";
  resetEnvForTests();
  try {
    return await run();
  } finally {
    delete process.env.AI_ENABLED;
    delete process.env.GEMINI_API_KEY;
    resetEnvForTests();
    resetAiClientStatsForTests();
  }
}

describe("briefing service — each failure has its own reason code", () => {
  it("returns a generated answer when the client answers with a valid payload", async () => {
    const view = await currentView();
    const outcome = await withEnabledEnv(async () => {
      answerClient(JSON.stringify(VALID_ANSWER));
      return requestBriefing({ view, language: "en", style: "plain" });
    });
    expect(outcome.answer).toMatchObject({ summary: VALID_ANSWER.summary });
    expect(outcome.meta).toMatchObject({ generated: true, model: "gemini-3.5-flash-lite" });
    expect(outcome.failureCode).toBeNull();
    expect(outcome.status).toBe(200);
  });

  it("falls back with AI_TIMEOUT when the client times out", async () => {
    const view = await currentView();
    const outcome = await withEnabledEnv(async () => {
      answerClient(async () => Promise.reject(new Error("AI_TIMEOUT")));
      return requestBriefing({ view, language: "en", style: "plain" });
    });
    expect(outcome.failureCode).toBe("AI_TIMEOUT");
    expect(outcome.fallback?.code).toBe("AI_TIMEOUT");
    expect(outcome.meta.generated).toBe(false);
  });

  it("falls back with AI_INVALID_OUTPUT when the answer is not JSON", async () => {
    const view = await currentView();
    const outcome = await withEnabledEnv(async () => {
      answerClient("Sure! Here is your briefing.");
      return requestBriefing({ view, language: "en", style: "plain" });
    });
    expect(outcome.failureCode).toBe("AI_INVALID_OUTPUT");
    expect(outcome.guardFailures).toEqual(["schema_invalid"]);
  });

  it("falls back with AI_INVALID_OUTPUT on an unknown evidence id", async () => {
    const view = await currentView();
    const outcome = await withEnabledEnv(async () => {
      answerClient(JSON.stringify({ ...VALID_ANSWER, evidenceIds: ["aq.tomorrow"] }));
      return requestBriefing({ view, language: "en", style: "plain" });
    });
    expect(outcome.failureCode).toBe("AI_INVALID_OUTPUT");
    expect(outcome.guardFailures).toContain("evidence_unknown");
  });

  it("falls back on an invented number", async () => {
    const view = await currentView();
    const outcome = await withEnabledEnv(async () => {
      answerClient(
        JSON.stringify({
          ...VALID_ANSWER,
          summary: "Air is moderate now and peaks at 940 µg/m³ this evening across the sample.",
        }),
      );
      return requestBriefing({ view, language: "en", style: "plain" });
    });
    expect(outcome.failureCode).toBe("AI_INVALID_OUTPUT");
    expect(outcome.guardFailures).toContain("numeric_not_in_bundle");
  });

  it("falls back on a unit mismatch", async () => {
    const view = await currentView();
    const outcome = await withEnabledEnv(async () => {
      answerClient(
        JSON.stringify({
          ...VALID_ANSWER,
          summary: `Air is moderate at ${view.concentration.value} ppb across the sample window.`,
        }),
      );
      return requestBriefing({ view, language: "en", style: "plain" });
    });
    expect(outcome.failureCode).toBe("AI_INVALID_OUTPUT");
    expect(outcome.guardFailures).toContain("unit_mismatch");
  });

  it("falls back with an empty answer", async () => {
    const view = await currentView();
    const outcome = await withEnabledEnv(async () => {
      answerClient(JSON.stringify({ ...VALID_ANSWER, summary: "   " }));
      return requestBriefing({ view, language: "en", style: "plain" });
    });
    expect(outcome.failureCode).toBe("AI_INVALID_OUTPUT");
    expect(outcome.guardFailures).toEqual(["schema_invalid"]);
  });

  it("refuses an invented rule id (with digits) and returns the exact fallback", async () => {
    const view = await currentView();
    const outcome = await withEnabledEnv(async () => {
      answerClient(
        JSON.stringify({
          ...VALID_ANSWER,
          actions: [{ ruleId: "evening-99", sentence: "Also run a purifier all night long." }],
          evidenceIds: ["aq.current", "band.current"],
        }),
      );
      return requestBriefing({ view, language: "en", style: "plain" });
    });
    expect(outcome.answer).toBeNull();
    // Identifiers are no longer scanned for numbers, so this is caught by the rule
    // check that actually owns it — the rejection is the same, the reason is exact.
    expect(outcome.guardFailures).toContain("evidence_unknown");
    // Exact equality, not a substring: the whole answer is the fallback template.
    expect(outcome.fallback).toEqual(
      buildFallback({
        workflow: "briefing",
        code: outcome.failureCode ?? "AI_INVALID_OUTPUT",
        language: "en",
        ...(outcome.fallback === null ? {} : { evidenceIds: outcome.fallback.evidenceIds }),
      }),
    );
  });

  it("refuses a digit-free invented rule id as unknown evidence", async () => {
    const view = await currentView();
    const outcome = await withEnabledEnv(async () => {
      answerClient(
        JSON.stringify({
          ...VALID_ANSWER,
          actions: [
            { ruleId: "buy_a_purifier_now", sentence: "Also run a purifier all night long." },
          ],
          evidenceIds: ["aq.current", "band.current"],
        }),
      );
      return requestBriefing({ view, language: "en", style: "plain" });
    });
    expect(outcome.answer).toBeNull();
    expect(outcome.guardFailures).toEqual(["evidence_unknown"]);
    expect(outcome.fallback).toEqual(
      buildFallback({
        workflow: "briefing",
        code: "AI_INVALID_OUTPUT",
        language: "en",
        ...(outcome.fallback === null ? {} : { evidenceIds: outcome.fallback.evidenceIds }),
      }),
    );
  });

  it("falls back with RATE_LIMITED when the daily budget is spent", async () => {
    const view = await currentView();
    const outcome = await withEnabledEnv(async () => {
      answerClient(JSON.stringify(VALID_ANSWER));
      return requestBriefing({ view, language: "en", style: "plain", perDay: 1 });
    });
    expect(outcome.failureCode).toBeNull();
    const second = await requestBriefing({ view, language: "en", style: "plain", perDay: 1 });
    expect(second.failureCode).toBe("RATE_LIMITED");
    expect(second.fallback?.code).toBe("RATE_LIMITED");
    expect(second.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("refuses an upstream 429-shaped failure with PROVIDER_UNAVAILABLE", async () => {
    const view = await currentView();
    const outcome = await withEnabledEnv(async () => {
      answerClient(async () => Promise.reject(new Error("429 Too Many Requests")));
      return requestBriefing({ view, language: "en", style: "plain" });
    });
    expect(outcome.failureCode).toBe("PROVIDER_UNAVAILABLE");
  });
});

describe("briefing service — cache and consent", () => {
  it("serves a second identical request from the 10-minute cache", async () => {
    const view = await currentView();
    const first = await withEnabledEnv(async () => {
      answerClient(JSON.stringify(VALID_ANSWER));
      return requestBriefing({ view, language: "en", style: "plain" });
    });
    expect(first.cacheHit).toBe(false);
    const second = await withEnabledEnv(async () => {
      answerClient(JSON.stringify(VALID_ANSWER));
      return requestBriefing({ view, language: "en", style: "plain" });
    });
    expect(second.cacheHit).toBe(true);
    expect(second.answer).toEqual(first.answer);
    expect(generateSpy).toHaveBeenCalledTimes(1);
  });

  it("misses once the entry has expired", async () => {
    const view = await currentView();
    const start = Date.parse(view.clock.effectiveAt);
    await withEnabledEnv(async () => {
      answerClient(JSON.stringify(VALID_ANSWER));
      return requestBriefing({ view, language: "en", style: "plain", nowMs: start });
    });
    const later = await withEnabledEnv(async () => {
      answerClient(JSON.stringify(VALID_ANSWER));
      return requestBriefing({
        view,
        language: "en",
        style: "plain",
        nowMs: start + 11 * 60 * 1000,
      });
    });
    expect(later.cacheHit).toBe(false);
    expect(generateSpy).toHaveBeenCalledTimes(2);
  });

  it("keeps a different language on its own cache entry and answers in it", async () => {
    const view = await currentView();
    const answerHindi = {
      ...VALID_ANSWER,
      summary: "हवा नमूना अवधि में मध्यम है और शाम की ओर कम होती है।",
      meaning: "बैंड संकेतात्मक है: दैनिक मानक तीन-घंटे के पूर्वानुमान पर लागू होते हैं।",
      limitation: "क्षेत्रीय मॉडल ग्रिड का मान किसी इलाके का वर्णन करता है, सड़क का नहीं।",
    };
    const outcome = await withEnabledEnv(async () => {
      answerClient(JSON.stringify(answerHindi));
      return requestBriefing({ view, language: "hi", style: "plain" });
    });
    expect(outcome.meta.generated).toBe(true);
    expect(outcome.answer).toMatchObject({ summary: answerHindi.summary });
  });

  it("omits the household key entirely when no facts are asserted", async () => {
    const view = await currentView();
    const outcome = await withEnabledEnv(async () => {
      answerClient(JSON.stringify(VALID_ANSWER));
      return requestBriefing({ view, language: "en", style: "plain" });
    });
    const { buildAiContext } = await import("@/services/ai/context");
    const { evidenceFromTodayView } = await import("@/services/ai/evidence-from-view");
    const { evidence, rules } = evidenceFromTodayView(view);
    const built = buildAiContext({
      workflow: "briefing",
      language: "en",
      style: "plain",
      at: view.clock.effectiveAt,
      evidence,
      rules,
      consent: { aiNarration: true, shareHouseholdContext: false },
      household: { sensitiveMember: true },
    });
    expect(built.ok && "household" in built.bundle).toBe(false);
    expect(outcome.bundleId).not.toBeNull();
  });

  it("changes the bundle id when household facts are included", async () => {
    const view = await currentView();
    const without = await withEnabledEnv(async () => {
      answerClient(JSON.stringify(VALID_ANSWER));
      return requestBriefing({ view, language: "en", style: "plain" });
    });
    const withFacts = await withEnabledEnv(async () => {
      answerClient(JSON.stringify(VALID_ANSWER));
      return requestBriefing({
        view,
        language: "en",
        style: "plain",
        household: {
          sensitiveMember: true,
          indoorCombustion: false,
          hasPurifier: false,
          kitchenExhaust: "sometimes",
          focus: "outdoor",
        },
      });
    });
    expect(withFacts.bundleId).not.toBe(without.bundleId);
  });
});

describe("briefing service — telemetry and privacy", () => {
  it("logs no question, answer, household value or bundle content", async () => {
    const view = await currentView();
    await withEnabledEnv(async () => {
      answerClient(JSON.stringify(VALID_ANSWER));
      return requestBriefing({
        view,
        language: "en",
        style: "plain",
        household: {
          sensitiveMember: true,
          indoorCombustion: true,
          hasPurifier: true,
          kitchenExhaust: "no",
          focus: "cost",
        },
      });
    });
    const events = aiTelemetrySnapshot();
    expect(events.length).toBeGreaterThan(0);
    const serialised = JSON.stringify(events);
    for (const forbidden of [
      "ventilate_before_peak",
      "summary",
      "meaning",
      "kitchenExhaust",
      "sensitiveMember",
      "focus",
      "cost",
    ]) {
      expect(serialised).not.toContain(forbidden);
    }
  });

  it("leaves the rate guard budget readable without exposing a caller identity", () => {
    const result = checkAiRateLimit({ workflow: "briefing", nowMs: 1_000_000 });
    expect(result.allowed).toBe(true);
    expect(Object.keys(result).sort()).toEqual([
      "allowed",
      "limit",
      "remainingDay",
      "remainingMinute",
      "retryAfterSeconds",
    ]);
  });
});
