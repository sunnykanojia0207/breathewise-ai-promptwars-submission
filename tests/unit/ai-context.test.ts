import { describe, expect, it } from "vitest";
import { buildAiContext, type AiContextInput, type AiEvidenceItem } from "@/services/ai/context";

/**
 * The context builder is the privacy boundary (OD-3.5). These tests are written
 * from the outside: they try to get something into a bundle that should not be
 * there, and assert a typed refusal rather than a silent trim.
 */

const AT = "2026-11-20T09:00:00.000Z";

function evidence(over: Partial<AiEvidenceItem> = {}): AiEvidenceItem {
  return {
    id: "aq.current",
    scope: "aq",
    label: "PM2.5 concentration",
    kind: "modelled",
    value: 62,
    unit: "µg/m³",
    at: AT,
    isDemo: true,
    resolution: "regional model grid",
    limitationCodes: ["regional_grid_not_station"],
    ...over,
  };
}

function input(over: Partial<AiContextInput> = {}): AiContextInput {
  return {
    workflow: "briefing",
    language: "en",
    at: AT,
    evidence: [evidence()],
    rules: [
      {
        id: "rule.ventilate_before_peak",
        scope: "rule",
        ruleId: "ventilate_before_peak",
        period: "afternoon",
      },
    ],
    consent: { aiNarration: false, shareHouseholdContext: false },
    ...over,
  };
}

describe("buildAiContext — allowlist", () => {
  it("builds a bundle from typed evidence and rule ids", () => {
    const result = buildAiContext(input());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.bundle.items).toHaveLength(2);
    expect(result.bundle.promptVersion).toBe("v2");
    expect(result.bundle.id).toMatch(/^[0-9a-f]{32}$/);
  });

  it("rejects a raw fixture or provider payload, not just its extra keys", () => {
    const fixtureLike = {
      ...evidence(),
      fixtureId: "mumbai-synthetic-2026-11-20T09Z",
      forecast: [{ at: AT, value: 58 }],
      area: { id: "mumbai" },
    };
    const result = buildAiContext(input({ evidence: [fixtureLike] }));
    expect(result).toEqual({ ok: false, failures: ["schema_invalid"] });
  });

  it("rejects a local-storage record", () => {
    const stored = { v: 1, savedAt: AT, sensitiveMember: true, indoorCombustion: false };
    expect(buildAiContext(input({ evidence: [stored] }))).toEqual({
      ok: false,
      failures: ["schema_invalid"],
    });
  });

  it("refuses evidence from a scope the workflow may not cite", () => {
    const journey = evidence({
      id: "journey.exposure.a",
      scope: "journey",
      value: 240,
      unit: "µg/m³·min",
    });
    expect(buildAiContext(input({ workflow: "briefing", evidence: [journey] }))).toEqual({
      ok: false,
      failures: ["evidence_foreign_scope"],
    });
    expect(buildAiContext(input({ workflow: "copilot", evidence: [journey] })).ok).toBe(true);
  });

  it("refuses a duplicated evidence id", () => {
    expect(buildAiContext(input({ evidence: [evidence(), evidence()] }))).toEqual({
      ok: false,
      failures: ["evidence_duplicate"],
    });
  });

  it("refuses a non-finite value", () => {
    expect(
      buildAiContext(input({ evidence: [evidence({ value: Number.POSITIVE_INFINITY })] })).ok,
    ).toBe(false);
  });
});

