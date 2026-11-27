import { describe, expect, it } from "vitest";
import { ANCHOR_SELECTION_RULE, type JourneyForecast } from "@/contracts/journey";
import { MAX_ANCHOR_DISTANCE_MINUTES } from "@/contracts/journey";
import {
  EXPOSURE_FORMULA,
  compareJourneys,
  exposureOpportunity,
  forecastCoverage,
  indiaDateTime,
  indiaDepartureIso,
  isWithinCoverage,
  nearestAnchor,
} from "@/domain/journey";

/**
 * Exposure opportunity (Phase 3.2-a corrections, ADR-029).
 *
 * The rule under test: the ordinal is the CPCB **PM2.5 concentration category** of
 * the *nearest published forecast anchor to the departure instant*, carried for
 * the stated minutes. Selection is in absolute time (never hour-of-day), nothing
 * is interpolated, a departure outside the forecast's coverage is a typed absence,
 * and nothing becomes a dose.
 */

const SOURCE = {
  sourceId: "open-meteo-cams",
  sourceLabel: "CAMS regional forecast",
  resolution: "regional model grid",
  observedAt: "2026-11-20T08:00:00.000Z",
  isDemo: true,
};

/** The fixture's real series: 3-hourly UTC points → 14:30, 17:30 … 05:30 IST. */
const FIXTURE_TIMES = [
  "2026-11-20T09:00:00.000Z",
  "2026-11-20T12:00:00.000Z",
  "2026-11-20T15:00:00.000Z",
  "2026-11-20T18:00:00.000Z",
  "2026-11-20T21:00:00.000Z",
  "2026-11-21T00:00:00.000Z",
];

function forecast(
  values: readonly number[] = [62, 58, 71, 80, 66, 55],
  freshness: JourneyForecast["freshness"] = "fresh",
  times: readonly string[] = FIXTURE_TIMES,
): JourneyForecast {
  return {
    points: values.map((value, index) => ({ at: times[index]!, value })),
    pollutant: "pm2_5",
    unit: "µg/m³",
    source: SOURCE,
    freshness,
  };
}

const present = (value: number) =>
  exposureOpportunity({
    departureAt: FIXTURE_TIMES[0]!,
    minutes: 25,
    forecast: forecast([value]),
  });

describe("journey exposure — India-local rendering", () => {
  it("reads the date and time in Asia/Kolkata, not the UTC fields in the string", () => {
    expect(indiaDateTime("2026-11-20T09:00:00.000Z")).toEqual({
      date: "2026-11-20",
      time: "14:30",
    });
    // 18:30Z is 00:00 IST on the *next* day: the date must roll over too.
    expect(indiaDateTime("2026-11-20T18:30:00.000Z")).toEqual({
      date: "2026-11-21",
      time: "00:00",
    });
    // A timestamp that already carries +05:30 reads the same wall clock.
    expect(indiaDateTime("2026-11-21T00:00:00+05:30")).toEqual({
      date: "2026-11-21",
      time: "00:00",
    });
    // 2026-11-21T00:00Z is 05:30 IST — same instant as the previous line.
    expect(indiaDateTime("2026-11-21T00:00:00.000Z")).toEqual({
      date: "2026-11-21",
      time: "05:30",
    });
  });
});

describe("journey exposure — India-local departure encoding", () => {
  it("encodes an India-local date and time with an explicit +05:30 offset", () => {
    expect(indiaDepartureIso("2026-11-20", "14:30")).toBe("2026-11-20T14:30:00+05:30");
    expect(indiaDepartureIso("2026-11-20", "14:30:00")).toBe("2026-11-20T14:30:00+05:30");
    expect(indiaDepartureIso("2026-11-21", "00:00")).toBe("2026-11-21T00:00:00+05:30");
  });

  it("renders the same India-local time from three different valid offsets", () => {
    // One instant, three spellings: 09:00Z, 14:30+05:30, 01:00-08:00.
    for (const iso of [
      "2026-11-20T09:00:00.000Z",
      "2026-11-20T14:30:00+05:30",
      "2026-11-20T01:00:00-08:00",
    ]) {
      expect(indiaDateTime(iso)).toEqual({ date: "2026-11-20", time: "14:30" });
    }
    // The picker's encoding is one of those spellings and reads back identically.
    expect(indiaDateTime(indiaDepartureIso("2026-11-20", "14:30"))).toEqual({
      date: "2026-11-20",
      time: "14:30",
    });
  });
});

