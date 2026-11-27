import { describe, expect, it } from "vitest";
import {
  householdSchema,
  parseHousehold,
  parseProfile,
  profileSchema,
  type Household,
} from "@/contracts/household";
import {
  deriveHouseholdSignals,
  HOUSEHOLD_QUESTION_COUNT,
  toPlanHouseholdContext,
} from "@/domain/household";
import { derivePlan, type ForecastPoint, type PlanHouseholdContext } from "@/domain/plan";

const STAMP = "2026-11-24T06:30:00.000Z";

const BASE: Household = {
  v: 1,
  savedAt: STAMP,
  kitchenExhaust: "yes",
  hasPurifier: false,
  indoorSources: ["none"],
};

const FORECAST: ForecastPoint[] = [
  { at: "2026-11-20T09:00:00.000Z", value: 58 },
  { at: "2026-11-20T12:00:00.000Z", value: 64 },
  { at: "2026-11-20T15:00:00.000Z", value: 71 },
  { at: "2026-11-20T18:00:00.000Z", value: 66 },
  { at: "2026-11-20T21:00:00.000Z", value: 54 },
  { at: "2026-11-21T00:00:00.000Z", value: 47 },
];

function planWith(household: PlanHouseholdContext | null) {
  return derivePlan({
    forecast: FORECAST,
    unit: "µg/m³",
    isSynthetic: true,
    household,
  });
}

const NEUTRAL: PlanHouseholdContext = {
  sensitiveMember: false,
  indoorCombustion: false,
  hasPurifier: false,
  kitchenExhaust: "yes",
  focus: "outdoor",
};

describe("household contract", () => {
  it("accepts the documented closed shape", () => {
    expect(householdSchema.safeParse(BASE).success).toBe(true);
    expect(parseHousehold(BASE)?.indoorSources).toEqual(["none"]);
  });

  it("rejects free text and unknown keys (no place for a name or an address)", () => {
    expect(householdSchema.safeParse({ ...BASE, name: "Asha" }).success).toBe(false);
    expect(householdSchema.safeParse({ ...BASE, note: "near the highway" }).success).toBe(false);
    expect(householdSchema.safeParse({ ...BASE, hasYoungChildren: true }).success).toBe(false);
  });

  it("rejects a version it does not understand", () => {
    expect(householdSchema.safeParse({ ...BASE, v: 2 }).success).toBe(false);
    expect(parseHousehold({ ...BASE, v: 2 })).toBeNull();
  });

  it("rejects an invalid savedAt", () => {
    expect(householdSchema.safeParse({ ...BASE, savedAt: "yesterday" }).success).toBe(false);
  });

  it('keeps "none" exclusive and refuses duplicates', () => {
    expect(householdSchema.safeParse({ ...BASE, indoorSources: ["none", "incense"] }).success).toBe(
      false,
    );
    expect(
      householdSchema.safeParse({ ...BASE, indoorSources: ["incense", "incense"] }).success,
    ).toBe(false);
    expect(householdSchema.safeParse({ ...BASE, indoorSources: [] }).success).toBe(false);
    expect(
      householdSchema.safeParse({ ...BASE, indoorSources: ["incense", "wood-coal"] }).success,
    ).toBe(true);
  });

  it("accepts every sensitivity answer including prefer-not-to-say", () => {
    for (const sensitiveMember of ["yes", "no", "prefer-not-to-say"] as const) {
      expect(householdSchema.safeParse({ ...BASE, sensitiveMember }).success).toBe(true);
    }
  });

  it("discards the pre-2.3 numeric-key profile instead of migrating it", () => {
    expect(parseProfile({ 0: "mumbai", 1: "outdoor", 2: "walk" })).toBeNull();
    expect(parseHousehold({ 0: "mumbai" })).toBeNull();
  });

  it("accepts the versioned preference shape", () => {
    expect(
      profileSchema.safeParse({ v: 1, savedAt: STAMP, area: "thane", focus: "cost", travel: "bus" })
        .success,
    ).toBe(true);
    expect(profileSchema.safeParse({ v: 1, savedAt: STAMP, area: "pune" }).success).toBe(false);
  });
});

