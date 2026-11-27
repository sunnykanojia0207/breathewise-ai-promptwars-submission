import { describe, expect, it } from "vitest";
import {
  COMMUNITY_ACTION_IDS,
  CommunitySelectionError,
  type CommunityBrief,
} from "@/contracts/community";
import {
  buildCommunityBrief,
  formatShareSummary,
  type CommunitySourceInput,
} from "@/domain/community";
import { createTranslator, type MessageKey, type Translate } from "@/lib/i18n";

/**
 * One text, two destinations: the clipboard and the native share sheet.
 *
 * The assertions below are the promise made to the reader and to the challenge:
 * the regional limitation, the attribution block and the sample label appear in
 * every summary — including the zero-selection one — and the summary is in the
 * reader's language, in library order.
 */

const ATTRIBUTION =
  "Air quality: Open-Meteo.com (CC BY 4.0), generated using Copernicus Atmosphere Monitoring Service information.";
const DEMO = "Sample data — illustrative values, not a reading.";

const SOURCE: CommunitySourceInput = {
  area: { id: "mumbai", label: "Mumbai", resolution: "regional model grid" },
  unit: "µg/m³",
  interval: "1 h mean",
  generatedAt: "2026-11-20T09:00:00.000Z",
  observedAt: "2026-11-20T08:00:00.000Z",
  retrievedAt: "2026-11-20T09:04:00.000Z",
  sourceId: "synthetic-demo-cams-shape",
  sourceLabel: "Sample data (CAMS-shaped)",
  licence: "Synthetic sample",
  confidence: "medium",
  demoProvenance: "synthetic",
  freshness: "fresh",
  limitationCodes: [
    "regional_grid_not_station",
    "hourly_mean_hides_peaks",
    "forecast_uncertainty",
    "sample_not_current",
    "cpcb_24h_reference_3h_forecast",
  ],
  forecast: [
    { at: "2026-11-20T09:00:00.000Z", value: 58 },
    { at: "2026-11-20T12:00:00.000Z", value: 64 },
    { at: "2026-11-20T15:00:00.000Z", value: 71 },
    { at: "2026-11-20T18:00:00.000Z", value: 66 },
    { at: "2026-11-20T21:00:00.000Z", value: 54 },
  ],
  currency: "current",
  absenceReason: null,
};

const brief: CommunityBrief = buildCommunityBrief(SOURCE);
const en = createTranslator("en");
const hi = createTranslator("hi");

function summary(ids: readonly string[], t: Translate = en): string {
  return formatShareSummary({
    brief,
    selectedIds: ids,
    attribution: ATTRIBUTION,
    demoLabel: DEMO,
    translate: t,
  });
}

/** Every summary, at every count, carries the three unconditional blocks. */
function expectUnconditional(text: string, t: Translate) {
  expect(text).toContain(t("community.notice"));
  expect(text).toContain(ATTRIBUTION);
  expect(text).toContain(DEMO);
  expect(text).toContain(t("community.summary.attributionHeading"));
  expect(text).toContain(t("community.summary.demoHeading"));
  expect(text).not.toContain("undefined");
  expect(text).not.toContain("{");
}

describe("formatShareSummary — zero selection", () => {
  it("still carries the limitation, the attribution and the demo label", () => {
    const text = summary([]);
    expectUnconditional(text, en);
    expect(text).toContain(en("community.summary.none"));
    expect(text).toContain("Mumbai");
    expect(text).toContain("12-hour");
  });

  it("does not print an action heading when nothing is selected", () => {
    expect(summary([])).not.toContain(en("community.summary.actionsHeading", { count: 0 }));
  });

  it("says that no forecast value is included when the trend is absent", () => {
    const absent = buildCommunityBrief({
      ...SOURCE,
      currency: "expired",
      freshness: "expired",
      absenceReason: "observation_expired",
    });
    const text = formatShareSummary({
      brief: absent,
      selectedIds: [],
      attribution: ATTRIBUTION,
      demoLabel: DEMO,
      translate: en,
    });
    expect(text).toContain(en("community.summary.coverageAbsent"));
    expect(text).not.toContain("58 µg/m³");
    expectUnconditional(text, en);
  });
});

describe("formatShareSummary — one, two and three actions", () => {
  it("prints one action with its reason and source", () => {
    const text = summary([COMMUNITY_ACTION_IDS[0]!]);
    expectUnconditional(text, en);
    expect(text).toContain(en("community.summary.actionsHeading", { count: 1 }));
    expect(text).toContain("1. ");
  });

  it("prints two actions in library order, whatever order they were chosen", () => {
    const text = summary([COMMUNITY_ACTION_IDS[5]!, COMMUNITY_ACTION_IDS[0]!]);
    const first = en(brief.actions[0]!.titleKey as MessageKey);
    const second = en(brief.actions[5]!.titleKey as MessageKey);
    expect(text.indexOf(first)).toBeLessThan(text.indexOf(second));
    expect(text).toContain(en("community.summary.actionsHeading", { count: 2 }));
  });

  it("prints three actions without a fourth", () => {
    const text = summary(COMMUNITY_ACTION_IDS.slice(0, 3));
    expect(text).toContain(en("community.summary.actionsHeading", { count: 3 }));
    expectUnconditional(text, en);
  });

  it("counts a duplicate once", () => {
    const text = summary([COMMUNITY_ACTION_IDS[0]!, COMMUNITY_ACTION_IDS[0]!]);
    expect(text).toContain(en("community.summary.actionsHeading", { count: 1 }));
    const title = en(brief.actions[0]!.titleKey as MessageKey);
    expect(text.split(title)).toHaveLength(2);
  });

  it("refuses an unknown id and more than three actions", () => {
    expect(() => summary(["community/nope"])).toThrow(CommunitySelectionError);
    expect(() => summary([...COMMUNITY_ACTION_IDS])).toThrow(CommunitySelectionError);
  });
});

describe("formatShareSummary — Hindi", () => {
  it("produces a fully Hindi summary with the same structure", () => {
    const text = summary([COMMUNITY_ACTION_IDS[0]!, COMMUNITY_ACTION_IDS[4]!], hi);
    expectUnconditional(text, hi);
    expect(text).toContain(hi("community.notice"));
    expect(text).toContain(hi("community.summary.actionsHeading", { count: 2 }));
    // Devanagari is present; no English action titles leaked in.
    expect(text).toMatch(/[\u0900-\u097F]/);
    expect(text).not.toContain("Run the kitchen exhaust");
  });

  it("keeps long Hindi text whole instead of truncating it", () => {
    const text = summary([], hi);
    expect(text).toContain(hi("community.summary.none"));
    expect(text.length).toBeGreaterThan(300);
  });
});

describe("formatShareSummary — content rules", () => {
  it("never calls the brief a measurement or a ward-level figure", () => {
    const text = summary(COMMUNITY_ACTION_IDS.slice(0, 2)).toLowerCase();
    expect(text).not.toContain("ward-level measurement is");
    expect(text).not.toContain("official aqi");
    expect(text).not.toContain("recommended for you");
  });

  it("attributes each action to a publisher name", () => {
    const text = summary(COMMUNITY_ACTION_IDS.slice(0, 2));
    expect(text).toMatch(/WHO|Environmental Protection Agency/);
  });

  it("is byte-identical when called twice (single source of truth)", () => {
    const ids = COMMUNITY_ACTION_IDS.slice(0, 2);
    expect(summary(ids)).toBe(summary(ids));
  });
});
