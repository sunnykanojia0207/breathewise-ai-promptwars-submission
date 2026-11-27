import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  COMMUNITY_ACTION_IDS,
  COMMUNITY_AREAS,
  COMMUNITY_LIMITATION_CODES,
  COMMUNITY_SOURCES,
  COMMUNITY_SOURCE_IDS,
  MAX_SELECTED_ACTIONS,
  MIN_SELECTED_ACTIONS,
  TREND_HORIZON_HOURS,
  communityReferenceSchema,
  orderSelection,
} from "@/contracts/community";
import {
  COMMUNITY_ACTIONS,
  buildCommunityBrief,
  selectTrendWindow,
  type CommunitySourceInput,
} from "@/domain/community";
import { DICTIONARIES, type MessageKey } from "@/lib/i18n";

/**
 * The brief's facts, asserted against the same fixture Today renders.
 *
 * These tests are deliberately about what the brief *cannot* contain: a point that
 * is not in the fixture, a station that does not exist, an action with no source, or
 * a value computed between two published timestamps.
 */

const FIXTURE = JSON.parse(
  readFileSync(path.join(process.cwd(), "data/fixtures/mumbai-synthetic.json"), "utf8"),
) as {
  fixtureId: string;
  area: { id: string; label: string; resolution: string };
  generatedAt: string;
  observedAt: string;
  retrievedAt: string;
  interval: string;
  concentration: number;
  unit: string;
  confidence: "high" | "medium" | "low";
  source: { id: string; label: string; licence: string };
  limitations: string[];
  forecast: { at: string; value: number }[];
};

const REFERENCE = JSON.parse(
  readFileSync(path.join(process.cwd(), "data/reference/community-actions.json"), "utf8"),
) as unknown;

function source(overrides: Partial<CommunitySourceInput> = {}): CommunitySourceInput {
  return {
    area: {
      id: "mumbai",
      label: FIXTURE.area.label,
      resolution: FIXTURE.area.resolution,
    },
    unit: "µg/m³",
    interval: FIXTURE.interval,
    generatedAt: FIXTURE.generatedAt,
    observedAt: FIXTURE.observedAt,
    retrievedAt: FIXTURE.retrievedAt,
    sourceId: FIXTURE.source.id,
    sourceLabel: FIXTURE.source.label,
    licence: FIXTURE.source.licence,
    confidence: FIXTURE.confidence,
    demoProvenance: "synthetic",
    freshness: "fresh",
    limitationCodes: FIXTURE.limitations as CommunitySourceInput["limitationCodes"],
    forecast: FIXTURE.forecast,
    currency: "current",
    absenceReason: null,
    ...overrides,
  };
}

describe("community action library", () => {
  it("validates against its schema and covers every contracted id, once", () => {
    const parsed = communityReferenceSchema.parse(REFERENCE);
    expect(parsed.actions.map((action) => action.id)).toEqual([...COMMUNITY_ACTION_IDS]);
    expect(new Set(parsed.actions.map((action) => action.id)).size).toBe(parsed.actions.length);
  });

  it("cites one of the approved source ids for every action", () => {
    for (const action of COMMUNITY_ACTIONS) {
      expect(COMMUNITY_SOURCE_IDS).toContain(action.sourceId);
      expect(action.citation).toContain(COMMUNITY_SOURCES[action.sourceId].url);
      expect(action.citation.length).toBeGreaterThan(40);
    }
  });

  it("has a translation for every action title and reason, in both languages", () => {
    for (const action of COMMUNITY_ACTIONS) {
      for (const key of [action.titleKey, action.whyKey] as const as MessageKey[]) {
        expect(DICTIONARIES.en[key], `en ${key}`).toBeTruthy();
        expect(DICTIONARIES.hi[key], `hi ${key}`).toBeTruthy();
        expect(DICTIONARIES.hi[key]).not.toBe(DICTIONARIES.en[key]);
      }
    }
  });

  it("rejects a repeated id, an unknown property and an uncited source", () => {
    const base = communityReferenceSchema.parse(REFERENCE);
    expect(
      communityReferenceSchema.safeParse({
        ...base,
        actions: [...base.actions.slice(0, 7), base.actions[0]],
      }).success,
    ).toBe(false);
    expect(
      communityReferenceSchema.safeParse({
        ...base,
        actions: [{ ...base.actions[0], extra: true }, ...base.actions.slice(1)],
      }).success,
    ).toBe(false);
    expect(
      communityReferenceSchema.safeParse({
        ...base,
        actions: [{ ...base.actions[0], citation: "no link here" }, ...base.actions.slice(1)],
      }).success,
    ).toBe(false);
  });

  it("contains no accusation, report or ranking vocabulary in its reader-facing text", () => {
    const text = COMMUNITY_ACTIONS.flatMap((action) => [
      DICTIONARIES.en[action.titleKey as keyof typeof DICTIONARIES.en],
      DICTIONARIES.en[action.whyKey as keyof typeof DICTIONARIES.en],
      DICTIONARIES.hi[action.titleKey as keyof typeof DICTIONARIES.hi],
    ])
      .join(" ")
      .toLowerCase();
    for (const word of [
      "report",
      "complain",
      "fine him",
      "blame",
      "rank",
      "score",
      "leaderboard",
    ]) {
      expect(text).not.toContain(word);
    }
  });
});