describe("household signals", () => {
  it("returns null when nothing is stored", () => {
    expect(deriveHouseholdSignals(null)).toBeNull();
  });

  it("counts answers out of four and never turns prefer-not-to-say into no", () => {
    const signals = deriveHouseholdSignals({
      ...BASE,
      sensitiveMember: "prefer-not-to-say",
    });
    expect(signals?.answered).toBe(4);
    expect(signals?.total).toBe(HOUSEHOLD_QUESTION_COUNT);
    expect(signals?.sensitivityStated).toBe(false);
    expect(signals?.sensitiveMember).toBe(false);

    const statedNo = deriveHouseholdSignals({ ...BASE, sensitiveMember: "no" });
    expect(statedNo?.answered).toBe(4);
    expect(statedNo?.sensitivityStated).toBe(true);
    expect(statedNo?.sensitiveMember).toBe(false);
  });

  it("derives combustion from any real source", () => {
    expect(deriveHouseholdSignals(BASE as Household)?.indoorCombustion).toBe(false);
    expect(
      deriveHouseholdSignals({ ...BASE, indoorSources: ["incense"] } as Household)
        ?.indoorCombustion,
    ).toBe(true);
  });

  it("builds the plan context with the stored focus and a coarse fallback", () => {
    expect(toPlanHouseholdContext(null, null)).toBeNull();
    expect(toPlanHouseholdContext(BASE as Household, null)?.focus).toBe("outdoor");
    expect(
      toPlanHouseholdContext(BASE as Household, {
        v: 1,
        savedAt: STAMP,
        area: "mumbai",
        focus: "indoor",
        travel: "walk",
      })?.focus,
    ).toBe("indoor");
  });
});

describe("rule-based personalisation", () => {
  it("produces the Phase 2.1 plan unchanged when nothing is answered", () => {
    const baseline = planWith(null);
    expect(baseline.map((item) => item.ruleId)).toEqual([
      "shift_outdoor_to_cleanest_window",
      "ventilate_before_peak",
      "hold_outdoor_time_during_peak",
    ]);
    expect(baseline.every((item) => item.householdReason === null)).toBe(true);
  });

  it("is identical for a household where nothing applies", () => {
    const baseline = planWith(null);
    const neutral = planWith(NEUTRAL);
    expect(neutral.map((item) => item.ruleId)).toEqual(baseline.map((item) => item.ruleId));
    expect(neutral.every((item) => item.householdReason === null)).toBe(true);
  });

  it("never changes an evidence value, only the rule and the reason", () => {
    const baseline = planWith(null);
    const personalised = planWith({
      ...NEUTRAL,
      sensitiveMember: true,
      indoorCombustion: true,
      hasPurifier: true,
      kitchenExhaust: "no",
      focus: "indoor",
    });
    expect(personalised.map((item) => item.evidence)).toEqual(
      baseline.map((item) => item.evidence),
    );
    expect(personalised.map((item) => item.confidence)).toEqual(
      baseline.map((item) => item.confidence),
    );
  });

  it("puts a sensitive member's outdoor time in the cleanest window", () => {
    const plan = planWith({ ...NEUTRAL, sensitiveMember: true });
    expect(plan[0]?.ruleId).toBe("protect_sensitive_member_window");
    expect(plan[0]?.householdReason).toBe("sensitive_member");
    expect(plan[2]?.ruleId).toBe("hold_outdoor_time_during_peak");
  });

  it("closes windows before the peak when something burns indoors", () => {
    const plan = planWith({ ...NEUTRAL, indoorCombustion: true });
    expect(plan[2]?.ruleId).toBe("close_windows_during_peak");
    expect(plan[2]?.householdReason).toBe("indoor_combustion");
    expect(plan[1]?.householdReason).toBe("indoor_combustion");
    expect(plan[2]?.limitationCodes).toContain("hourly_mean_hides_peaks");
  });

  it("explains the ventilation item with the kitchen fan when it is not used every time", () => {
    expect(planWith({ ...NEUTRAL, kitchenExhaust: "sometimes" })[1]?.householdReason).toBe(
      "kitchen_exhaust",
    );
    expect(planWith({ ...NEUTRAL, kitchenExhaust: "no" })[1]?.householdReason).toBe(
      "kitchen_exhaust",
    );
    expect(planWith(NEUTRAL)[1]?.householdReason).toBeNull();
  });

  it("prefers the evening indoor action when the focus is indoor air", () => {
    const plan = planWith({ ...NEUTRAL, focus: "indoor" });
    expect(plan[2]?.ruleId).toBe("close_windows_during_peak");
    expect(plan[2]?.householdReason).toBeNull();
  });

  it("mentions an existing purifier instead of implying a purchase", () => {
    const plan = planWith({ ...NEUTRAL, hasPurifier: true });
    expect(plan[2]?.ruleId).toBe("hold_outdoor_time_during_peak");
    expect(plan[2]?.householdReason).toBe("purifier");
  });

  it("keeps the cost focus on free actions", () => {
    const plan = planWith({ ...NEUTRAL, focus: "cost" });
    expect(plan.map((item) => item.ruleId)).toEqual([
      "shift_outdoor_to_cleanest_window",
      "ventilate_before_peak",
      "hold_outdoor_time_during_peak",
    ]);
  });

  it("is deterministic for the same household", () => {
    const context: PlanHouseholdContext = { ...NEUTRAL, sensitiveMember: true, focus: "indoor" };
    expect(planWith(context)).toEqual(planWith(context));
  });

  it("still returns nothing for a forecast that is too short", () => {
    const plan = derivePlan({
      forecast: FORECAST.slice(0, 2),
      unit: "µg/m³",
      isSynthetic: true,
      household: NEUTRAL,
    });
    expect(plan).toEqual([]);
  });
});
