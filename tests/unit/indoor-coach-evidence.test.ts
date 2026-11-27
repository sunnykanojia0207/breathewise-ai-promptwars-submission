import { describe, expect, it } from "vitest";
import { fixtureSchema, type Fixture } from "@/contracts/fixture";
import { buildTodayView, type CurrentTodayView } from "@/domain/today";
import { assessFreshness } from "@/domain/freshness";
import {
  INDOOR_BUNDLE_ACTION_CAP,
  deterministicIndoorExplanation,
  indoorActionSlug,
  indoorBundleActions,
  indoorCitableEvidenceIds,
  indoorPlanSummary,
} from "@/domain/indoor-briefing";
import { buildIndoorPlan, planActionIds } from "@/domain/indoor";
import { evidenceFromIndoorPlan } from "@/services/ai/evidence-from-indoor";
import { DEFAULT_ACH, indoorInputSchema, type IndoorInput } from "@/contracts/indoor";
import rawFixture from "../../data/fixtures/mumbai-synthetic.json";

/**
 * The Indoor Coach bundle (Phase 3.8, ADR-037).
 *
 * These assertions are the privacy and honesty contract in executable form: no room,
 * no volume, no CADR, no minutes; at most six actions in plan order; ids the guard can
 * resolve; and exactly one numeric fact — the documented air-change assumption.
 */

const fixture: Fixture = fixtureSchema.parse(rawFixture);

function currentView(): CurrentTodayView {
  const view = buildTodayView({
    observation: { ...fixture, value: fixture.concentration, limitationCodes: fixture.limitations },
    freshness: assessFreshness({
      observedAt: fixture.observedAt,
      effectiveAt: new Date(fixture.generatedAt),
      basis: "scenario",
    }),
    clock: { basis: "scenario", effectiveAt: fixture.generatedAt, simulated: true },
  });
  if (view.currency !== "current") throw new Error("expected a current view");
  return view;
}

const NINE: IndoorInput = indoorInputSchema.parse({
  kitchenExhaust: "yes",
  hasPurifier: false,
  indoorSources: ["incense", "wood-coal"],
  sensitiveMember: "yes",
  hvac: "yes",
});

const ONE: IndoorInput = indoorInputSchema.parse({
  kitchenExhaust: "no",
  hasPurifier: true,
  indoorSources: ["none"],
  hvac: "no",
});

describe("plan → bundle", () => {
  it("caps the bundle at six actions, in plan order", () => {
    const plan = buildIndoorPlan(NINE);
    const all = planActionIds(plan).map((id) => id.replace("/", "-"));
    const bundled = indoorBundleActions(plan).map(indoorActionSlug);

    expect(planActionIds(plan).length).toBeGreaterThan(INDOOR_BUNDLE_ACTION_CAP);
    expect(bundled).toHaveLength(INDOOR_BUNDLE_ACTION_CAP);
    // The prefix, not a re-sorted or re-tiered subset.
    expect(bundled).toEqual(all.slice(0, INDOOR_BUNDLE_ACTION_CAP));
  });

  it("keeps a short plan whole", () => {
    const plan = buildIndoorPlan(ONE);
    expect(indoorBundleActions(plan)).toHaveLength(planActionIds(plan).length);
    expect(indoorPlanSummary(plan).bundleActions).toBe(indoorPlanSummary(plan).actionCount);
  });

  it("builds with the same engine the screen uses", () => {
    const plan = buildIndoorPlan(NINE);
    const { evidence } = evidenceFromIndoorPlan(plan, {
      view: currentView(),
      at: "2026-11-20T09:00:00.000Z",
    });
    const actionIds = evidence
      .filter(
        (item) =>
          item.id.startsWith("indoor.") &&
          item.id !== "indoor.sizing-ach" &&
          item.id !== "indoor.sizing-method",
      )
      .map((item) => item.id);
    expect(actionIds).toEqual(
      indoorBundleActions(plan).map((action) => `indoor.${indoorActionSlug(action)}`),
    );
  });
});

