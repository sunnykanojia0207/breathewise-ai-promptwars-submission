import { describe, expect, it } from "vitest";
import {
  ACH_MAX,
  ACH_MIN,
  DEFAULT_ACH,
  INDOOR_ACTION_IDS,
  INDOOR_HVAC,
  INDOOR_NOTICE_CODES,
  INDOOR_SOURCE_IDS,
  INDOOR_TIERS,
  ROOM_MAX_M,
  ROOM_MIN_M,
  SIZING_FORMULA,
  SIZING_LIMITATION_CODES,
  indoorInputSchema,
  indoorPlanSchema,
  indoorReferenceSchema,
  purifierSizingInputSchema,
  purifierSizingSchema,
  roomSchema,
} from "@/contracts/indoor";
import { DICTIONARIES, LOCALES } from "@/lib/i18n";
import { isAbsent, isPresent, type EvidenceValue } from "@/domain/evidence";
import { SAMPLE_ABSENT_MODEL, SAMPLE_PRESENT } from "@/features/methodology/sample-evidence";
import referenceJson from "../../data/reference/indoor-actions.json";

const validInput = {
  kitchenExhaust: "sometimes" as const,
  hasPurifier: false,
  indoorSources: ["incense"] as const,
  sensitiveMember: "no" as const,
};

