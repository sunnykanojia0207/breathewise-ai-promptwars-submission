import { afterEach, describe, expect, it } from "vitest";
import {
  AI_CACHE_TTL_MS,
  aiCacheSize,
  aiCacheStats,
  answerCacheKey,
  getCachedAnswer,
  resetAiCacheForTests,
  setCachedAnswer,
} from "@/services/ai/cache";

/**
 * The cache key is derived from a bundle id. It must be stable, must expire, and
 * must not contain anything a reader typed.
 */

const T0 = Date.parse("2026-11-20T09:00:00.000Z");

afterEach(() => resetAiCacheForTests());

describe("answer cache", () => {
  it("is stable for the same bundle and different for another", () => {
    const base = {
      workflow: "copilot" as const,
      language: "en" as const,
      style: "standard" as const,
      bundleId: "a".repeat(32),
    };
    expect(answerCacheKey(base)).toBe(answerCacheKey({ ...base }));
    expect(answerCacheKey(base)).not.toBe(answerCacheKey({ ...base, bundleId: "b".repeat(32) }));
    expect(answerCacheKey(base)).not.toBe(answerCacheKey({ ...base, language: "hi" }));
    expect(answerCacheKey(base)).not.toBe(answerCacheKey({ ...base, workflow: "briefing" }));
  });

  it("contains no raw question, household value, consent flag or ledger id", () => {
    const key = answerCacheKey({
      workflow: "copilot",
      language: "en",
      style: "plain",
      bundleId: "0123456789abcdef0123456789abcdef",
    });
    expect(key).toMatch(/^[0-9a-f]{40}$/);
    for (const forbidden of ["question", "household", "consent", "ledger", "ventilate", "asthma"]) {
      expect(key).not.toContain(forbidden);
    }
  });

  it("serves a hit and expires at the stated TTL", () => {
    const key = "k".repeat(40);
    setCachedAnswer(key, { directAnswer: "cached" }, T0);
    expect(getCachedAnswer(key, T0 + AI_CACHE_TTL_MS - 1)).toEqual({ directAnswer: "cached" });
    expect(getCachedAnswer(key, T0 + AI_CACHE_TTL_MS)).toBeNull();
    expect(aiCacheSize()).toBe(0);
    expect(aiCacheStats.writes).toBe(1);
    expect(aiCacheStats.hits).toBe(1);
    expect(aiCacheStats.misses).toBe(1);
  });

  it("states a ten-minute TTL", () => {
    expect(AI_CACHE_TTL_MS).toBe(600_000);
  });
});
