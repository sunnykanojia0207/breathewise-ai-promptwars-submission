import { describe, expect, it } from "vitest";
import { fixtureSchema, type Fixture } from "@/contracts/fixture";
import { buildTodayView, type CurrentTodayView } from "@/domain/today";
import { assessFreshness } from "@/domain/freshness";
import { evidenceFromCommunityBrief } from "@/services/ai/evidence-from-brief";
import { evidenceFromTodayView } from "@/services/ai/evidence-from-view";
import { getCommunityBrief } from "@/services/community";
import rawFixture from "../../data/fixtures/mumbai-synthetic.json";

/**
 * The two Copilot evidence bundles (Phase 3.7, OD-3.13).
 *
 * Provenance is the whole argument of this phase, so it is asserted structurally:
 * every id's scope prefix must be one the selected scope may cite, the community
 * bundle must add the brief's own facts and drop Today's peak/cleanest/rules, and no
 * bundle may contain an indoor or journey id at all.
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

async function currentBrief() {
  const result = await getCommunityBrief({ now: new Date(fixture.generatedAt) });
  if (!result.ok) throw new Error("expected a brief");
  return result.brief;
}

const scopeOf = (id: string) => id.split(".")[0];

describe("evidenceFromTodayView", () => {
  it("supplies the current reading, the band, the peak, the cleanest window and the rules", () => {
    const { evidence, rules } = evidenceFromTodayView(currentView());
    const ids = evidence.map((item) => item.id);
    expect(ids).toContain("aq.current");
    expect(ids).toContain("band.current");
    expect(ids).toContain("aq.peak");
    expect(rules.length).toBeGreaterThan(0);
    expect(rules.every((rule) => rule.id.startsWith("rule."))).toBe(true);
  });

  it("carries the fixture's concentration and never an AQI", () => {
    const { evidence } = evidenceFromTodayView(currentView());
    const current = evidence.find((item) => item.id === "aq.current");
    expect(current?.value).toBe(62);
    expect(current?.unit).toBe("µg/m³");
    expect(JSON.stringify(evidence)).not.toMatch(/\bAQI\b/);
  });

  it("names the pollutant the way a reader reads it, not as a provider code", () => {
    // A live answer said "a pm2_5 concentration of 50.8 µg/m³" because the label was
    // the raw provider code. The label is what the model copies.
    const { evidence } = evidenceFromTodayView(currentView());
    const current = evidence.find((item) => item.id === "aq.current");
    expect(current?.label).toBe("PM2.5 concentration");
    expect(JSON.stringify(evidence)).not.toContain("pm2_5");
  });

  it("has no indoor, journey or community id", () => {
    const { evidence, rules } = evidenceFromTodayView(currentView());
    for (const id of [...evidence.map((item) => item.id), ...rules.map((rule) => rule.id)]) {
      expect(["aq", "band", "rule"]).toContain(scopeOf(id));
    }
  });
});

describe("evidenceFromCommunityBrief", () => {
  it("adds the brief's trend, coverage window and station count", async () => {
    const brief = await currentBrief();
    const { evidence } = evidenceFromCommunityBrief(brief, currentView());
    const ids = evidence.map((item) => item.id);
    expect(ids).toEqual([
      "aq.current",
      "band.current",
      "community.trend",
      "community.coverage",
      "community.stations",
    ]);
    const coverage = evidence.find((item) => item.id === "community.coverage");
    const stations = evidence.find((item) => item.id === "community.stations");
    expect(coverage?.value).toBe(12);
    expect(coverage?.unit).toBe("h");
    expect(stations?.value).toBe(0);
  });

  it("keeps the trend categorical, so no concentration can be read out of it", async () => {
    const brief = await currentBrief();
    const { evidence } = evidenceFromCommunityBrief(brief, currentView());
    const trend = evidence.find((item) => item.id === "community.trend");
    expect(trend?.value).toBeNull();
    expect(trend?.unit).toBeNull();
    expect(trend?.scope).toBe("community");
  });

  it("drops Today's peak, cleanest window and plan rules", async () => {
    const brief = await currentBrief();
    const { evidence, rules } = evidenceFromCommunityBrief(brief, currentView());
    expect(evidence.map((item) => item.id)).not.toContain("aq.peak");
    expect(rules).toEqual([]);
  });

  it("cites only the current reading, the band and the brief", async () => {
    const brief = await currentBrief();
    const { evidence } = evidenceFromCommunityBrief(brief, currentView());
    for (const item of evidence) {
      expect(["aq", "band", "community"]).toContain(scopeOf(item.id));
      expect(item.isDemo).toBe(true);
      expect(item.resolution).toBeTruthy();
    }
  });
});
