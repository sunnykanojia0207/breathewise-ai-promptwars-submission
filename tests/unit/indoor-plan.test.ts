import { describe, expect, it } from "vitest";
import { INDOOR_TIERS, type IndoorInput, type IndoorTier } from "@/contracts/indoor";
import { buildIndoorPlan, planActionIds } from "@/domain/indoor";
import { DICTIONARIES, LOCALES, type MessageKey } from "@/lib/i18n";

const KITCHEN = ["yes", "sometimes", "no"] as const;
const HVAC = ["yes", "no", "not-sure"] as const;
const SOURCES = [["incense"], ["candles"], ["mosquito-coils"], ["wood-coal"], ["none"]] as const;
const SENSITIVE = ["yes", "no", "prefer-not-to-say"] as const;

function input(overrides: Partial<IndoorInput> = {}): IndoorInput {
  return {
    kitchenExhaust: "sometimes",
    hasPurifier: false,
    indoorSources: ["incense"],
    sensitiveMember: "no",
    hvac: "not-sure",
    ...overrides,
  };
}

/** Every household shape the Indoors form can produce: 3 × 2 × 5 × 3 × 3 = 270. */
function allInputs(): IndoorInput[] {
  const inputs: IndoorInput[] = [];
  for (const kitchenExhaust of KITCHEN) {
    for (const hasPurifier of [false, true]) {
      for (const indoorSources of SOURCES) {
        for (const sensitiveMember of SENSITIVE) {
          for (const hvac of HVAC) {
            inputs.push(
              input({
                kitchenExhaust,
                hasPurifier,
                indoorSources: [...indoorSources],
                sensitiveMember,
                hvac,
              }),
            );
          }
        }
      }
    }
  }
  return inputs;
}

const tierSequence = (plan: ReturnType<typeof buildIndoorPlan>): IndoorTier[] =>
  plan.groups.map((group) => group.tier);

const flat = (plan: ReturnType<typeof buildIndoorPlan>) =>
  plan.groups.flatMap((group) => group.actions);

describe("indoor plan — tier ordering", () => {
  it("always lists free before low-cost before equipment", () => {
    for (const candidate of allInputs()) {
      const tiers = tierSequence(buildIndoorPlan(candidate));
      expect(tiers).toEqual(INDOOR_TIERS.filter((tier) => tiers.includes(tier)));
    }
  });

  it("keeps tier ranks monotonically non-decreasing", () => {
    for (const candidate of allInputs()) {
      const rank = flat(buildIndoorPlan(candidate)).map((action) =>
        INDOOR_TIERS.indexOf(action.tier),
      );
      expect(rank).toEqual([...rank].sort((a, b) => a - b));
    }
  });

  it("always carries at least one free action and the no-sensor notice", () => {
    for (const candidate of allInputs()) {
      const plan = buildIndoorPlan(candidate);
      expect(plan.groups[0]?.tier).toBe("free");
      expect(plan.noticeCodes).toEqual(["no-indoor-sensor"]);
    }
  });

  it("counts exactly the actions it shows", () => {
    for (const candidate of allInputs()) {
      const plan = buildIndoorPlan(candidate);
      expect(plan.actionCount).toBe(flat(plan).length);
      expect(planActionIds(plan)).toHaveLength(plan.actionCount);
    }
  });
});

describe("indoor plan — kitchen exhaust eligibility", () => {
  it("never tells a home without an exhaust to run one", () => {
    for (const hvac of HVAC) {
      const plan = buildIndoorPlan(input({ kitchenExhaust: "no", hvac }));
      expect(planActionIds(plan)).not.toContain("free/exhaust-every-cook");
    }
  });

  it("offers the cook-time action when an exhaust exists", () => {
    for (const kitchenExhaust of ["yes", "sometimes"] as const) {
      const plan = buildIndoorPlan(input({ kitchenExhaust }));
      const cook = flat(plan).find((action) => action.id === "free/exhaust-every-cook");
      expect(cook).toBeDefined();
      expect(cook?.whyKey).toBe("indoors.action.exhaustEveryCook.why");
    }
  });

  it("offers no grille maintenance where there is no grille", () => {
    const plan = buildIndoorPlan(input({ kitchenExhaust: "no" }));
    expect(planActionIds(plan)).not.toContain("low-cost/clean-exhaust-grille");
  });

  it("offers grille maintenance when an exhaust exists", () => {
    for (const kitchenExhaust of ["yes", "sometimes"] as const) {
      expect(planActionIds(buildIndoorPlan(input({ kitchenExhaust })))).toContain(
        "low-cost/clean-exhaust-grille",
      );
    }
  });

  it("suggests fitting a vented exhaust only when none exists", () => {
    const without = buildIndoorPlan(input({ kitchenExhaust: "no" }));
    expect(planActionIds(without)).toContain("equipment/outdoor-vented-exhaust");

    for (const kitchenExhaust of ["yes", "sometimes"] as const) {
      expect(planActionIds(buildIndoorPlan(input({ kitchenExhaust })))).not.toContain(
        "equipment/outdoor-vented-exhaust",
      );
    }
  });

  it("explains the missing exhaust on the row that suggests fitting one", () => {
    const plan = buildIndoorPlan(input({ kitchenExhaust: "no" }));
    const fitted = flat(plan).find((action) => action.id === "equipment/outdoor-vented-exhaust");
    expect(fitted?.whyKey).toBe("indoors.why.noExhaust");
    expect(plan.groups.at(-1)?.actions[0]?.id).toBe("equipment/outdoor-vented-exhaust");
  });
});

