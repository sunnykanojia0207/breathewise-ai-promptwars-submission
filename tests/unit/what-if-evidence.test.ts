import { describe, expect, it } from "vitest";
import type { JourneyCompareInput } from "@/contracts/journey";
import { getJourneyComparison } from "@/services/journey";
import { evidenceFromComparisonPair } from "@/services/ai/evidence-from-comparison";
import { buildAiContext } from "@/services/ai/context";
import {
  summarizeComparisonPair,
  whatIfBundleIds,
  type ComparisonPair,
} from "@/domain/what-if-briefing";

/**
 * The What-if bundle (Phase 3.9, OD-3.22).
 *
 * Built from two real `compareJourneys` runs against the recorded fixture, so the
 * assertions are about the engine's own output rather than a hand-written shape.
 *
 * What must hold:
 *  - every item is a `journey.*` fact; no `aq.*`, no `rule.*`, no household key;
 *  - emissions are categorical with `no_verified_factor` and there is **no numeric
 *    emissions item** anywhere, so an emissions figure in the prose cannot pass;
 *  - cost exists only for a mode the reader priced, never as a zero for one they did not;
 *  - the same pair produces the same bundle id, and a changed departure or fare changes it;
 *  - language is part of the cache identity.
 */

const NOW = new Date("2026-11-20T09:05:00.000Z");
const AT = "2026-11-20T09:00:00.000Z";

const PREVIOUS: JourneyCompareInput = {
  distanceKm: 4.2,
  minutes: 30,
  modes: ["walk", "bus"],
  departureAt: "2026-11-20T14:30:00+05:30",
  fares: { bus: 20 },
};

const CURRENT: JourneyCompareInput = {
  ...PREVIOUS,
  departureAt: "2026-11-20T17:30:00+05:30",
};

async function pair(
  previous: JourneyCompareInput = PREVIOUS,
  current: JourneyCompareInput = CURRENT,
): Promise<ComparisonPair> {
  const [a, b] = await Promise.all([
    getJourneyComparison(previous, { now: NOW }),
    getJourneyComparison(current, { now: NOW }),
  ]);
  if (!a.ok || !b.ok) throw new Error("the recorded fixture must describe both departures");
  return {
    previous: { input: previous, output: a.output, meta: a.meta },
    current: { input: current, output: b.output, meta: b.meta },
  };
}

function bundleOf(evidence: ReturnType<typeof evidenceFromComparisonPair>, language: "en" | "hi") {
  const built = buildAiContext({
    workflow: "what-if",
    language,
    style: "plain",
    at: AT,
    evidence,
    rules: [],
    consent: { aiNarration: true, shareHouseholdContext: false },
  });
  if (!built.ok) throw new Error(`context rejected: ${built.failures.join(",")}`);
  return built.bundle;
}

