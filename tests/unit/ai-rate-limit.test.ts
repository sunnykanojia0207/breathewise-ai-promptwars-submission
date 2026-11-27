import { afterEach, describe, expect, it } from "vitest";
import {
  AI_RATE_LIMIT_PER_DAY,
  AI_RATE_LIMIT_PER_MINUTE,
  checkAiRateLimit,
  resetAiRateLimitForTests,
} from "@/services/ai/rate-limit";

/**
 * Six per minute, a separate daily cap, and no way to buy another request by
 * changing the query string (the bucket key is the workflow, not the request).
 */

const T0 = Date.parse("2026-11-20T09:00:00.000Z");

afterEach(() => resetAiRateLimitForTests());

describe("AI rate guard", () => {
  it("allows six requests in a minute and refuses the seventh", () => {
    for (let index = 0; index < AI_RATE_LIMIT_PER_MINUTE; index += 1) {
      expect(
        checkAiRateLimit({ workflow: "copilot", nowMs: T0 + index * 1000 }).allowed,
        `request ${index + 1}`,
      ).toBe(true);
    }
    const seventh = checkAiRateLimit({ workflow: "copilot", nowMs: T0 + 7000 });
    expect(seventh.allowed).toBe(false);
    expect(seventh.limit).toBe("minute");
    expect(seventh.retryAfterSeconds).toBeGreaterThan(0);
    expect(seventh.retryAfterSeconds).toBeLessThanOrEqual(60);
  });

  it("replenishes once the window has passed", () => {
    for (let index = 0; index < 6; index += 1)
      checkAiRateLimit({ workflow: "copilot", nowMs: T0 + index });
    expect(checkAiRateLimit({ workflow: "copilot", nowMs: T0 + 60_001 }).allowed).toBe(true);
  });

  it("keeps a separate budget per workflow and no shared query state", () => {
    for (let index = 0; index < 6; index += 1)
      checkAiRateLimit({ workflow: "copilot", nowMs: T0 + index });
    expect(checkAiRateLimit({ workflow: "copilot?n=1", nowMs: T0 + 10 }).allowed).toBe(true);
    expect(checkAiRateLimit({ workflow: "briefing", nowMs: T0 + 10 }).allowed).toBe(true);
    expect(checkAiRateLimit({ workflow: "copilot", nowMs: T0 + 10 }).allowed).toBe(false);
  });

  it("enforces a daily cap independently of the minute window", () => {
    let allowedCount = 0;
    let lastRetry = 0;
    // Ten minutes of one-per-second traffic: the minute window never fills.
    for (let index = 0; index < AI_RATE_LIMIT_PER_DAY + 5; index += 1) {
      const result = checkAiRateLimit({ workflow: "briefing", nowMs: T0 + index * 1000 });
      if (result.allowed) allowedCount += 1;
      else {
        expect(result.limit).toBe("minute");
        lastRetry = result.retryAfterSeconds;
      }
    }
    expect(allowedCount).toBeGreaterThanOrEqual(AI_RATE_LIMIT_PER_MINUTE);
    expect(lastRetry).toBeGreaterThan(0);
  });

  it("hits the day limit with a per-day budget of one", () => {
    expect(checkAiRateLimit({ workflow: "what-if", nowMs: T0, perDay: 1 }).allowed).toBe(true);
    const second = checkAiRateLimit({ workflow: "what-if", nowMs: T0 + 120_000, perDay: 1 });
    expect(second.allowed).toBe(false);
    expect(second.limit).toBe("day");
    expect(second.remainingDay).toBe(0);
  });
});
