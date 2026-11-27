import { describe, expect, expectTypeOf, it } from "vitest";
import { GUARD_TO_FAILURE, GUARD_FAILURES } from "@/contracts/errors";
import { IMPACT_DIMENSIONS, whatIfAnswerSchema, type WhatIfAnswer } from "@/contracts/ai/what-if";
import { guardAnswer } from "@/services/ai/guards";
import { whatIfChangedFields, whatIfComparisonSummarySchema } from "@/domain/what-if-briefing";

/**
 * The What-if contract and its guards (Phase 3.9).
 *
 * The schema is unchanged from Phase 3.4 on purpose: it already makes a score, a rank,
 * a winner and a recommendation impossible to express. These tests prove that, prove
 * the new `universal_verdict` observation, and prove the summary contract the route
 * returns cannot smuggle a combined number either.
 */

const CLEAN: WhatIfAnswer = {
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
  evidenceIds: ["journey.departure.b"],
};

const ANSWER_BUNDLE = {
  workflow: "what-if" as const,
  items: [{ id: "journey.departure.b", scope: "journey" }],
};

describe("whatIfAnswerSchema — three dimensions, no ranking field", () => {
  it("accepts exactly three trade-offs", () => {
    expect(whatIfAnswerSchema.safeParse(CLEAN).success).toBe(true);
  });

  it("exposes four fields at the type level and no ranking property", () => {
    expectTypeOf<keyof WhatIfAnswer>().toEqualTypeOf<
      "headline" | "tradeoffs" | "caveat" | "evidenceIds"
    >();
    expectTypeOf<WhatIfAnswer["tradeoffs"][number]["dimension"]>().toEqualTypeOf<
      (typeof IMPACT_DIMENSIONS)[number]
    >();
  });

  it("rejects two, four and zero trade-offs", () => {
    for (const length of [0, 2, 4]) {
      const tradeoffs = Array.from({ length }, (_, index) => ({
        dimension: IMPACT_DIMENSIONS[index % IMPACT_DIMENSIONS.length]!,
        sentence: "A sentence that names one dimension only.",
      }));
      expect(
        whatIfAnswerSchema.safeParse({ ...CLEAN, tradeoffs }).success,
        `length ${length}`,
      ).toBe(false);
    }
  });

  it("rejects every ranking-shaped key", () => {
    for (const extra of [
      { score: 0.8 },
      { ranking: ["walk", "bus"] },
      { winner: "walk" },
      { bestOption: "walk" },
      { recommended: "bus" },
      { better: "walk" },
      { percent: 12 },
      { saving: 40 },
    ]) {
      expect(
        whatIfAnswerSchema.safeParse({ ...CLEAN, ...extra }).success,
        Object.keys(extra)[0],
      ).toBe(false);
    }
  });

  it("rejects a trade-off with an unknown dimension or an extra field", () => {
    const unknownDimension = CLEAN.tradeoffs.map((entry, index) =>
      index === 0 ? { ...entry, dimension: "overall" } : entry,
    );
    expect(whatIfAnswerSchema.safeParse({ ...CLEAN, tradeoffs: unknownDimension }).success).toBe(
      false,
    );
    const extraField = CLEAN.tradeoffs.map((entry, index) =>
      index === 0 ? { ...entry, weight: 3 } : entry,
    );
    expect(whatIfAnswerSchema.safeParse({ ...CLEAN, tradeoffs: extraField }).success).toBe(false);
  });
});

describe("guardAnswer — what-if dimensions and universal verdicts", () => {
  it("accepts the clean answer", () => {
    const result = guardAnswer(ANSWER_BUNDLE, CLEAN);
    expect(result.ok).toBe(true);
  });

  it("rejects a duplicate dimension set as schema_invalid", () => {
    const duplicate = {
      ...CLEAN,
      tradeoffs: [
        { dimension: "exposure", sentence: "Exposure is the journey-level category." },
        { dimension: "exposure", sentence: "The fare is the one you entered." },
        { dimension: "cost", sentence: "Cost is only the fares you typed." },
      ],
    };
    const result = guardAnswer(ANSWER_BUNDLE, duplicate);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.failures).toContain("schema_invalid");
  });

  it("rejects a universal verdict with the dedicated code", () => {
    const verdict = { ...CLEAN, headline: "The later start is simply the better choice." };
    const result = guardAnswer(ANSWER_BUNDLE, verdict);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.failures).toContain("universal_verdict");
      expect(result.failures).not.toContain("schema_invalid");
    }
  });

  it("maps universal_verdict to AI_INVALID_OUTPUT and lists it in the vocabulary", () => {
    expect(GUARD_FAILURES).toContain("universal_verdict");
    expect(GUARD_TO_FAILURE.universal_verdict).toBe("AI_INVALID_OUTPUT");
  });

  it("still rejects a number the bundle does not carry", () => {
    const numeric = {
      ...CLEAN,
      tradeoffs: CLEAN.tradeoffs.map((entry, index) =>
        index === 0
          ? { ...entry, sentence: "The concentration is 71 µg/m³ at the later hour." }
          : entry,
      ),
    };
    const result = guardAnswer(ANSWER_BUNDLE, numeric);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.failures).toContain("numeric_not_in_bundle");
  });
});