describe("journey exposure — forecast coverage", () => {
  it("reports the first and last published instants, not a assumed window", () => {
    const coverage = forecastCoverage(forecast().points);
    expect(coverage).toEqual({ from: FIXTURE_TIMES[0], to: FIXTURE_TIMES[5] });
    expect(forecastCoverage([])).toBeNull();
  });

  it("includes both edges of the coverage window", () => {
    const points = forecast().points;
    expect(isWithinCoverage(points, FIXTURE_TIMES[0]!)).toBe(true);
    expect(isWithinCoverage(points, FIXTURE_TIMES[5]!)).toBe(true);
    expect(isWithinCoverage(points, "2026-11-20T08:59:00.000Z")).toBe(false);
    expect(isWithinCoverage(points, "2026-11-21T00:01:00.000Z")).toBe(false);
    expect(isWithinCoverage([], FIXTURE_TIMES[0]!)).toBe(false);
  });
});

describe("journey exposure — nearest anchor in absolute time", () => {
  it("selects the point nearest the departure instant", () => {
    // 13:50Z is 10 min before the 12:00Z anchor? No: 100 min after it, 80 min
    // before the next one — so the 15:00Z point wins.
    const anchor = nearestAnchor(forecast().points, "2026-11-20T13:50:00.000Z");
    expect(anchor?.point.at).toBe("2026-11-20T15:00:00.000Z");
    expect(anchor?.minutesFromDeparture).toBe(70);
  });

  it("does not wrap across midnight (23:30 and 00:30 are two hours apart)", () => {
    const points = [
      { at: "2026-11-20T18:00:00.000Z", value: 80 }, // 23:30 IST
      { at: "2026-11-20T19:00:00.000Z", value: 90 }, // 00:30 IST next day
    ];
    // 00:10 IST — 40 min after the second point, 2 h 40 min after the first.
    const anchor = nearestAnchor(points, "2026-11-20T18:40:00.000Z");
    expect(anchor?.point.at).toBe("2026-11-20T19:00:00.000Z");
    expect(anchor?.minutesFromDeparture).toBe(20);
  });

  it("never uses hour-of-day arithmetic across dates", () => {
    // Two points share the India hour 05:30 but sit a day apart. A departure at
    // 05:30 on the second day must pick the second day's point.
    const points = [
      { at: "2026-11-20T00:00:00.000Z", value: 40 },
      { at: "2026-11-21T00:00:00.000Z", value: 70 },
    ];
    const anchor = nearestAnchor(points, "2026-11-21T00:00:00.000Z");
    expect(anchor?.point.at).toBe("2026-11-21T00:00:00.000Z");
    expect(anchor?.minutesFromDeparture).toBe(0);
  });

  it("breaks an exact tie with the earlier timestamp, in either point order", () => {
    const early = { at: "2026-11-20T12:00:00.000Z", value: 58 };
    const late = { at: "2026-11-20T14:00:00.000Z", value: 71 };
    // 13:00Z is exactly 60 minutes from both.
    expect(nearestAnchor([early, late], "2026-11-20T13:00:00.000Z")?.point).toEqual(early);
    expect(nearestAnchor([late, early], "2026-11-20T13:00:00.000Z")?.point).toEqual(early);
  });

  it("resolves a repeated local clock hour by timestamp, not by wall clock", () => {
    // 00:00Z and 03:00Z on different days are both 05:30 IST. A tie between them
    // cannot happen at an instant between them, so assert the nearer one wins.
    const first = { at: "2026-11-20T00:00:00.000Z", value: 40 };
    const second = { at: "2026-11-21T00:00:00.000Z", value: 70 };
    expect(nearestAnchor([first, second], "2026-11-20T23:00:00.000Z")?.point).toEqual(second);
    expect(nearestAnchor([first, second], "2026-11-20T01:00:00.000Z")?.point).toEqual(first);
  });

  it("returns null for an empty series and rejects an unparseable instant", () => {
    expect(nearestAnchor([], FIXTURE_TIMES[0]!)).toBeNull();
    expect(nearestAnchor(forecast().points, "not-a-date")).toBeNull();
  });
});