describe("indoor plan — HVAC filter eligibility", () => {
  it("shows the filter action only when a compatible system is confirmed", () => {
    expect(planActionIds(buildIndoorPlan(input({ hvac: "yes" })))).toContain(
      "low-cost/hvac-filter",
    );
    for (const hvac of ["no", "not-sure"] as const) {
      expect(planActionIds(buildIndoorPlan(input({ hvac })))).not.toContain("low-cost/hvac-filter");
    }
  });

  it("treats a missing answer exactly like 'not-sure'", () => {
    const withoutHvac: IndoorInput = { ...input() };
    Reflect.deleteProperty(withoutHvac, "hvac");
    expect(buildIndoorPlan(withoutHvac)).toEqual(buildIndoorPlan(input({ hvac: "not-sure" })));
  });

  it("never shows the filter action to a home with no compatible system", () => {
    for (const candidate of allInputs()) {
      if (candidate.hvac === "yes") continue;
      expect(planActionIds(buildIndoorPlan(candidate))).not.toContain("low-cost/hvac-filter");
    }
  });
});

describe("indoor plan — burning source eligibility", () => {
  it("removes burning actions for a home that burns nothing indoors", () => {
    const none = planActionIds(buildIndoorPlan(input({ indoorSources: ["none"] })));
    expect(none).not.toContain("free/reduce-indoor-burning");
    expect(none).not.toContain("free/keep-smoke-away-from-sleeper");
    expect(none).toContain("free/exhaust-every-cook");
  });

  it("keeps burning actions for every real indoor source", () => {
    for (const indoorSources of [
      ["incense"],
      ["candles"],
      ["mosquito-coils"],
      ["wood-coal"],
    ] as const) {
      const ids = planActionIds(buildIndoorPlan(input({ indoorSources: [...indoorSources] })));
      expect(ids).toContain("free/reduce-indoor-burning");
      expect(ids).toContain("free/keep-smoke-away-from-sleeper");
    }
  });

  it("uses the solid-fuel explanation when wood or coal is burned", () => {
    const plan = buildIndoorPlan(input({ indoorSources: ["wood-coal"] }));
    expect(flat(plan).find((action) => action.id === "free/reduce-indoor-burning")?.whyKey).toBe(
      "indoors.why.solidFuel",
    );
  });

  it("keeps smoking advice separate from general indoor burning", () => {
    const plan = buildIndoorPlan(input({ indoorSources: ["none"] }));
    expect(planActionIds(plan)).toContain("free/smoke-outdoors");
  });
});

describe("indoor plan — purifier ownership", () => {
  it("does not recommend buying a purifier to a household that has one", () => {
    const owned = planActionIds(buildIndoorPlan(input({ hasPurifier: true })));
    const missing = planActionIds(buildIndoorPlan(input({ hasPurifier: false })));

    expect(owned).not.toContain("equipment/portable-air-cleaner");
    expect(owned).toContain("low-cost/replace-cleaner-filter");
    expect(missing).toContain("equipment/portable-air-cleaner");
    expect(missing).not.toContain("low-cost/replace-cleaner-filter");
  });

  it("explains purifier maintenance when a purifier exists", () => {
    const plan = buildIndoorPlan(input({ hasPurifier: true }));
    expect(
      flat(plan).find((action) => action.id === "low-cost/replace-cleaner-filter")?.whyKey,
    ).toBe("indoors.why.purifierPresent");
  });
});

