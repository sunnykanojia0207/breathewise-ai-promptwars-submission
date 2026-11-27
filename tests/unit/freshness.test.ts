import { describe, expect, it } from "vitest";
import {
  FRESHNESS_POLICY,
  assessFreshness,
  isCurrentFreshness,
  toAgeBucket,
} from "@/domain/freshness";

const OBSERVED = "2026-11-20T08:00:00.000Z";
const HOUR = 60 * 60 * 1000;

function at(offsetMs: number, observedAt: string | null = OBSERVED) {
  return assessFreshness({
    observedAt,
    effectiveAt: new Date(Date.parse(OBSERVED) + offsetMs),
    basis: "test",
  });
}

describe("freshness policy", () => {
  it("keeps the documented thresholds (2 h / 6 h)", () => {
    expect(FRESHNESS_POLICY.freshBelowMs).toBe(2 * HOUR);
    expect(FRESHNESS_POLICY.agingBelowMs).toBe(6 * HOUR);
    expect(FRESHNESS_POLICY.policyVersion).toBe("2026-11-24.1");
  });

  it("classifies a brand-new observation as fresh", () => {
    const result = at(0);
    expect(result.state).toBe("fresh");
    expect(result.ageMs).toBe(0);
    expect(result.reason).toBeNull();
  });

  it("treats one millisecond under two hours as fresh", () => {
    expect(at(2 * HOUR - 1).state).toBe("fresh");
    expect(at(2 * HOUR).state).toBe("aging");
    expect(at(2 * HOUR + 1).state).toBe("aging");
  });

  it("treats exactly six hours as stale, not ageing", () => {
    expect(at(6 * HOUR - 1).state).toBe("aging");
    expect(at(6 * HOUR).state).toBe("stale");
    expect(at(6 * HOUR + 1).state).toBe("stale");
  });

  it("expires the sample exactly at the proposed 24 h bound", () => {
    expect(at(24 * HOUR - 1).state).toBe("stale");
    expect(at(24 * HOUR).state).toBe("expired");
    expect(at(24 * HOUR + 1).state).toBe("expired");
  });

  it("keeps the age of an expired sample so the screen can say how old it is", () => {
    const result = at(31 * HOUR);
    expect(result.state).toBe("expired");
    expect(result.ageMs).toBe(31 * HOUR);
    expect(result.ageBucket).toEqual({ unit: "hours", value: 31 });
  });

  it("parses the observation timestamp without rewriting it", () => {
    expect(at(HOUR).observedAt).toBe(OBSERVED);
  });

  it("records the effective time it was evaluated at", () => {
    expect(at(HOUR).effectiveAt).toBe("2026-11-20T09:00:00.000Z");
  });
});

describe("freshness edge cases", () => {
  it("treats a small future skew as fresh and clamps the age to zero", () => {
    const result = at(-FRESHNESS_POLICY.futureToleranceMs + 1000);
    expect(result.state).toBe("fresh");
    expect(result.ageMs).toBe(0);
  });

  it("rejects an observation far in the future", () => {
    const result = at(-2 * HOUR);
    expect(result.state).toBe("unavailable");
    expect(result.reason).toBe("future_timestamp");
    expect(result.ageMs).toBeNull();
  });

  it("rejects an unparseable observation timestamp", () => {
    const result = at(HOUR, "not-a-date");
    expect(result.state).toBe("unavailable");
    expect(result.reason).toBe("invalid_timestamp");
  });

  it("reports a missing observation as no_observation, not as expired", () => {
    const result = at(HOUR, null);
    expect(result.state).toBe("unavailable");
    expect(result.reason).toBe("no_observation");
  });

  it("reports a provider failure with its typed reason", () => {
    const result = assessFreshness({
      observedAt: null,
      effectiveAt: new Date(OBSERVED),
      basis: "real",
      providerUnavailable: { reason: "provider_unavailable" },
    });
    expect(result.state).toBe("unavailable");
    expect(result.reason).toBe("provider_unavailable");
  });

  it("rejects an invalid effective time instead of guessing", () => {
    const result = assessFreshness({
      observedAt: OBSERVED,
      effectiveAt: new Date("nope"),
      basis: "test",
    });
    expect(result.state).toBe("unavailable");
    expect(result.reason).toBe("invalid_timestamp");
  });
});

describe("age buckets", () => {
  it("uses minutes under an hour, hours under two days, days after that", () => {
    expect(toAgeBucket(59 * 60 * 1000)).toEqual({ unit: "minutes", value: 59 });
    expect(toAgeBucket(HOUR)).toEqual({ unit: "hours", value: 1 });
    expect(toAgeBucket(47 * HOUR)).toEqual({ unit: "hours", value: 47 });
    expect(toAgeBucket(48 * HOUR)).toEqual({ unit: "days", value: 2 });
  });

  it("never returns a negative bucket", () => {
    expect(toAgeBucket(-5000)).toEqual({ unit: "minutes", value: 0 });
  });
});

describe("currency helper", () => {
  it("accepts fresh, ageing and stale as current and nothing else", () => {
    expect(isCurrentFreshness("fresh")).toBe(true);
    expect(isCurrentFreshness("aging")).toBe(true);
    expect(isCurrentFreshness("stale")).toBe(true);
    expect(isCurrentFreshness("expired")).toBe(false);
    expect(isCurrentFreshness("unavailable")).toBe(false);
  });

  it("is deterministic for the same inputs", () => {
    expect(JSON.stringify(at(3 * HOUR))).toBe(JSON.stringify(at(3 * HOUR)));
  });

  it("reports an empty effective time rather than inventing one", () => {
    const result = assessFreshness({
      observedAt: OBSERVED,
      effectiveAt: new Date("nope"),
      basis: "test",
    });
    expect(result.effectiveAt).toBe("");
  });
});
