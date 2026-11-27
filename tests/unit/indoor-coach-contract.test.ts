import { describe, expect, it } from "vitest";
import { z } from "zod";
import { AI_LANGUAGES, AI_STYLES } from "@/contracts/ai/shared";
import { indoorInputSchema } from "@/contracts/indoor";
import { buildIndoorPlan } from "@/domain/indoor";
import { indoorActionSlug, indoorBundleActions } from "@/domain/indoor-briefing";
import { orderedCoachSteps, readIndoorCoachEnvelope } from "@/features/indoors/indoor-coach";

/**
 * The Indoor Coach request boundary and its two pure readers (Phase 3.8).
 *
 * The schema is rebuilt here exactly as the route declares it, so a change to the
 * route's shape that is not accompanied by a change here fails: the body may carry
 * `language`, `style` and `inputs`, and nothing else. The two readers are tested
 * directly because they are what keeps an unvalidated document out of the DOM.
 */

const requestSchema = z
  .object({
    language: z.enum(AI_LANGUAGES).default("en"),
    style: z.enum(AI_STYLES).default("plain"),
    inputs: indoorInputSchema,
  })
  .strict();

const INPUTS = {
  kitchenExhaust: "sometimes",
  hasPurifier: true,
  indoorSources: ["incense"],
  sensitiveMember: "yes",
  hvac: "yes",
} as const;

function issues(body: unknown): string[] {
  const parsed = requestSchema.safeParse(body);
  return parsed.success ? [] : parsed.error.issues.map((issue) => issue.path.join("."));
}

describe("indoor coach request — closed body", () => {
  it("accepts exactly language, style and inputs", () => {
    expect(issues({ language: "en", style: "plain", inputs: INPUTS })).toEqual([]);
    const parsed = requestSchema.parse({ inputs: INPUTS });
    expect(parsed.language).toBe("en");
    expect(parsed.style).toBe("plain");
  });

  it("rejects every calculated or client-authored field", () => {
    const forbidden = [
      { room: { lengthM: 4 } },
      { roomDimensions: "4x3x2.5" },
      { volumeM3: 30 },
      { cadr: 147 },
      { ach: 9 },
      { plan: {} },
      { actions: [] },
      { priorityOrder: [] },
      { household: {} },
      { factsId: "x".repeat(32) },
      { aiEnabled: true },
      { mode: "live" },
      { question: "why?" },
      { history: [] },
      { evidenceIds: [] },
      { bundleId: "0".repeat(32) },
    ];
    for (const extra of forbidden) {
      expect(issues({ inputs: INPUTS, ...extra }), JSON.stringify(extra)).not.toEqual([]);
    }
  });

  it("rejects an unknown key inside inputs too", () => {
    for (const extra of [
      { lengthM: 4 },
      { roomArea: 12 },
      { sensitiveMemberName: "Aarav" },
      { indoorSources: ["incense"], extraSource: "trash" },
    ]) {
      expect(issues({ inputs: { ...INPUTS, ...extra } }), JSON.stringify(extra)).not.toEqual([]);
    }
  });

  it("keeps the input vocabulary closed", () => {
    expect(issues({ inputs: { ...INPUTS, kitchenExhaust: "rarely" } })).toContain(
      "inputs.kitchenExhaust",
    );
    expect(issues({ inputs: { ...INPUTS, indoorSources: ["none", "incense"] } })).toContain(
      "inputs.indoorSources",
    );
    expect(issues({ inputs: { ...INPUTS, indoorSources: ["incense", "incense"] } })).toContain(
      "inputs.indoorSources",
    );
    expect(issues({ inputs: { ...INPUTS, indoorSources: [] } })).toContain("inputs.indoorSources");
    expect(issues({ inputs: { ...INPUTS, sensitiveMember: "maybe" } })).toContain(
      "inputs.sensitiveMember",
    );
  });

  it("does not treat an unanswered optional answer as 'no'", () => {
    const parsed = requestSchema.parse({
      inputs: { kitchenExhaust: "no", hasPurifier: false, indoorSources: ["none"] },
    });
    expect("hvac" in parsed.inputs).toBe(false);
    expect("sensitiveMember" in parsed.inputs).toBe(false);
  });
});