describe("buildAiContext — consent boundary", () => {
  const household = {
    sensitiveMember: true,
    indoorCombustion: false,
    hasPurifier: true,
    kitchenExhaust: "yes",
    focus: "indoor",
  };

  it("omits household facts entirely unless both consents are on", () => {
    const combinations = [
      { aiNarration: false, shareHouseholdContext: false },
      { aiNarration: true, shareHouseholdContext: false },
      { aiNarration: false, shareHouseholdContext: true },
    ];
    for (const consent of combinations) {
      const result = buildAiContext(input({ consent, household }));
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect("household" in result.bundle).toBe(false);
    }
  });

  it("attaches only the five closed household facts when both consents are on", () => {
    const result = buildAiContext(
      input({ consent: { aiNarration: true, shareHouseholdContext: true }, household }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(Object.keys(result.bundle.household ?? {}).sort()).toEqual([
      "focus",
      "hasPurifier",
      "indoorCombustion",
      "kitchenExhaust",
      "sensitiveMember",
    ]);
    expect(JSON.stringify(result.bundle)).not.toContain("name");
  });

  it("rejects a household record carrying anything else — a name, a diagnosis, an address", () => {
    for (const extra of [{ name: "Aarav" }, { diagnosis: "asthma" }, { address: "Flat 4B" }]) {
      const result = buildAiContext(
        input({
          consent: { aiNarration: true, shareHouseholdContext: true },
          household: { ...household, ...extra },
        }),
      );
      expect(result).toEqual({ ok: false, failures: ["schema_invalid"] });
    }
  });
});

describe("buildAiContext — caps and identity", () => {
  it("accepts a 500-character question and refuses 501", () => {
    expect(buildAiContext(input({ question: "a".repeat(500) })).ok).toBe(true);
    expect(buildAiContext(input({ question: "a".repeat(501) }))).toEqual({
      ok: false,
      failures: ["schema_invalid"],
    });
  });

  it("normalises whitespace and treats a blank question as absent", () => {
    const result = buildAiContext(input({ question: "  Should   we\n ventilate?  " }));
    expect(result.ok && result.bundle.question).toBe("Should we ventilate?");
    const blank = buildAiContext(input({ question: "   " }));
    expect(blank.ok && blank.bundle.question).toBeNull();
  });

  it("caps history at six entries of 2000 characters", () => {
    expect(buildAiContext(input({ history: Array.from({ length: 6 }, () => "q") })).ok).toBe(true);
    expect(buildAiContext(input({ history: Array.from({ length: 7 }, () => "q") }))).toEqual({
      ok: false,
      failures: ["schema_invalid"],
    });
    expect(buildAiContext(input({ history: ["x".repeat(2000)] })).ok).toBe(true);
    expect(buildAiContext(input({ history: ["x".repeat(2001)] }))).toEqual({
      ok: false,
      failures: ["schema_invalid"],
    });
  });

  it("gives the same inputs the same id and a changed value a different one", () => {
    const first = buildAiContext(input());
    const second = buildAiContext(input());
    const changed = buildAiContext(input({ evidence: [evidence({ value: 63 })] }));
    expect(first.ok && second.ok && first.bundle.id === second.bundle.id).toBe(true);
    expect(changed.ok && first.ok && changed.bundle.id !== first.bundle.id).toBe(true);
  });

  it("does not put the raw question into the id", () => {
    const question = "Should we ventilate before the evening peak?";
    const result = buildAiContext(input({ question }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.bundle.id).not.toContain("ventilate");
    expect(result.bundle.id).not.toContain(" ");
  });
});

describe("bundle times", () => {
  it("carries a display time, never the raw ISO timestamp", () => {
    const result = buildAiContext(input());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // 09:00 UTC is 14:30 IST.
    expect(result.bundle.at).toBe("20 Nov 2026, 14:30 IST");
    expect(result.bundle.items[0]).toMatchObject({ at: "20 Nov 2026, 14:30 IST" });
    expect(JSON.stringify(result.bundle)).not.toMatch(/\d{4}-\d{2}-\d{2}T\d{2}:/);
  });

  it("leaves a value that is not a timestamp alone, so the schema still decides", () => {
    const result = buildAiContext(input({ at: "not-a-time-at-all" }));
    expect(result.ok && result.bundle.at).toBe("not-a-time-at-all");
  });
});
