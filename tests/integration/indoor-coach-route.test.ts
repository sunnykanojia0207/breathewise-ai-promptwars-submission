/* eslint-disable @typescript-eslint/no-explicit-any -- the response envelope is asserted field by field. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * POST /api/ai/indoor-coach — AI-3 (Phase 3.8, ADR-037).
 *
 * Two suites in one file, deliberately separated:
 *
 *  1. the **real runtime**, where `AI_ENABLED=false`: every handled outcome is the
 *     deterministic fallback, nothing constructs a client, and a body that carries a
 *     plan, an id or a room dimension is rejected before the engine runs;
 *  2. the **test-only env seam**, where a mocked client returns crafted text: the
 *     pipeline is exercised (context → schema → guards → fallback), including the
 *     permutation rule, the numeric guard and the timeout path. Nothing in the
 *     product can reach that configuration.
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

const { POST } = await import("../../app/api/ai/indoor-coach/route");
const { requestIndoorCoach } = await import("@/services/ai/indoor-coach");
const { resetAiRateLimitForTests } = await import("@/services/ai/rate-limit");
const { resetAiClientStatsForTests, aiClientStats } = await import("@/services/ai/client");
const { resetAiTelemetryForTests, aiTelemetrySnapshot } = await import("@/services/ai/telemetry");
const { resetAiCacheForTests } = await import("@/services/ai/cache");
const { resetEnvForTests } = await import("@/lib/env");
const { buildIndoorPlan } = await import("@/domain/indoor");
const { indoorActionSlug, indoorBundleActions } = await import("@/domain/indoor-briefing");
const { indoorInputSchema } = await import("@/contracts/indoor");
const { buildFallback } = await import("@/services/ai/fallback");

const URL_BASE = "http://127.0.0.1:3201/api/ai/indoor-coach";

const INPUTS = {
  kitchenExhaust: "sometimes",
  hasPurifier: true,
  indoorSources: ["incense", "mosquito-coils"],
  sensitiveMember: "yes",
  hvac: "yes",
} as const;

const RICH = indoorInputSchema.parse({
  kitchenExhaust: "yes",
  hasPurifier: false,
  indoorSources: ["incense", "wood-coal"],
  sensitiveMember: "yes",
  hvac: "yes",
});

async function post(body: unknown): Promise<{ response: Response; json: Record<string, any> }> {
  const response = await POST(
    new Request(URL_BASE, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
  return { response, json: (await response.json()) as Record<string, any> };
}

beforeEach(() => {
  resetAiRateLimitForTests();
  resetAiClientStatsForTests();
  resetAiTelemetryForTests();
  resetAiCacheForTests();
  constructorSpy.mockClear();
  generateSpy.mockReset();
});

afterEach(() => {
  delete process.env.AI_ENABLED;
  delete process.env.GEMINI_API_KEY;
  resetEnvForTests();
  resetAiRateLimitForTests();
  resetAiCacheForTests();
});

describe("POST /api/ai/indoor-coach — disabled runtime", () => {
  it("answers 200 with the deterministic fallback, no-store, and a plan summary", async () => {
    const { response, json } = await post({ language: "en", style: "plain", inputs: INPUTS });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(json.generated).toBe(false);
    expect(json.fallbackUsed).toBe(true);
    expect(json.meta).toMatchObject({
      generated: false,
      fallback: true,
      model: null,
      promptVersion: "v2",
    });
    expect(json.answer).toBeNull();
    expect(json.failureCode).toBe("AI_DISABLED");
    expect(json.bundleId).toMatch(/^[0-9a-f]{32}$/);
    expect(json.planSummary.actionCount).toBeGreaterThan(0);
    expect(json.planSummary.bundleActions).toBe(Math.min(6, json.planSummary.actionCount));
    expect(json.planSummary.actionIds).toHaveLength(json.planSummary.bundleActions);

    // Exact fallback equality: same composer, same language, same evidence ids.
    const expected = buildFallback({
      workflow: "indoor-coach",
      code: "AI_DISABLED",
      language: "en",
      evidenceIds: json.fallback.evidenceIds,
    });
    expect(json.fallback).toEqual(expected);
  });

  it("constructs no client and makes no provider request", async () => {
    await post({ inputs: INPUTS });
    expect(constructorSpy).not.toHaveBeenCalled();
    expect(generateSpy).not.toHaveBeenCalled();
    expect(aiClientStats.constructions).toBe(0);
    expect(aiClientStats.requests).toBe(0);
  });

  it("answers in Hindi from the same matrix", async () => {
    const { json } = await post({ language: "hi", inputs: INPUTS });
    expect(json.fallback.language).toBe("hi");
    expect(json.fallback.reason).toContain("एआई");
  });

  it("rejects every client-supplied plan, id, size or room field", async () => {
    const forbidden = [
      { room: { lengthM: 4, widthM: 3, heightM: 2.5 } },
      { roomDimensions: [4, 3, 2.5] },
      { volumeM3: 30 },
      { cadr: 147 },
      { ach: 9 },
      { plan: [{ id: "free/smoke-outdoors" }] },
      { actions: ["free-exhaust-every-cook"] },
      { priorityOrder: ["free-exhaust-every-cook"] },
      { household: { sensitiveMember: true } },
      { factsId: "a".repeat(32) },
      { aiEnabled: true },
      { mode: "live" },
    ];
    for (const extra of forbidden) {
      const { response, json } = await post({ inputs: INPUTS, ...extra });
      expect(response.status, JSON.stringify(extra).slice(0, 40)).toBe(400);
      expect(json.code).toBe("INVALID_INPUT");
      expect(json.retryable).toBe(false);
      expect(json.answer).toBeUndefined();
    }
    expect(constructorSpy).not.toHaveBeenCalled();
  });

  it("rejects a body that is not the closed input schema", async () => {
    const bodies = [
      {},
      { inputs: { ...INPUTS, kitchenExhaust: "rarely" } },
      { inputs: { ...INPUTS, hasPurifier: "yes" } },
      { inputs: { ...INPUTS, indoorSources: [] } },
      { inputs: { ...INPUTS, indoorSources: ["none", "incense"] } },
      { inputs: { ...INPUTS, indoorSources: ["incense", "incense"] } },
      { inputs: { ...INPUTS, indoorSources: ["trash-burning"] } },
      { inputs: { ...INPUTS, sensitiveMember: "maybe" } },
      { inputs: { ...INPUTS, hvac: true } },
      { inputs: { ...INPUTS, roomLength: 4 } },
      { inputs: INPUTS, language: "fr" },
      { inputs: INPUTS, style: "poetic" },
    ];
    for (const body of bodies) {
      const { response, json } = await post(body);
      expect(response.status, JSON.stringify(body).slice(0, 48)).toBe(400);
      expect(json.code).toBe("INVALID_INPUT");
    }
  });

  it("accepts the optional answers as absent — unanswered is not 'no'", async () => {
    const { response, json } = await post({
      inputs: { kitchenExhaust: "no", hasPurifier: false, indoorSources: ["none"] },
    });
    expect(response.status).toBe(200);
    expect(json.generated).toBe(false);
  });

  it("refuses the seventh request in a minute with 429 and Retry-After", async () => {
    for (let index = 0; index < 6; index += 1) {
      const { response } = await post({ inputs: INPUTS });
      expect(response.status).toBe(200);
    }
    const { response, json } = await post({ inputs: INPUTS });
    expect(response.status).toBe(429);
    expect(Number(response.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(json.code).toBe("RATE_LIMITED");
    expect(json.fallback.code).toBe("RATE_LIMITED");
  });

  it("logs no household answer, room value or plan content", async () => {
    await post({ inputs: RICH });
    const events = aiTelemetrySnapshot();
    expect(events).toHaveLength(1);
    const serialised = JSON.stringify(events);
    for (const forbidden of [
      "incense",
      "wood-coal",
      "sensitive",
      "kitchen",
      "purifier",
      "hvac",
      "cadr",
      "volume",
      "room",
      "4.9",
    ]) {
      expect(serialised).not.toContain(forbidden);
    }
    expect(events[0]).toMatchObject({
      event: "ai.request",
      workflow: "indoor-coach",
      outcome: "disabled",
    });
  });

  it("exports no GET handler", async () => {
    const route = await import("../../app/api/ai/indoor-coach/route");
    expect("GET" in route).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// The failure ladder, through the service, with a mocked client.
// ---------------------------------------------------------------------------

function answerClient(text: string | (() => Promise<never>)) {
  generateSpy.mockImplementation(async () => {
    if (typeof text === "function") return text();
    return { text };
  });
}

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
    // Answers are cached per bundle; each seam case must start cold.
    resetAiCacheForTests();
  }
}

const AT = "2026-11-20T09:00:00.000Z";

function coffeeAnswer() {
  const plan = buildIndoorPlan(RICH);
  const actions = indoorBundleActions(plan);
  const slugs = actions.slice(0, 2).map(indoorActionSlug);
  return {
    opening: "Start with the sources you control indoors, then ventilate when the curve falls.",
    priorityOrder: slugs,
    steps: slugs.map((slug) => ({
      ruleId: slug,
      sentence: "This step applies because of the answers stored in this browser.",
    })),
    limitation: "Guidance, not a measurement: no indoor sensor reading is used.",
    evidenceIds: [`indoor.${slugs[0]}`],
  };
}

async function runService(text: string | (() => Promise<never>)) {
  return withEnabledEnv(async () => {
    answerClient(text);
    return requestIndoorCoach({ inputs: RICH, language: "en", style: "plain", at: AT });
  });
}

describe("indoor coach service — guards and failure codes", () => {
  it("returns a generated answer whose steps are the engine's own actions", async () => {
    const outcome = await runService(JSON.stringify(coffeeAnswer()));
    expect(outcome.output.failureCode).toBeNull();
    expect(outcome.output.meta).toMatchObject({ generated: true, model: "gemini-3.5-flash-lite" });
    expect(outcome.output.status).toBe(200);
    const answer = outcome.output.answer as any;
    const planSlugs = indoorBundleActions(buildIndoorPlan(RICH)).map(indoorActionSlug);
    for (const slug of answer.priorityOrder) expect(planSlugs).toContain(slug);
  });

  it("rejects a priority order that is not a permutation of the steps", async () => {
    const answer = coffeeAnswer();
    const broken = { ...answer, priorityOrder: [answer.priorityOrder[0]!] };
    const outcome = await runService(JSON.stringify(broken));
    expect(outcome.output.failureCode).toBe("AI_INVALID_OUTPUT");
    expect(outcome.output.guardFailures).toContain("priority_mismatch");
    expect(outcome.output.answer).toBeNull();
    expect(outcome.output.fallback?.evidenceIds?.length).toBeGreaterThan(0);
  });

  it("rejects a step that names a rule the bundle does not contain", async () => {
    const answer = coffeeAnswer();
    const broken = {
      ...answer,
      priorityOrder: [...answer.priorityOrder],
      steps: answer.steps.map((step, index) =>
        index === 0 ? { ...step, ruleId: "free-invent-a-purifier" } : step,
      ),
    };
    const brokenOrder = {
      ...broken,
      priorityOrder: ["free-invent-a-purifier", answer.priorityOrder[1]!],
    };
    const outcome = await runService(JSON.stringify(brokenOrder));
    expect(outcome.output.failureCode).toBe("AI_INVALID_OUTPUT");
    expect(outcome.output.guardFailures).toContain("evidence_unknown");
  });

  it("rejects a concentration the bundle does not carry", async () => {
    const answer = { ...coffeeAnswer(), opening: "Your indoor PM2.5 is 62 µg/m³ right now." };
    const outcome = await runService(JSON.stringify(answer));
    expect(outcome.output.failureCode).toBe("AI_INVALID_OUTPUT");
    expect(outcome.output.guardFailures.length).toBeGreaterThan(0);
    expect(outcome.output.answer).toBeNull();
  });

  it("falls back with AI_TIMEOUT when the client times out", async () => {
    const outcome = await runService(async () => Promise.reject(new Error("AI_TIMEOUT")));
    expect(outcome.output.failureCode).toBe("AI_TIMEOUT");
    expect(outcome.output.answer).toBeNull();
  });

  it("answers from the indoor bundle when the outdoor sample is not current (OD-3.19)", async () => {
    const outcome = await withEnabledEnv(async () => {
      answerClient(JSON.stringify(coffeeAnswer()));
      return requestIndoorCoach({
        inputs: RICH,
        language: "en",
        style: "plain",
        view: null,
        at: AT,
      });
    });
    expect(outcome.output.failureCode).toBeNull();
    expect(outcome.output.meta.generated).toBe(true);
    expect(outcome.output.bundleId).toMatch(/^[0-9a-f]{32}$/);
  });

  it("never builds a client call when the flag is off, even for the service directly", async () => {
    const outcome = await requestIndoorCoach({
      inputs: RICH,
      language: "en",
      style: "plain",
      at: AT,
    });
    expect(outcome.output.failureCode).toBe("AI_DISABLED");
    expect(generateSpy).not.toHaveBeenCalled();
    expect(constructorSpy).not.toHaveBeenCalled();
  });
});