describe("indoor plan — a sensitive member reorders, never edits", () => {
  it("never changes the action set across all three answers", () => {
    for (const candidate of allInputs()) {
      const yes = planActionIds(buildIndoorPlan({ ...candidate, sensitiveMember: "yes" })).sort();
      const no = planActionIds(buildIndoorPlan({ ...candidate, sensitiveMember: "no" })).sort();
      const prefer = planActionIds(
        buildIndoorPlan({ ...candidate, sensitiveMember: "prefer-not-to-say" }),
      ).sort();
      expect(yes).toEqual(no);
      expect(prefer).toEqual(no);
    }
  });

  it("promotes the sleeper row to the top of free when it applies", () => {
    const plan = buildIndoorPlan(input({ indoorSources: ["incense"], sensitiveMember: "yes" }));
    expect(plan.groups[0]?.actions[0]?.id).toBe("free/keep-smoke-away-from-sleeper");
    expect(plan.groups[0]?.actions[0]?.whyKey).toBe("indoors.why.sensitiveSleeper");
  });

  it("changes nothing at all when no burning source makes that row apply", () => {
    const yes = buildIndoorPlan(input({ indoorSources: ["none"], sensitiveMember: "yes" }));
    const no = buildIndoorPlan(input({ indoorSources: ["none"], sensitiveMember: "no" }));
    expect(yes).toEqual(no);
  });

  it("treats 'prefer-not-to-say' exactly like 'no'", () => {
    for (const candidate of allInputs()) {
      expect(buildIndoorPlan({ ...candidate, sensitiveMember: "prefer-not-to-say" })).toEqual(
        buildIndoorPlan({ ...candidate, sensitiveMember: "no" }),
      );
    }
  });

  it("keeps the sensitive explanation a precaution, not a medical claim", () => {
    for (const locale of LOCALES) {
      const copy = DICTIONARIES[locale]["indoors.why.sensitiveSleeper"].toLowerCase();
      expect(copy).not.toMatch(/diagnos|treat|prevent|cure|safe for|guarantee/);
      expect(copy).toMatch(/precaution|एहतियात/);
    }
  });
});

describe("indoor plan — promotion can never surface an inapplicable action", () => {
  it("only ever moves a row that is already in the plan", () => {
    for (const candidate of allInputs()) {
      const plan = buildIndoorPlan(candidate);
      const shown = new Set(planActionIds(plan));
      for (const group of plan.groups) {
        for (const action of group.actions) expect(shown.has(action.id)).toBe(true);
      }
      // every promoted row is still an action of its own tier group
      for (const group of plan.groups) {
        for (const action of group.actions) expect(action.tier).toBe(group.tier);
      }
    }
  });

  it("keeps the grille and cook actions out when no exhaust exists, even with a sensitive member", () => {
    const plan = buildIndoorPlan(
      input({ kitchenExhaust: "no", indoorSources: ["incense"], sensitiveMember: "yes" }),
    );
    const ids = planActionIds(plan);
    expect(ids).not.toContain("free/exhaust-every-cook");
    expect(ids).not.toContain("low-cost/clean-exhaust-grille");
  });
});

describe("indoor plan — determinism and honesty", () => {
  it("returns identical output for identical input", () => {
    const candidate = input({ indoorSources: ["incense", "wood-coal"], hasPurifier: true });
    expect(buildIndoorPlan(candidate)).toEqual(buildIndoorPlan(candidate));
    expect(JSON.stringify(buildIndoorPlan(candidate))).toBe(
      JSON.stringify(buildIndoorPlan(candidate)),
    );
  });

  it("does not depend on the order of the source answers", () => {
    expect(buildIndoorPlan(input({ indoorSources: ["incense", "wood-coal"] }))).toEqual(
      buildIndoorPlan(input({ indoorSources: ["wood-coal", "incense"] })),
    );
  });

  it("gives every action a unique, indoor-scoped evidence id derived from its own id", () => {
    const plan = buildIndoorPlan(input({ indoorSources: ["incense", "candles"] }));
    const actions = flat(plan);
    const evidenceIds = actions.map((action) => action.evidenceId);

    expect(new Set(evidenceIds).size).toBe(evidenceIds.length);
    for (const action of actions) {
      expect(action.evidenceId).toBe(`indoor.${action.id.replace("/", "-")}`);
    }
  });

  it("keeps every why and title key translatable in both languages", () => {
    for (const locale of LOCALES) {
      for (const candidate of allInputs()) {
        for (const action of flat(buildIndoorPlan(candidate))) {
          expect(DICTIONARIES[locale][action.whyKey as MessageKey]).toBeTruthy();
          expect(DICTIONARIES[locale][action.titleKey as MessageKey]).toBeTruthy();
        }
      }
    }
  });

  it("carries no concentration, percentage or effect size", () => {
    for (const candidate of allInputs()) {
      expect(JSON.stringify(buildIndoorPlan(candidate))).not.toMatch(
        /µg|percent|%|effect|saving|effica|clears/i,
      );
    }
  });

  it("carries a duration only on the timed ventilation action", () => {
    for (const action of flat(buildIndoorPlan(input()))) {
      if (action.id === "free/air-out-when-cleaner") expect(action.minutes).toBe(15);
      else expect(action.minutes).toBeNull();
    }
  });

  it("rejects invalid household input instead of guessing", () => {
    expect(() => buildIndoorPlan({ ...input(), indoorSources: ["none", "incense"] })).toThrow();
    expect(() =>
      buildIndoorPlan({ ...input(), kitchenExhaust: "maybe" as unknown as "no" }),
    ).toThrow();
    expect(() => buildIndoorPlan({ ...input(), hvac: "probably" as unknown as "yes" })).toThrow();
  });
});