describe("journey exposure — CPCB PM2.5 category boundaries", () => {
  const cases: [number, number, string][] = [
    [0, 1, "good"],
    [30, 1, "good"],
    [30.5, 2, "satisfactory"],
    [31, 2, "satisfactory"],
    [60, 2, "satisfactory"],
    [61, 3, "moderate"],
    [90, 3, "moderate"],
    [91, 4, "poor"],
    [120, 4, "poor"],
    [121, 5, "veryPoor"],
    [250, 5, "veryPoor"],
    [250.5, 6, "severe"],
    [251, 6, "severe"],
    [900, 6, "severe"],
  ];

  for (const [value, band, nameKey] of cases) {
    it(`maps ${value} µg/m³ to band ${band} (${nameKey})`, () => {
      const result = present(value);
      if (result.state !== "present") throw new Error("expected a present exposure");
      expect(result.bandOrdinal).toBe(band);
      expect(result.bandNameKey).toBe(nameKey);
      expect(result.bandBasis).toBe("CPCB PM2.5 concentration category");
    });
  }

  it("does not classify 62 µg/m³ as the second band (the old index mapping)", () => {
    const result = present(62);
    if (result.state !== "present") throw new Error("expected a present exposure");
    expect(result.bandOrdinal).toBe(3);
    expect(result.bandNameKey).toBe("moderate");
  });
});

describe("journey exposure — the stated journey and anchor", () => {
  it("carries the journey minutes unchanged and preserves the anchor instant", () => {
    const result = exposureOpportunity({
      departureAt: "2026-11-20T09:05:00.000Z",
      minutes: 45,
      forecast: forecast(),
    });
    if (result.state !== "present") throw new Error("expected a present exposure");
    expect(result.minutes).toBe(45);
    expect(result.anchor.at).toBe("2026-11-20T09:00:00.000Z");
    expect(result.anchor.value).toBe(62);
    expect(result.anchor.unit).toBe("µg/m³");
    expect(result.anchor.pollutant).toBe("pm2_5");
    expect(result.anchor.minutesFromDeparture).toBe(5);
    expect(result.anchor.localDate).toBe("2026-11-20");
    expect(result.anchor.localTime).toBe("14:30");
    expect(result.scope).toBe("journey");
  });

  it("states its scope, formula and limitations on every present result", () => {
    const result = present(62);
    if (result.state !== "present") throw new Error("expected a present exposure");
    expect(result.scope).toBe("journey");
    expect(result.formula).toContain("nearest");
    expect(result.formula).toContain(ANCHOR_SELECTION_RULE);
    expect(result.limitationCodes).toEqual([
      "three_hourly_forecast",
      "regional_not_route",
      "cpcb_24h_reference_3h_forecast",
    ]);
    expect(EXPOSURE_FORMULA.toLowerCase()).not.toContain("dose of");
  });

  it("never interpolates: a between-point departure returns a published value", () => {
    // 13:10Z is 70 min from 12:00Z (58) and 110 min from 15:00Z (71). An
    // interpolated answer would be ~61.6; the published nearest point is 58.
    const result = exposureOpportunity({
      departureAt: "2026-11-20T13:10:00.000Z",
      minutes: 30,
      forecast: forecast(),
    });
    if (result.state !== "present") throw new Error("expected a present exposure");
    expect(result.anchor.value).toBe(58);
    expect(result.anchor.at).toBe("2026-11-20T12:00:00.000Z");
    expect([58, 71]).toContain(result.anchor.value);
  });

  it("contains no dose, intake, risk or health vocabulary", () => {
    const result = present(80);
    if (result.state !== "present") throw new Error("expected a present exposure");
    // Scan everything except the formula sentence that exists to refuse them.
    const payload: Record<string, unknown> = { ...result };
    delete payload.formula;
    const text = JSON.stringify(payload).toLowerCase();
    for (const word of ["dose", "inhale", "intake", "personal risk", "health"]) {
      expect(text).not.toContain(word);
    }
  });
});

