/* eslint-disable @typescript-eslint/no-explicit-any -- the response envelope is asserted field by field. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * POST /api/ai/what-if — AI-4 (Phase 3.9, ADR-038).
 *
 * Two suites in one file, deliberately separated:
 *
 *  1. the **real runtime**, where `AI_ENABLED=false`: the two comparisons are still
 *     recomputed on the server, the envelope carries a server-owned summary, and every
 *     handled outcome is the deterministic fallback with `no-store`. Nothing constructs
 *     a client or makes a provider request;
 *  2. the **test-only env seam**, where a mocked client returns crafted text: the
 *     pipeline is exercised end-to-end — dimension set, numeric guard, unit guard, the
 *     new universal-verdict gate, timeout, provider failure and the cache identity.
 *
 * Neither suite can be reached from the product: `AI_ENABLED` is never set by the app.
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

const { POST } = await import("../../app/api/ai/what-if/route");
const { requestWhatIf } = await import("@/services/ai/what-if");
const { resetAiRateLimitForTests } = await import("@/services/ai/rate-limit");
const { resetAiClientStatsForTests, aiClientStats } = await import("@/services/ai/client");
const { resetAiTelemetryForTests, aiTelemetrySnapshot } = await import("@/services/ai/telemetry");
const { resetAiCacheForTests } = await import("@/services/ai/cache");
const { resetEnvForTests } = await import("@/lib/env");
const { getJourneyComparison } = await import("@/services/journey");
const { summarizeComparisonPair } = await import("@/domain/what-if-briefing");
const { evidenceFromComparisonPair } = await import("@/services/ai/evidence-from-comparison");
const { buildFallback } = await import("@/services/ai/fallback");

const URL_BASE = "http://127.0.0.1:3201/api/ai/what-if";
const FIXED = new Date("2026-11-20T09:05:00.000Z");

const PREVIOUS = {
  distanceKm: 4.2,
  minutes: 30,
  modes: ["walk", "bus"],
  departureAt: "2026-11-20T14:30:00+05:30",
  fares: { bus: 20 },
} as const;

const CURRENT = {
  ...PREVIOUS,
  departureAt: "2026-11-20T17:30:00+05:30",
  fares: { bus: 25 },
} as const;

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

/** Two real comparisons against the recorded fixture, with one explicit clock. */
async function bundleOf(previous = PREVIOUS, current = CURRENT) {
  const [a, b] = await Promise.all([
    getJourneyComparison(previous as never, { now: FIXED }),
    getJourneyComparison(current as never, { now: FIXED }),
  ]);
  if (!a.ok || !b.ok) throw new Error("fixture unavailable");
  const pair = {
    previous: { input: previous as never, output: a.output, meta: a.meta },
    current: { input: current as never, output: b.output, meta: b.meta },
  };
  const summary = summarizeComparisonPair(pair);
  return { summary, evidence: evidenceFromComparisonPair({ ...pair, summary }) };
}