describe("evidence provenance", () => {
  it("carries no room dimension, volume, CADR or duration — only the documented assumption", () => {
    const plan = buildIndoorPlan(NINE);
    const { evidence, rules } = evidenceFromIndoorPlan(plan, {
      view: currentView(),
      at: "2026-11-20T09:00:00.000Z",
    });

    // The sizing-method item may *name* the formula (that is what it is for). What it
    // may not do is carry a measurement, so this asserts values and shapes, not words.
    const ALLOWED_KEYS = new Set([
      "id",
      "scope",
      "label",
      "kind",
      "value",
      "unit",
      "at",
      "isDemo",
      "resolution",
      "limitationCodes",
    ]);
    for (const item of evidence) {
      for (const key of Object.keys(item)) expect(ALLOWED_KEYS.has(key)).toBe(true);
    }
    for (const rule of rules) {
      expect(Object.keys(rule).sort()).toEqual(["id", "period", "ruleId", "scope"]);
    }

    // The only numeric value in the bundle is the documented air-change assumption,
    // and every unit is null — nothing here is presented as a measurement.
    const numeric = evidence.filter((item) => typeof item.value === "number");
    expect(numeric).toHaveLength(1);
    expect(numeric[0]).toMatchObject({ id: "indoor.sizing-ach", value: DEFAULT_ACH });
    for (const item of evidence) expect(item.unit).toBeNull();

    // No room-sized number (0.5–20 m) and no CADR-sized number in any human text.
    for (const item of evidence) {
      expect(`${item.label} ${item.resolution ?? ""}`).not.toMatch(/\d/);
    }
  });

  it("marks every action and band item categorical, so no reading can be inferred", () => {
    const plan = buildIndoorPlan(NINE);
    const { evidence } = evidenceFromIndoorPlan(plan, {
      view: currentView(),
      at: "2026-11-20T09:00:00.000Z",
    });
    for (const item of evidence) {
      if (item.id === "indoor.sizing-ach") continue;
      expect(item.value).toBeNull();
      expect(item.unit).toBeNull();
    }
  });

  it("supplies band.current only when the outdoor sample is current (OD-3.19)", () => {
    const plan = buildIndoorPlan(ONE);
    const withView = evidenceFromIndoorPlan(plan, {
      view: currentView(),
      at: "2026-11-20T09:00:00.000Z",
    });
    const withoutView = evidenceFromIndoorPlan(plan, {
      view: null,
      at: "2026-11-20T09:00:00.000Z",
    });
    expect(withView.evidence.map((item) => item.id)).toContain("band.current");
    expect(withoutView.evidence.map((item) => item.id)).not.toContain("band.current");
    // The indoor bundle still exists without the view — guidance does not need it.
    expect(withoutView.evidence.filter((item) => item.scope === "indoor").length).toBeGreaterThan(
      0,
    );
  });

  it("emits one rule item per bundled action, with the id the guard strips", () => {
    const plan = buildIndoorPlan(NINE);
    const { rules } = evidenceFromIndoorPlan(plan, { view: null, at: "2026-11-20T09:00:00.000Z" });
    const slugs = indoorBundleActions(plan).map(indoorActionSlug);
    expect(rules.map((rule) => rule.ruleId)).toEqual(slugs);
    for (const rule of rules) {
      expect(rule.id).toBe(`rule.${rule.ruleId}`);
      expect(rule.scope).toBe("rule");
      expect(rule.period).toBe("indoor");
    }
  });

  it("never carries an aq.* or journey.* id", () => {
    const plan = buildIndoorPlan(NINE);
    const { evidence, rules } = evidenceFromIndoorPlan(plan, {
      view: currentView(),
      at: "2026-11-20T09:00:00.000Z",
    });
    for (const item of [...evidence, ...rules]) {
      expect(["indoor", "band", "rule"]).toContain(item.id.split(".")[0]);
    }
  });

  it("is deterministic: identical inputs produce an identical bundle", () => {
    const a = evidenceFromIndoorPlan(buildIndoorPlan(NINE), {
      view: null,
      at: "2026-11-20T09:00:00.000Z",
    });
    const b = evidenceFromIndoorPlan(buildIndoorPlan(NINE), {
      view: null,
      at: "2026-11-20T09:00:00.000Z",
    });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});

describe("deterministic floor", () => {
  it("states the four lines and the cap", () => {
    const plan = buildIndoorPlan(NINE);
    const local = deterministicIndoorExplanation(plan);
    expect(local.lines.map((line) => line.key)).toEqual([
      "indoors.coach.det.sources",
      "indoors.coach.det.order",
      "indoors.coach.det.sizing",
      "indoors.coach.det.limit",
    ]);
    expect(local.lines[2]?.params).toEqual({ ach: DEFAULT_ACH });
    expect(local.capped).toMatchObject({
      key: "indoors.coach.capped",
      params: { shown: INDOOR_BUNDLE_ACTION_CAP, total: planActionIds(plan).length },
    });
  });

  it("has no cap line when the plan fits", () => {
    expect(deterministicIndoorExplanation(buildIndoorPlan(ONE)).capped).toBeNull();
  });

  it("cites only ids the server can actually supply", () => {
    const plan = buildIndoorPlan(NINE);
    const ids = indoorCitableEvidenceIds(plan);
    expect(ids).toContain("indoor.sizing-ach");
    expect(ids).toContain("indoor.sizing-method");
    expect(ids).toContain("band.current");
    expect(
      ids.filter((id) => id.startsWith("indoor.") && !id.startsWith("indoor.sizing")),
    ).toHaveLength(INDOOR_BUNDLE_ACTION_CAP);
  });
});