describe("journey exposure — typed absences", () => {
  it("treats a missing duration as insufficient input, never as zero minutes", () => {
    const result = exposureOpportunity({
      departureAt: FIXTURE_TIMES[0]!,
      minutes: undefined,
      forecast: forecast(),
    });
    expect(result).toEqual({
      state: "absent",
      reason: "insufficient_input",
      limitationCodes: [
        "three_hourly_forecast",
        "regional_not_route",
        "cpcb_24h_reference_3h_forecast",
      ],
    });
  });

  it("puts insufficient input before a provider problem", () => {
    const result = exposureOpportunity({
      departureAt: FIXTURE_TIMES[0]!,
      minutes: undefined,
      forecast: null,
    });
    expect(result.state === "absent" && result.reason).toBe("insufficient_input");
  });

  it("distinguishes a missing snapshot from a provider that is unavailable", () => {
    const missing = exposureOpportunity({
      departureAt: FIXTURE_TIMES[0]!,
      minutes: 20,
      forecast: null,
    });
    const unavailable = exposureOpportunity({
      departureAt: FIXTURE_TIMES[0]!,
      minutes: 20,
      forecast: forecast([62], "unavailable"),
    });
    expect(missing.state === "absent" && missing.reason).toBe("source_unavailable");
    expect(unavailable.state === "absent" && unavailable.reason).toBe("source_unavailable");
  });

  it("distinguishes an expired snapshot from an empty series", () => {
    const expired = exposureOpportunity({
      departureAt: FIXTURE_TIMES[0]!,
      minutes: 20,
      forecast: forecast([62], "expired"),
    });
    const empty = exposureOpportunity({
      departureAt: FIXTURE_TIMES[0]!,
      minutes: 20,
      forecast: { ...forecast(), points: [] },
    });
    expect(expired.state === "absent" && expired.reason).toBe("observation_expired");
    expect(empty.state === "absent" && empty.reason).toBe("no_observation");
  });

  it("still uses a stale snapshot: freshness is a warning, not an absence", () => {
    const result = exposureOpportunity({
      departureAt: FIXTURE_TIMES[0]!,
      minutes: 20,
      forecast: forecast([62], "stale"),
    });
    expect(result.state).toBe("present");
  });

  it("returns outside_forecast_coverage before the first and after the last point", () => {
    const before = exposureOpportunity({
      departureAt: "2026-11-20T08:59:59.000Z",
      minutes: 20,
      forecast: forecast(),
    });
    const after = exposureOpportunity({
      departureAt: "2026-11-21T00:00:01.000Z",
      minutes: 20,
      forecast: forecast(),
    });
    expect(before.state === "absent" && before.reason).toBe("outside_forecast_coverage");
    expect(after.state === "absent" && after.reason).toBe("outside_forecast_coverage");
  });

  it("accepts a departure exactly at either edge of coverage", () => {
    const first = exposureOpportunity({
      departureAt: FIXTURE_TIMES[0]!,
      minutes: 20,
      forecast: forecast(),
    });
    const last = exposureOpportunity({
      departureAt: FIXTURE_TIMES[5]!,
      minutes: 20,
      forecast: forecast(),
    });
    expect(first.state).toBe("present");
    expect(last.state).toBe("present");
  });

  it("accepts an anchor exactly at the maximum distance and refuses one further away", () => {
    // Points 4 h apart: a departure 90 min after the first is exactly at the limit.
    const sparse = [
      { at: "2026-11-20T00:00:00.000Z", value: 62 },
      { at: "2026-11-20T04:00:00.000Z", value: 80 },
    ];
    const atLimit = exposureOpportunity({
      departureAt: "2026-11-20T01:30:00.000Z",
      minutes: 20,
      forecast: { ...forecast(), points: sparse },
    });
    expect(atLimit.state).toBe("present");
    if (atLimit.state !== "present") throw new Error("expected a present exposure");
    expect(atLimit.anchor.minutesFromDeparture).toBe(MAX_ANCHOR_DISTANCE_MINUTES);

    // 91 minutes from the first and 149 from the second: a gap, not an anchor.
    const beyond = exposureOpportunity({
      departureAt: "2026-11-20T01:31:00.000Z",
      minutes: 20,
      forecast: { ...forecast(), points: sparse },
    });
    expect(beyond.state).toBe("absent");
    if (beyond.state !== "absent") throw new Error("expected an absent exposure");
    expect(beyond.reason).toBe("forecast_gap");
  });

  it("never extrapolates past the coverage edge to reach a nearer-looking point", () => {
    // One point only: a departure after it is out of coverage, not a 0-minute match.
    const single = [{ at: "2026-11-20T09:00:00.000Z", value: 62 }];
    const after = exposureOpportunity({
      departureAt: "2026-11-20T09:30:00.000Z",
      minutes: 20,
      forecast: { ...forecast(), points: single },
    });
    expect(after.state === "absent" && after.reason).toBe("outside_forecast_coverage");
  });

  it("rejects an unparseable departure instant at the contract boundary", () => {
    expect(() =>
      compareJourneys({
        input: {
          distanceKm: 4,
          minutes: 20,
          modes: ["walk", "bus"],
          departureAt: "2026-11-20 14:30",
        },
        forecast: forecast(),
      }),
    ).toThrow();
  });
});