describe("community brief — coverage facts", () => {
  it("states the regional grid, the 12-hour horizon and zero stations", () => {
    const brief = buildCommunityBrief(source());
    expect(brief.area).toEqual({ id: "mumbai", label: "Mumbai" });
    expect(brief.coverage).toMatchObject({
      scope: "regional-model-grid",
      resolution: "regional model grid",
      horizonHours: TREND_HORIZON_HOURS,
      periods: "1 h mean",
      modelRun: FIXTURE.generatedAt,
      hasStations: false,
      stationsConfigured: 0,
      forecastNotObserved: true,
    });
    expect(COMMUNITY_LIMITATION_CODES.every((code) => brief.limitationCodes.includes(code))).toBe(
      true,
    );
    expect(brief.selection).toEqual({ min: MIN_SELECTED_ACTIONS, max: MAX_SELECTED_ACTIONS });
    expect(brief.guidanceOnly).toBe(true);
  });

  it("omits a model run it does not have instead of inventing one", () => {
    const brief = buildCommunityBrief(source({ generatedAt: null }));
    expect(brief.coverage.modelRun).toBeNull();
  });

  it("keeps the source licence verbatim", () => {
    const brief = buildCommunityBrief(source());
    expect(brief.licence).toBe(FIXTURE.source.licence);
    expect(brief.provenance?.sourceLabel).toBe(FIXTURE.source.label);
    expect(brief.provenance?.observedAt).toBe(FIXTURE.forecast[0]?.at);
  });
});

describe("community brief — the trend", () => {
  it("uses only published fixture points, inside the 12-hour window", () => {
    const brief = buildCommunityBrief(source());
    expect(brief.trend.state).toBe("present");
    if (brief.trend.state !== "present") return;

    const published = new Set(FIXTURE.forecast.map((point) => `${point.at}:${point.value}`));
    for (const point of brief.trend.points) {
      expect(published.has(`${point.at}:${point.value}`)).toBe(true);
    }

    // Five published points (09Z, 12Z, 15Z, 18Z, 21Z); the 00Z point is outside 12 h.
    expect(brief.trend.points).toHaveLength(5);
    expect(brief.trend.points[4]?.at).toBe("2026-11-20T21:00:00.000Z");
    expect(brief.trend.stepHours).toBe(3);
    expect(brief.trend.unit).toBe("µg/m³");
    expect(brief.trend.horizonHours).toBe(12);
  });

  it("never interpolates: every timestamp is a published timestamp", () => {
    const brief = buildCommunityBrief(source());
    if (brief.trend.state !== "present") throw new Error("expected a trend");
    const publishedTimes = FIXTURE.forecast.map((point) => Date.parse(point.at));
    for (const point of brief.trend.points) {
      expect(publishedTimes).toContain(Date.parse(point.at));
    }
    // Consecutive gaps are the source cadence, not an averaged 2.5 h.
    expect(brief.trend.points).toHaveLength(selectTrendWindow(FIXTURE.forecast).length);
  });

  it("shows no trend for an expired sample, and keeps the library", () => {
    const brief = buildCommunityBrief(
      source({ currency: "expired", freshness: "expired", absenceReason: "observation_expired" }),
    );
    expect(brief.trend).toEqual({ state: "absent", reason: "observation_expired" });
    expect(brief.actions).toHaveLength(COMMUNITY_ACTION_IDS.length);
    expect(brief.provenance).not.toBeNull();
  });

  it("shows no trend when the source is unavailable", () => {
    const brief = buildCommunityBrief(source({ currency: "unavailable", forecast: [] }));
    expect(brief.trend).toEqual({ state: "absent", reason: "source_unavailable" });
    expect(brief.actions).toHaveLength(COMMUNITY_ACTION_IDS.length);
  });

  it("refuses a window with too few published points", () => {
    const brief = buildCommunityBrief(source({ forecast: FIXTURE.forecast.slice(0, 2) }));
    expect(brief.trend).toEqual({ state: "absent", reason: "no_published_points" });
  });

  it("is a pure function of its input", () => {
    expect(buildCommunityBrief(source())).toEqual(buildCommunityBrief(source()));
  });
});

describe("community brief — what must not exist", () => {
  it("carries no ward, street, building, station or per-person precision", () => {
    const brief = buildCommunityBrief(source());
    const keys = Object.keys(brief).join(" ").toLowerCase();
    for (const forbidden of ["ward", "street", "building", "stationname", "pincode", "resident"]) {
      expect(keys).not.toContain(forbidden);
    }
    expect(JSON.stringify(brief)).not.toMatch(/one of|capital of/i);
  });

  it("carries no score, rank, recommendation or effect size", () => {
    const text = JSON.stringify(buildCommunityBrief(source()));
    for (const field of [
      '"score"',
      '"rank"',
      '"winner"',
      '"recommended"',
      '"percent"',
      '"saving"',
    ]) {
      expect(text).not.toContain(field);
    }
  });

  it("exposes exactly one area", () => {
    expect([...COMMUNITY_AREAS]).toEqual(["mumbai"]);
  });
});

describe("orderSelection", () => {
  const brief = buildCommunityBrief(source());

  it("keeps library order rather than click order", () => {
    expect(orderSelection(brief, [COMMUNITY_ACTION_IDS[4]!, COMMUNITY_ACTION_IDS[0]!])).toEqual([
      COMMUNITY_ACTION_IDS[0]!,
      COMMUNITY_ACTION_IDS[4]!,
    ]);
  });

  it("drops duplicates", () => {
    expect(orderSelection(brief, [COMMUNITY_ACTION_IDS[1]!, COMMUNITY_ACTION_IDS[1]!])).toEqual([
      COMMUNITY_ACTION_IDS[1]!,
    ]);
  });

  it("refuses an unknown id or more than three actions", () => {
    expect(() => orderSelection(brief, ["community/not-an-action"])).toThrow(/Unknown/);
    expect(() => orderSelection(brief, [...COMMUNITY_ACTION_IDS])).toThrow(/at most/);
  });
});