describe("evidenceFromComparisonPair — provenance", () => {
  it("carries only journey-scope facts for both states", async () => {
    const built = await pair();
    const evidence = evidenceFromComparisonPair({
      ...built,
      summary: summarizeComparisonPair(built),
    });

    expect(evidence.length).toBeGreaterThan(8);
    for (const item of evidence) {
      expect(item.scope, item.id).toBe("journey");
      expect(item.id.startsWith("journey."), item.id).toBe(true);
    }
    const ids = evidence.map((item) => item.id);
    for (const side of ["a", "b"] as const) {
      expect(ids).toContain(`journey.departure.${side}`);
      expect(ids).toContain(`journey.exposure.${side}`);
      expect(ids).toContain(`journey.band.${side}`);
      expect(ids).toContain(`journey.emissions.${side}`);
      expect(ids).toContain(`journey.cost.bus.${side}`);
    }
    // The reader did not price walking, so no cost item exists for it.
    expect(ids).not.toContain("journey.cost.walk.a");
  });

  it("states emissions as a categorical absence and never as a number", async () => {
    const built = await pair();
    const evidence = evidenceFromComparisonPair({
      ...built,
      summary: summarizeComparisonPair(built),
    });
    const emissions = evidence.filter((item) => item.id.includes("emissions"));

    expect(emissions).toHaveLength(2);
    for (const item of emissions) {
      expect(item.value).toBeNull();
      expect(item.unit).toBeNull();
      expect(item.limitationCodes).toContain("no_emissions_factor");
    }
    // No item anywhere may carry an emissions figure — including a delta.
    expect(
      evidence.some((item) => item.id.includes("emissions") && typeof item.value === "number"),
    ).toBe(false);
  });

  it("carries the journey-level change once, with its unit", async () => {
    const built = await pair();
    const summary = summarizeComparisonPair(built);
    const evidence = evidenceFromComparisonPair({ ...built, summary });
    const delta = evidence.find((item) => item.id === "journey.exposure-delta.a");

    expect(delta).toBeDefined();
    expect(delta?.unit).toBe("µg/m³");
    if (
      summary.previous.exposure.state === "present" &&
      summary.current.exposure.state === "present"
    ) {
      expect(delta?.value).toBeCloseTo(
        summary.current.exposure.anchorValue - summary.previous.exposure.anchorValue,
        6,
      );
    }
  });

  it("lists exactly the ids the card can render as chips", async () => {
    const built = await pair();
    const summary = summarizeComparisonPair(built);
    const evidence = evidenceFromComparisonPair({ ...built, summary });
    expect(evidence.map((item) => item.id).sort()).toEqual(whatIfBundleIds(summary).sort());
  });

  it("uses the shared forecast instant for every item", async () => {
    const built = await pair();
    const summary = summarizeComparisonPair(built);
    const evidence = evidenceFromComparisonPair({ ...built, summary });
    for (const item of evidence) expect(item.at).toBe(summary.forecast.effectiveAt);
    expect(summary.forecast.isDemo).toBe(true);
  });
});

describe("bundle identity", () => {
  it("is stable for the same pair, language and style", async () => {
    const built = await pair();
    const summary = summarizeComparisonPair(built);
    const first = bundleOf(evidenceFromComparisonPair({ ...built, summary }), "en");
    const second = bundleOf(evidenceFromComparisonPair({ ...built, summary }), "en");
    expect(second.id).toBe(first.id);
  });

  it("changes when the start hour changes", async () => {
    const base = await pair();
    const baseId = bundleOf(
      evidenceFromComparisonPair({ ...base, summary: summarizeComparisonPair(base) }),
      "en",
    ).id;

    const moved = await pair(PREVIOUS, { ...CURRENT, departureAt: "2026-11-20T20:00:00+05:30" });
    const movedId = bundleOf(
      evidenceFromComparisonPair({ ...moved, summary: summarizeComparisonPair(moved) }),
      "en",
    ).id;
    expect(movedId).not.toBe(baseId);
  });

  it("changes when a fare changes, and when the mode set changes", async () => {
    const base = await pair();
    const baseId = bundleOf(
      evidenceFromComparisonPair({ ...base, summary: summarizeComparisonPair(base) }),
      "en",
    ).id;

    const reFared = await pair(PREVIOUS, { ...CURRENT, fares: { bus: 35 } });
    const reFaredId = bundleOf(
      evidenceFromComparisonPair({ ...reFared, summary: summarizeComparisonPair(reFared) }),
      "en",
    ).id;

    const reModed = await pair(PREVIOUS, { ...CURRENT, modes: ["walk", "metro"] });
    const reModedId = bundleOf(
      evidenceFromComparisonPair({ ...reModed, summary: summarizeComparisonPair(reModed) }),
      "en",
    ).id;

    expect(reFaredId).not.toBe(baseId);
    expect(reModedId).not.toBe(baseId);
    expect(reFaredId).not.toBe(reModedId);
  });

  it("keeps Hindi and English apart", async () => {
    const built = await pair();
    const summary = summarizeComparisonPair(built);
    const evidence = evidenceFromComparisonPair({ ...built, summary });
    expect(bundleOf(evidence, "hi").id).not.toBe(bundleOf(evidence, "en").id);
  });

  it("carries no household facts at all", async () => {
    const built = await pair();
    const summary = summarizeComparisonPair(built);
    const bundle = bundleOf(evidenceFromComparisonPair({ ...built, summary }), "en");
    expect(bundle.household).toBeUndefined();
  });
});