describe("indoor contract — room dimensions", () => {
  const room = { lengthM: 4, widthM: 3, heightM: 2.8 };

  it("accepts a normal room and copies exact values", () => {
    expect(roomSchema.parse(room)).toEqual(room);
  });

  it("accepts the documented boundaries (0.5 m and 20 m)", () => {
    expect(roomSchema.safeParse({ ...room, lengthM: ROOM_MIN_M }).success).toBe(true);
    expect(roomSchema.safeParse({ ...room, heightM: ROOM_MAX_M }).success).toBe(true);
  });

  it("rejects a dimension below 0.5 m or above 20 m", () => {
    expect(roomSchema.safeParse({ ...room, lengthM: 0.49 }).success).toBe(false);
    expect(roomSchema.safeParse({ ...room, widthM: 20.01 }).success).toBe(false);
  });

  it("rejects zero, negative, NaN and infinite dimensions", () => {
    for (const value of [0, -3, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(roomSchema.safeParse({ ...room, heightM: value }).success).toBe(false);
    }
  });

  it("rejects a partial room or a non-numeric dimension", () => {
    expect(roomSchema.safeParse({ lengthM: 4, widthM: 3 }).success).toBe(false);
    expect(roomSchema.safeParse({ ...room, lengthM: "4" }).success).toBe(false);
  });

  it("rejects unknown room fields", () => {
    expect(roomSchema.safeParse({ ...room, floor: 2 }).success).toBe(false);
  });
});

describe("indoor contract — household input", () => {
  it("accepts the documented household answers", () => {
    expect(indoorInputSchema.parse(validInput)).toEqual(validInput);
  });

  it("accepts 'none' alone and 'prefer-not-to-say'", () => {
    expect(indoorInputSchema.safeParse({ ...validInput, indoorSources: ["none"] }).success).toBe(
      true,
    );
    expect(
      indoorInputSchema.safeParse({ ...validInput, sensitiveMember: "prefer-not-to-say" }).success,
    ).toBe(true);
  });

  it("rejects 'none' combined with a real source", () => {
    expect(
      indoorInputSchema.safeParse({ ...validInput, indoorSources: ["none", "incense"] }).success,
    ).toBe(false);
  });

  it("rejects duplicate sources, unknown sources and an empty list", () => {
    expect(
      indoorInputSchema.safeParse({ ...validInput, indoorSources: ["incense", "incense"] }).success,
    ).toBe(false);
    expect(indoorInputSchema.safeParse({ ...validInput, indoorSources: ["bonfire"] }).success).toBe(
      false,
    );
    expect(indoorInputSchema.safeParse({ ...validInput, indoorSources: [] }).success).toBe(false);
  });

  it("rejects an unknown exhaust answer and unknown fields", () => {
    expect(indoorInputSchema.safeParse({ ...validInput, kitchenExhaust: "maybe" }).success).toBe(
      false,
    );
    expect(indoorInputSchema.safeParse({ ...validInput, room: { lengthM: 4 } }).success).toBe(
      false,
    );
  });

  it("accepts the three HVAC eligibility answers and nothing else", () => {
    for (const hvac of INDOOR_HVAC) {
      expect(indoorInputSchema.safeParse({ ...validInput, hvac }).success).toBe(true);
    }
    expect(indoorInputSchema.safeParse({ ...validInput, hvac: "maybe" }).success).toBe(false);
  });

  it("treats a missing HVAC answer as unknown, not as yes or no", () => {
    expect(indoorInputSchema.parse(validInput)).not.toHaveProperty("hvac");
  });
});

describe("indoor contract — sizing input", () => {
  const room = { lengthM: 4, widthM: 3, heightM: 2.8 };

  it("accepts room alone, room with ACH, and neither", () => {
    expect(purifierSizingInputSchema.safeParse({ room }).success).toBe(true);
    expect(purifierSizingInputSchema.safeParse({ room, ach: 6 }).success).toBe(true);
    expect(purifierSizingInputSchema.safeParse({}).success).toBe(true);
  });

  it("leaves ACH range to the documented clamp instead of rejecting it", () => {
    expect(purifierSizingInputSchema.safeParse({ room, ach: ACH_MIN }).success).toBe(true);
    expect(purifierSizingInputSchema.safeParse({ room, ach: ACH_MAX }).success).toBe(true);
    expect(purifierSizingInputSchema.safeParse({ room, ach: 0 }).success).toBe(true);
    expect(purifierSizingInputSchema.safeParse({ room, ach: 0.4 }).success).toBe(true);
    expect(purifierSizingInputSchema.safeParse({ room, ach: 12.5 }).success).toBe(true);
    expect(purifierSizingInputSchema.safeParse({ room, ach: 99 }).success).toBe(true);
  });

  it("rejects a non-numeric ACH and a partial room", () => {
    expect(purifierSizingInputSchema.safeParse({ room, ach: "6" }).success).toBe(false);
    expect(purifierSizingInputSchema.safeParse({ room: { lengthM: 4 } }).success).toBe(false);
    expect(purifierSizingInputSchema.safeParse({ room, ach: Number.NaN }).success).toBe(false);
  });

  it("rejects unknown sizing fields", () => {
    expect(purifierSizingInputSchema.safeParse({ room, cadr: 200 }).success).toBe(false);
  });
});

describe("indoor contract — plan and sizing output", () => {
  const action = {
    id: "free/exhaust-every-cook",
    tier: "free",
    titleKey: "indoors.action.exhaustEveryCook.title",
    whyKey: "indoors.action.exhaustEveryCook.why",
    effort: "low",
    minutes: null,
    sourceId: "epa-iaq-strategies",
    evidenceId: "indoor.free-exhaust-every-cook",
  };
  const plan = {
    groups: [{ tier: "free", actions: [action] }],
    noticeCodes: ["no-indoor-sensor"],
    actionCount: 1,
  };

  it("accepts a well-formed plan", () => {
    expect(indoorPlanSchema.safeParse(plan).success).toBe(true);
  });

  it("rejects an action id outside the closed vocabulary", () => {
    expect(
      indoorPlanSchema.safeParse({
        ...plan,
        groups: [{ tier: "free", actions: [{ ...action, id: "free/open-a-window" }] }],
      }).success,
    ).toBe(false);
  });

  it("rejects an effectiveness field, a percentage or a free-text claim", () => {
    for (const extra of [
      { effectPercent: 30 },
      { effectiveness: "high" },
      { claim: "clears smoke" },
    ]) {
      expect(
        indoorPlanSchema.safeParse({
          ...plan,
          groups: [{ tier: "free", actions: [{ ...action, ...extra }] }],
        }).success,
      ).toBe(false);
    }
  });

  it("rejects a plan with no notice, no actions, a bad tier or a wrong count", () => {
    expect(indoorPlanSchema.safeParse({ ...plan, noticeCodes: [] }).success).toBe(false);
    expect(indoorPlanSchema.safeParse({ ...plan, groups: [] }).success).toBe(false);
    expect(
      indoorPlanSchema.safeParse({ ...plan, groups: [{ tier: "premium", actions: [action] }] })
        .success,
    ).toBe(false);
    expect(indoorPlanSchema.safeParse({ ...plan, actionCount: 0 }).success).toBe(false);
  });

  it("rejects an action whose id names a different tier", () => {
    expect(
      indoorPlanSchema.safeParse({
        ...plan,
        groups: [{ tier: "free", actions: [{ ...action, tier: "equipment" }] }],
      }).success,
    ).toBe(false);
    expect(
      indoorPlanSchema.safeParse({
        ...plan,
        groups: [
          {
            tier: "free",
            actions: [{ ...action, id: "equipment/portable-air-cleaner" }],
          },
        ],
      }).success,
    ).toBe(false);
  });

  it("rejects a repeated action and a repeated tier group", () => {
    expect(
      indoorPlanSchema.safeParse({
        ...plan,
        actionCount: 2,
        groups: [{ tier: "free", actions: [action, action] }],
      }).success,
    ).toBe(false);
    expect(
      indoorPlanSchema.safeParse({
        ...plan,
        actionCount: 2,
        groups: [
          { tier: "free", actions: [action] },
          { tier: "free", actions: [{ ...action, id: "free/smoke-outdoors" }] },
        ],
      }).success,
    ).toBe(false);
  });

  it("rejects tier groups that are out of order", () => {
    const equipment = {
      ...action,
      id: "equipment/portable-air-cleaner",
      tier: "equipment",
      evidenceId: "indoor.equipment-portable-air-cleaner",
    };
    expect(
      indoorPlanSchema.safeParse({
        ...plan,
        actionCount: 2,
        groups: [
          { tier: "equipment", actions: [equipment] },
          { tier: "free", actions: [action] },
        ],
      }).success,
    ).toBe(false);
  });

  it("rejects an action filed in a group of another tier", () => {
    expect(
      indoorPlanSchema.safeParse({
        ...plan,
        groups: [{ tier: "low-cost", actions: [action] }],
      }).success,
    ).toBe(false);
  });

  it("rejects a count that does not match the rows returned", () => {
    for (const actionCount of [2, 3, 99]) {
      expect(indoorPlanSchema.safeParse({ ...plan, actionCount }).success).toBe(false);
    }
  });

  it("accepts both sizing states and rejects a fabricated one", () => {
    const available = {
      state: "available",
      volumeM3: 33.6,
      ach: DEFAULT_ACH,
      achClamped: false,
      requiredCadr: 164.64,
      formula: SIZING_FORMULA,
      source: referenceJson.sizingSource,
      basis: referenceJson.sizingBasis,
      limitationCodes: ["sizing-arithmetic", "not-a-measurement"],
    };
    const unavailable = {
      state: "unavailable",
      reason: "insufficient_input",
      missing: "room-dimensions",
      limitationCodes: ["sizing-arithmetic", "not-a-measurement"],
    };

    expect(purifierSizingSchema.safeParse(available).success).toBe(true);
    expect(purifierSizingSchema.safeParse(unavailable).success).toBe(true);
    expect(purifierSizingSchema.safeParse({ ...available, volumeM3: -1 }).success).toBe(false);
    expect(purifierSizingSchema.safeParse({ ...available, ach: 15 }).success).toBe(false);
    expect(purifierSizingSchema.safeParse({ ...available, state: "measured" }).success).toBe(false);
    expect(
      purifierSizingSchema.safeParse({ ...unavailable, reason: "no_observation" }).success,
    ).toBe(false);
  });
});

describe("indoor reference data — the honesty checks", () => {
  const reference = indoorReferenceSchema.parse(referenceJson);

  it("parses against the strict reference schema", () => {
    expect(reference.schemaVersion).toBe(1);
    expect(reference.domain).toBe("indoor-air-actions");
  });

  it("holds 9–12 actions, with at least two in every tier", () => {
    expect(reference.actions.length).toBeGreaterThanOrEqual(9);
    expect(reference.actions.length).toBeLessThanOrEqual(12);
    for (const tier of INDOOR_TIERS) {
      expect(
        reference.actions.filter((entry) => entry.tier === tier).length,
      ).toBeGreaterThanOrEqual(2);
    }
  });

  it("matches the closed action vocabulary exactly, with no duplicates", () => {
    const ids = reference.actions.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual([...INDOOR_ACTION_IDS].sort());
  });

  it("cites one source per action, from the closed source vocabulary", () => {
    for (const entry of reference.actions) {
      expect(INDOOR_SOURCE_IDS).toContain(entry.source.id);
      expect(entry.source.url).toMatch(/^https:\/\//);
      expect(Number.isNaN(Date.parse(entry.source.retrievedAt))).toBe(false);
      expect(Number.isNaN(Date.parse(entry.verifiedAt))).toBe(false);
      expect(entry.basis.length).toBeGreaterThanOrEqual(40);
    }
  });

  it("carries every copy key in both languages", () => {
    const keys = reference.actions.flatMap((entry) => [entry.titleKey, entry.whyKey]);
    for (const locale of LOCALES) {
      for (const key of keys) {
        expect(DICTIONARIES[locale][key as keyof (typeof DICTIONARIES)["en"]]).toBeTruthy();
      }
    }
  });

  it("contains no effectiveness, percentage or outcome field", () => {
    const forbidden = /(percent|effect|effica|reduc|saving|benefit|improve\w*By|clears)/i;
    const flat = JSON.stringify(reference.actions);
    expect(flat).not.toMatch(/%/);
    for (const entry of reference.actions) {
      for (const key of Object.keys(entry)) {
        expect(key).not.toMatch(forbidden);
      }
    }
  });

  it("gives a duration only where the basis explains it", () => {
    const withMinutes = reference.actions.filter((entry) => entry.minutes !== null);
    expect(withMinutes.map((entry) => entry.id)).toEqual(["free/air-out-when-cleaner"]);
    expect(reference.conventions.minutes).toMatch(/not a measured clearance time/i);
  });

  it("states eligibility in data, not only in code", () => {
    expect(reference.conventions.eligibility).toMatch(/can never add an action/i);
    expect(reference.conventions.eligibility).toMatch(/fact can reorder a tier/i);
  });

  it("dates every verification at or before the data change, and never in the future", () => {
    const updatedAt = Date.parse(reference.updatedAt);
    expect(Number.isNaN(updatedAt)).toBe(false);
    expect(updatedAt).toBeLessThanOrEqual(Date.now());
    for (const entry of reference.actions) {
      expect(Date.parse(entry.verifiedAt)).toBeLessThanOrEqual(updatedAt);
      expect(Date.parse(entry.source.retrievedAt)).toBeLessThanOrEqual(updatedAt);
    }
    expect(Date.parse(reference.sizingSource.retrievedAt)).toBeLessThanOrEqual(updatedAt);
  });

  it("cites https sources only", () => {
    expect(reference.sizingSource.url).toMatch(/^https:\/\//);
    for (const entry of reference.actions) expect(entry.source.url).toMatch(/^https:\/\//);
  });

  it("rejects a duplicated action id, a tier mismatch and a non-https source", () => {
    const duplicate = {
      ...referenceJson,
      actions: [
        referenceJson.actions[0]!,
        referenceJson.actions[0]!,
        ...referenceJson.actions.slice(2),
      ],
    };
    expect(indoorReferenceSchema.safeParse(duplicate).success).toBe(false);

    const mismatched = {
      ...referenceJson,
      actions: referenceJson.actions.map((entry, index) =>
        index === 0 ? { ...entry, tier: "equipment" } : entry,
      ),
    };
    expect(indoorReferenceSchema.safeParse(mismatched).success).toBe(false);

    const insecure = {
      ...referenceJson,
      actions: referenceJson.actions.map((entry, index) =>
        index === 0
          ? { ...entry, source: { ...entry.source, url: "http://www.epa.gov/air" } }
          : entry,
      ),
    };
    expect(indoorReferenceSchema.safeParse(insecure).success).toBe(false);
  });

  it("states the sizing formula, its source and its assumption in data", () => {
    expect(INDOOR_SOURCE_IDS).toContain(reference.sizingSource.id);
    expect(reference.sizingBasis).toMatch(/arithmetic/i);
    expect(reference.sizingBasis).toMatch(/assumption/i);
    expect(SIZING_FORMULA.expression).toContain("CADR (m³/h)");
    expect(INDOOR_NOTICE_CODES).toContain("no-indoor-sensor");
    expect(SIZING_LIMITATION_CODES).toContain("not-a-measurement");
  });
});

describe("EvidenceValue — the additive formula field (ADR-028)", () => {
  const legacy: EvidenceValue<number> = {
    sourceId: "test",
    sourceLabel: "Test source",
    observedAt: "2026-11-20T05:30:00.000Z",
    retrievedAt: "2026-11-20T05:34:00.000Z",
    resolution: "regional model grid",
    interval: "1 h mean",
    confidence: "medium",
    isDemo: true,
    demoProvenance: "synthetic",
    limitations: ["not street level"],
    state: "present",
    kind: "modelled",
    value: 62,
    unit: "µg/m³",
  };

  it("keeps legacy objects valid and unchanged when no formula is present", () => {
    expect(isPresent(legacy)).toBe(true);
    expect("formula" in legacy).toBe(false);
    expect(legacy).not.toHaveProperty("formula");
    expect(isPresent(SAMPLE_PRESENT)).toBe(true);
    expect("formula" in SAMPLE_PRESENT).toBe(false);
    expect(isAbsent(SAMPLE_ABSENT_MODEL)).toBe(true);
  });

  it("accepts a computed value that identifies its formula without changing kind", () => {
    const computed: EvidenceValue<number> = {
      ...legacy,
      kind: "estimated",
      value: 164.64,
      unit: "m³/h",
      formula: SIZING_FORMULA.expression,
    };

    expect(isPresent(computed)).toBe(true);
    if (!isPresent(computed)) throw new Error("expected a present value");
    expect(computed.kind).toBe("estimated");
    expect(computed.formula).toBe("CADR (m³/h) = room volume (m³) × ACH (air changes per hour)");
  });

  it("does not let a formula turn an absence into a value", () => {
    const absent: EvidenceValue<number> = {
      sourceId: legacy.sourceId,
      sourceLabel: legacy.sourceLabel,
      observedAt: legacy.observedAt,
      retrievedAt: legacy.retrievedAt,
      resolution: legacy.resolution,
      interval: legacy.interval,
      confidence: legacy.confidence,
      isDemo: legacy.isDemo,
      demoProvenance: legacy.demoProvenance,
      limitations: legacy.limitations,
      state: "absent",
      reason: "insufficient_input",
    };
    expect(isAbsent(absent)).toBe(true);
    expect(absent).not.toHaveProperty("value");
  });
});