let cached: Awaited<ReturnType<typeof bundleOf>> | null = null;
async function fixture() {
  cached ??= await bundleOf();
  return cached;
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

describe("POST /api/ai/what-if — disabled runtime", () => {
  it("answers 200 with the deterministic fallback and a server-owned summary", async () => {
    const { response, json } = await post({
      language: "en",
      style: "plain",
      previous: PREVIOUS,
      current: CURRENT,
    });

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

    const expected = buildFallback({
      workflow: "what-if",
      code: "AI_DISABLED",
      language: "en",
      evidenceIds: json.fallback.evidenceIds,
    });
    expect(json.fallback).toEqual(expected);
    expect(json.fallback.evidenceIds.length).toBeGreaterThan(6);
  });

  it("returns both states, what changed, the absence and the shared forecast", async () => {
    const { json } = await post({ previous: PREVIOUS, current: CURRENT });
    const summary = json.comparisonSummary;

    expect(summary.sameDistance).toBe(true);
    expect(summary.changed).toEqual(["departureAt", "fares"]);
    expect(summary.previous.departureLocalTime).toBe("14:30");
    expect(summary.current.departureLocalTime).toBe("17:30");
    expect(summary.previous.emissions).toEqual({
      state: "unavailable",
      reason: "no_verified_factor",
    });
    expect(summary.current.emissions.reason).toBe("no_verified_factor");
    expect(summary.previous.costs).toEqual([
      { mode: "walk", state: "not-modelled" },
      { mode: "bus", state: "provided", amountInr: 20 },
    ]);
    expect(summary.current.costs[1]).toEqual({ mode: "bus", state: "provided", amountInr: 25 });
    expect(summary.forecast).toMatchObject({ interval: "1 h mean", isDemo: true });
    expect(summary.forecast.effectiveAt).toBe(summary.forecast.effectiveAt);
  });

  it("recomputes both comparisons on the server and shares one forecast", async () => {
    const { json } = await post({ previous: PREVIOUS, current: CURRENT });
    const expected = await fixture();
    expect(json.comparisonSummary.previous.exposure).toEqual(expected.summary.previous.exposure);
    expect(json.comparisonSummary.current.exposure).toEqual(expected.summary.current.exposure);
    // One `forecast` block for the pair, not one per side.
    expect(Object.keys(json.comparisonSummary)).toContain("forecast");
    expect(json.comparisonSummary.previous.forecast).toBeUndefined();
  });

  it("constructs no client and makes no provider request", async () => {
    await post({ previous: PREVIOUS, current: CURRENT });
    expect(constructorSpy).not.toHaveBeenCalled();
    expect(generateSpy).not.toHaveBeenCalled();
    expect(aiClientStats.constructions).toBe(0);
    expect(aiClientStats.requests).toBe(0);
  });

  it("answers in Hindi from the same matrix", async () => {
    const { json } = await post({ language: "hi", previous: PREVIOUS, current: CURRENT });
    expect(json.fallback.language).toBe("hi");
    expect(json.fallback.body).toContain("उत्सर्जन");
  });

  it("states the emissions absence in the fallback body of both languages", async () => {
    const en = await post({ previous: PREVIOUS, current: CURRENT });
    const hi = await post({ language: "hi", previous: PREVIOUS, current: CURRENT });
    expect(en.json.fallback.body).toMatch(/no verified emissions factor/i);
    expect(hi.json.fallback.body).toContain("सत्यापित उत्सर्जन कारक");
  });

  it("rejects every client-supplied comparison, delta or score", async () => {
    const forbidden = [
      { comparison: { exposure: 58 } },
      { output: { distanceKm: 4.2 } },
      { delta: { exposure: -6 } },
      { exposure: 58 },
      { emissions: 0 },
      { fareDifference: 5 },
      { score: 0.4 },
      { ranking: ["bus"] },
      { winner: "bus" },
      { recommended: "walk" },
      { household: { sensitiveMember: true } },
      { summary: { sameDistance: true } },
      { factsId: "a".repeat(32) },
      { aiEnabled: true },
    ];
    for (const extra of forbidden) {
      const { response, json } = await post({ previous: PREVIOUS, current: CURRENT, ...extra });
      expect(response.status, Object.keys(extra)[0]).toBe(400);
      expect(json.code).toBe("INVALID_INPUT");
      expect(json.answer).toBeUndefined();
    }
    expect(constructorSpy).not.toHaveBeenCalled();
  });

  it("rejects a body that is not two closed journey inputs", async () => {
    const bodies: unknown[] = [
      {},
      { previous: PREVIOUS },
      { current: CURRENT },
      { previous: PREVIOUS, current: { ...CURRENT, modes: ["walk"] } },
      { previous: PREVIOUS, current: { ...CURRENT, modes: ["walk", "walk"] } },
      {
        previous: PREVIOUS,
        current: { ...CURRENT, modes: ["walk", "bus", "metro", "train", "ferry"] },
      },
      { previous: PREVIOUS, current: { ...CURRENT, distanceKm: 0 } },
      { previous: PREVIOUS, current: { ...CURRENT, departureAt: "2026-11-20T17:30:00" } },
      { previous: PREVIOUS, current: { ...CURRENT, minutes: 900 } },
      { previous: PREVIOUS, current: { ...CURRENT, fares: { bus: -5 } } },
      { previous: PREVIOUS, current: { ...CURRENT, fares: { ferry: 10 } } },
      { previous: PREVIOUS, current: { ...CURRENT }, language: "fr" },
      { previous: PREVIOUS, current: { ...CURRENT }, style: "poetic" },
    ];
    for (const body of bodies) {
      const { response, json } = await post(body);
      expect(response.status, JSON.stringify(body).slice(0, 60)).toBe(400);
      expect(json.code).toBe("INVALID_INPUT");
    }
  });

  it("rejects two comparisons of different distances (OD-3.25)", async () => {
    const { response, json } = await post({
      previous: PREVIOUS,
      current: { ...CURRENT, distanceKm: 9 },
    });
    expect(response.status).toBe(400);
    expect(json.code).toBe("INVALID_INPUT");
    expect(json.detail).toContain("same distance");
    expect(json.comparisonSummary).toBeUndefined();
  });

  it("refuses the seventh request in a minute with 429 and Retry-After", async () => {
    for (let index = 0; index < 6; index += 1) {
      const { response } = await post({ previous: PREVIOUS, current: CURRENT });
      expect(response.status).toBe(200);
    }
    const { response, json } = await post({ previous: PREVIOUS, current: CURRENT });
    expect(response.status).toBe(429);
    expect(Number(response.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(json.code).toBe("RATE_LIMITED");
    expect(json.fallback.code).toBe("RATE_LIMITED");
  });

  it("logs no fare, distance, departure time or narration text", async () => {
    await post({ previous: PREVIOUS, current: CURRENT });
    const events = aiTelemetrySnapshot();
    expect(events).toHaveLength(1);
    const serialised = JSON.stringify(events);
    for (const forbidden of ["4.2", "14:30", "17:30", "20", "25", "walk", "bus", "2026-11-20"]) {
      expect(serialised).not.toContain(forbidden);
    }
    expect(events[0]).toMatchObject({
      event: "ai.request",
      workflow: "what-if",
      outcome: "disabled",
    });
  });

  it("exports no GET handler", async () => {
    const route = await import("../../app/api/ai/what-if/route");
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
    resetAiCacheForTests();
  }
}

async function cleanAnswer() {
  const { evidence } = await fixture();
  return {
    headline: "The later departure sits in a lower exposure category.",
    tradeoffs: [
      { dimension: "exposure", sentence: "The journey-level category is lower at the later hour." },
      {
        dimension: "emissions",
        sentence: "An emissions comparison is not available because no verified factor is used.",
      },
      { dimension: "cost", sentence: "Cost is only what you typed as a fare for each mode." },
    ],
    caveat: "Both journeys are read from the same regional forecast, not a measurement.",
    evidenceIds: [evidence[0]!.id],
  };
}

async function runService(text: string | (() => Promise<never>)) {
  return withEnabledEnv(async () => {
    answerClient(text);
    return requestWhatIf({
      previous: PREVIOUS as never,
      current: CURRENT as never,
      language: "en",
      style: "plain",
      now: FIXED,
    });
  });
}

describe("what-if service — guards and failure codes", () => {
  it("accepts a clean three-dimension answer", async () => {
    const outcome = await runService(JSON.stringify(await cleanAnswer()));
    if (!outcome.ok) throw new Error("expected a comparison");
    expect(outcome.output.failureCode).toBeNull();
    expect(outcome.output.meta).toMatchObject({ generated: true, model: "gemini-3.5-flash-lite" });
    expect(outcome.output.status).toBe(200);
    expect(outcome.summary.sameDistance).toBe(true);
  });

  it("rejects an emissions figure the bundle cannot contain", async () => {
    const answer = await cleanAnswer();
    const broken = {
      ...answer,
      tradeoffs: answer.tradeoffs.map((entry, index) =>
        index === 1 ? { ...entry, sentence: "Emissions fall by 120 g at the later hour." } : entry,
      ),
    };
    const outcome = await runService(JSON.stringify(broken));
    if (!outcome.ok) throw new Error("expected a comparison");
    expect(outcome.output.failureCode).toBe("AI_INVALID_OUTPUT");
    expect(outcome.output.guardFailures).toContain("numeric_not_in_bundle");
    expect(outcome.output.answer).toBeNull();
  });

  it("rejects a concentration with the wrong unit", async () => {
    const { summary } = await fixture();
    if (summary.current.exposure.state !== "present")
      throw new Error("fixture must have an anchor");
    const value = summary.current.exposure.anchorValue;
    const answer = await cleanAnswer();
    const broken = {
      ...answer,
      tradeoffs: answer.tradeoffs.map((entry, index) =>
        index === 0 ? { ...entry, sentence: `The later hour reads ${value} ppb.` } : entry,
      ),
    };
    const outcome = await runService(JSON.stringify(broken));
    if (!outcome.ok) throw new Error("expected a comparison");
    expect(outcome.output.failureCode).toBe("AI_INVALID_OUTPUT");
    expect(outcome.output.guardFailures).toContain("unit_mismatch");
  });

  it("rejects a duplicate dimension set", async () => {
    const answer = await cleanAnswer();
    const broken = {
      ...answer,
      tradeoffs: [
        { dimension: "exposure", sentence: "The later hour sits in a lower category." },
        { dimension: "exposure", sentence: "The fare is the one you entered." },
        { dimension: "cost", sentence: "Cost uses only entered fares." },
      ],
    };
    const outcome = await runService(JSON.stringify(broken));
    if (!outcome.ok) throw new Error("expected a comparison");
    expect(outcome.output.failureCode).toBe("AI_INVALID_OUTPUT");
    expect(outcome.output.guardFailures).toContain("schema_invalid");
  });

  it("rejects a universal verdict with its own code", async () => {
    const answer = await cleanAnswer();
    const broken = { ...answer, headline: "The later start is the better choice." };
    const outcome = await runService(JSON.stringify(broken));
    if (!outcome.ok) throw new Error("expected a comparison");
    expect(outcome.output.failureCode).toBe("AI_INVALID_OUTPUT");
    expect(outcome.output.guardFailures).toEqual(["universal_verdict"]);
    expect(outcome.output.fallback?.body).toMatch(/three impacts stay separate/i);
  });

  it("caches one answer for an identical pair — a second call does not generate again", async () => {
    const answer = JSON.stringify(await cleanAnswer());
    await withEnabledEnv(async () => {
      answerClient(answer);
      const first = await requestWhatIf({
        previous: PREVIOUS as never,
        current: CURRENT as never,
        language: "en",
        style: "plain",
        now: FIXED,
      });
      if (!first.ok) throw new Error("expected a comparison");
      expect(first.output.meta.generated).toBe(true);
      expect(first.output.cacheHit).toBe(false);
      expect(generateSpy).toHaveBeenCalledTimes(1);

      const second = await requestWhatIf({
        previous: PREVIOUS as never,
        current: CURRENT as never,
        language: "en",
        style: "plain",
        now: FIXED,
      });
      if (!second.ok) throw new Error("expected a comparison");
      expect(second.output.cacheHit).toBe(true);
      expect(second.output.bundleId).toBe(first.output.bundleId);
      expect(generateSpy).toHaveBeenCalledTimes(1);
    });
  });

  it("falls back with AI_TIMEOUT when the client times out", async () => {
    const outcome = await runService(async () => Promise.reject(new Error("AI_TIMEOUT")));
    if (!outcome.ok) throw new Error("expected a comparison");
    expect(outcome.output.failureCode).toBe("AI_TIMEOUT");
    expect(outcome.output.answer).toBeNull();
  });

  it("falls back with PROVIDER_UNAVAILABLE on a provider failure", async () => {
    const outcome = await runService(async () => Promise.reject(new Error("AI_PROVIDER_500")));
    if (!outcome.ok) throw new Error("expected a comparison");
    expect(outcome.output.failureCode).toBe("PROVIDER_UNAVAILABLE");
    expect(outcome.output.answer).toBeNull();
  });

  it("never builds a client call when the flag is off, even for the service directly", async () => {
    const outcome = await requestWhatIf({
      previous: PREVIOUS as never,
      current: CURRENT as never,
      language: "en",
      style: "plain",
      now: FIXED,
    });
    if (!outcome.ok) throw new Error("expected a comparison");
    expect(outcome.output.failureCode).toBe("AI_DISABLED");
    expect(generateSpy).not.toHaveBeenCalled();
    expect(constructorSpy).not.toHaveBeenCalled();
  });
});