describe("readIndoorCoachEnvelope — one guarded read", () => {
  const SLUG = "free-smoke-outdoors";

  it("accepts a valid answer and keeps only the contract's fields", () => {
    const read = readIndoorCoachEnvelope({
      answer: {
        opening: "Start with the sources you control indoors, then ventilate later.",
        priorityOrder: [SLUG],
        steps: [{ ruleId: SLUG, sentence: "Open the windows when the curve falls." }],
        limitation: "Guidance, not a measurement: no indoor sensor reading is used.",
        evidenceIds: [`indoor.${SLUG}`],
      },
      planSummary: { actionCount: 7, bundleActions: 6, actionIds: [SLUG] },
    });
    expect(read.answer?.priorityOrder).toEqual([SLUG]);
    expect(read.summary).toEqual({ actionCount: 7, bundleActions: 6, actionIds: [SLUG] });
    expect(read.failureCode).toBeNull();
  });

  it("discards a malformed answer and reports the fallback code", () => {
    const read = readIndoorCoachEnvelope({
      answer: { opening: 42 },
      failureCode: "AI_INVALID_OUTPUT",
      fallback: {
        kind: "fallback",
        code: "AI_INVALID_OUTPUT",
        workflow: "indoor-coach",
        language: "en",
        reason: "r",
        body: "b",
        limitation: "l",
        evidenceIds: ["indoor.free-smoke-outdoors"],
        generated: false,
        promptVersion: "v2",
      },
    });
    expect(read.answer).toBeNull();
    expect(read.failureCode).toBe("AI_INVALID_OUTPUT");
    expect(read.evidenceIds).toEqual(["indoor.free-smoke-outdoors"]);
    expect(read.fallback?.kind).toBe("fallback");
  });

  it("reports nothing valid for an unknown body", () => {
    for (const body of [null, "nope", {}, { answer: [] }]) {
      const read = readIndoorCoachEnvelope(body);
      expect(read.answer).toBeNull();
      expect(read.failureCode).toBeNull();
    }
  });
});

describe("orderedCoachSteps — the plan decides what exists", () => {
  const INPUTS_RICH = indoorInputSchema.parse({
    kitchenExhaust: "yes",
    hasPurifier: false,
    indoorSources: ["incense", "wood-coal"],
    sensitiveMember: "yes",
    hvac: "yes",
  });
  const PLAN = buildIndoorPlan(INPUTS_RICH);
  const SLUGS = indoorBundleActions(PLAN).map(indoorActionSlug);

  function answer(order: string[], steps: string[]) {
    return {
      opening: "A sufficiently long opening sentence for the contract.",
      priorityOrder: order,
      steps: steps.map((slug) => ({
        ruleId: slug,
        sentence: "A sufficiently long step sentence for the contract.",
      })),
      limitation: "Guidance, not a measurement: no indoor sensor reading is used.",
      evidenceIds: [`indoor.${SLUGS[0]}`],
    };
  }

  it("follows the coach's order, not the plan's", () => {
    const steps = orderedCoachSteps(answer([SLUGS[2]!, SLUGS[0]!], [SLUGS[0]!, SLUGS[2]!]), PLAN);
    expect(steps.map((step) => step.slug)).toEqual([SLUGS[2], SLUGS[0]]);
  });

  it("drops a slug the plan does not contain", () => {
    const steps = orderedCoachSteps(
      answer(["free-invent-a-purifier", SLUGS[0]!], ["free-invent-a-purifier", SLUGS[0]!]),
      PLAN,
    );
    expect(steps.map((step) => step.slug)).toEqual([SLUGS[0]]);
  });

  it("drops an ordered slug that has no sentence", () => {
    const steps = orderedCoachSteps(answer([SLUGS[0]!, SLUGS[1]!], [SLUGS[0]!]), PLAN);
    expect(steps.map((step) => step.slug)).toEqual([SLUGS[0]]);
  });
});