describe("whatIfChangedFields — only the four contract fields", () => {
  const base = {
    distanceKm: 4.2,
    departureAt: "2026-11-20T14:30:00+05:30",
    modes: ["walk", "bus"] as ("walk" | "bus")[],
    minutes: 30,
    fares: { bus: 20 },
  };

  it("reports nothing for identical inputs, including a reordered mode list", () => {
    expect(whatIfChangedFields(base, { ...base, modes: ["bus", "walk"] })).toEqual([]);
  });

  it("reports each field once, in contract order", () => {
    const changed = whatIfChangedFields(base, {
      ...base,
      departureAt: "2026-11-20T17:00:00+05:30",
      modes: ["walk", "bus", "metro"],
      fares: { bus: 25 },
      minutes: 45,
    });
    expect(changed).toEqual(["departureAt", "modes", "fares", "minutes"]);
  });

  it("treats an absent fare key and an absent duration as real differences", () => {
    expect(whatIfChangedFields(base, { ...base, fares: {} })).toEqual(["fares"]);
    expect(whatIfChangedFields(base, { ...base, minutes: undefined })).toEqual(["minutes"]);
  });

  it("does not call a distance change a field change (OD-3.25 handles that)", () => {
    expect(whatIfChangedFields(base, { ...base, distanceKm: 9 })).toEqual([]);
  });
});

describe("whatIfComparisonSummarySchema", () => {
  const present = {
    state: "present" as const,
    bandNameKey: "satisfactory" as const,
    bandOrdinal: 2,
    anchorValue: 58,
    anchorUnit: "µg/m³" as const,
    anchorLocalTime: "14:30",
    minutesFromDeparture: 15,
  };

  const summary = {
    sameDistance: true,
    changed: ["departureAt" as const],
    previous: {
      departureLocalDate: "2026-11-20",
      departureLocalTime: "14:30",
      minutes: 30,
      exposure: present,
      emissions: { state: "unavailable" as const, reason: "no_verified_factor" as const },
      costs: [{ mode: "bus" as const, state: "provided" as const, amountInr: 20 }],
    },
    current: {
      departureLocalDate: "2026-11-20",
      departureLocalTime: "17:00",
      minutes: null,
      exposure: { state: "absent" as const, reason: "outside_forecast_coverage" as const },
      emissions: { state: "unavailable" as const, reason: "no_verified_factor" as const },
      costs: [{ mode: "bus" as const, state: "not-modelled" as const }],
    },
    forecast: {
      effectiveAt: "2026-11-20T09:00:00.000Z",
      interval: "1 h mean",
      isDemo: true,
      fixtureId: "mumbai-synthetic-2026-11-20T09Z",
    },
  };

  it("accepts a summary with an absent exposure and an unmodelled cost", () => {
    expect(whatIfComparisonSummarySchema.safeParse(summary).success).toBe(true);
  });

  it("requires the emissions reason to be the one verified absence", () => {
    const wrong = {
      ...summary,
      current: { ...summary.current, emissions: { state: "unavailable", reason: "no_data" } },
    };
    expect(whatIfComparisonSummarySchema.safeParse(wrong).success).toBe(false);
  });

  it("rejects a combined score, a winner or a saving anywhere", () => {
    for (const extra of [{ score: 0.4 }, { winner: "bus" }, { savingInr: 10 }]) {
      expect(whatIfComparisonSummarySchema.safeParse({ ...summary, ...extra }).success).toBe(false);
    }
  });
});
