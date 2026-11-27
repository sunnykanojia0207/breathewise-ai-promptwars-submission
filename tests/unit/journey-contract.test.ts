import { describe, expect, it } from "vitest";
import {
  ANCHOR_SELECTION_RULE,
  DISPLAY_TIME_ZONE,
  EMISSIONS_ABSENCE_REASON,
  EXPOSURE_ABSENCE_REASONS,
  JOURNEY_DIMENSIONS,
  JOURNEY_LIMITATION_CODES,
  JOURNEY_MODES,
  MAX_ANCHOR_DISTANCE_MINUTES,
  MODES_MAX,
  MODES_MIN,
  PRESELECTED_MODE,
  departureAtSchema,
  exposureOpportunitySchema,
  journeyCompareInputSchema,
  journeyCompareOutputSchema,
  journeyForecastSchema,
} from "@/contracts/journey";
import { TRAVEL } from "@/contracts/household";
import { CONCENTRATION_BAND_BASIS } from "@/contracts/air-quality";

/**
 * Journey contracts (Phase 3.2-a corrections, ADR-029).
 *
 * The contract is the place where a future edit has to argue with a test before it
 * can add a score, a summed fare, an emissions number or an hour-of-day anchor.
 */

const MINIMAL_INPUT = {
  distanceKm: 4,
  modes: ["walk", "bus"],
  departureAt: "2026-11-20T14:30:00+05:30",
};

const FORECAST = {
  points: [
    { at: "2026-11-20T09:00:00.000Z", value: 62 },
    { at: "2026-11-20T12:00:00.000Z", value: 58 },
    { at: "2026-11-20T15:00:00.000Z", value: 71 },
  ],
  pollutant: "pm2_5",
  unit: "µg/m³",
  source: {
    sourceId: "open-meteo-cams",
    sourceLabel: "CAMS regional forecast",
    resolution: "regional model grid",
    observedAt: "2026-11-20T08:00:00.000Z",
    isDemo: true,
  },
  freshness: "fresh",
};

const PRESENT_EXPOSURE = {
  state: "present",
  bandOrdinal: 3,
  bandNameKey: "moderate",
  bandBasis: "CPCB PM2.5 concentration category",
  bandIndicative: true,
  minutes: 25,
  anchor: {
    at: "2026-11-20T09:00:00.000Z",
    value: 62,
    unit: "µg/m³",
    pollutant: "pm2_5",
    localDate: "2026-11-20",
    localTime: "14:30",
    minutesFromDeparture: 0,
  },
  scope: "journey",
  formula: "Exposure opportunity = the CPCB PM2.5 concentration category of the nearest point.",
  limitationCodes: ["three_hourly_forecast", "regional_not_route"],
};

const OUTPUT = {
  distanceKm: 4,
  departureAt: "2026-11-20T14:30:00+05:30",
  minutes: 25,
  durationSource: "user-provided",
  exposureScope: "journey",
  exposure: PRESENT_EXPOSURE,
  modes: [
    {
      mode: "walk",
      emissions: {
        state: "unavailable",
        reason: "no_verified_factor",
        limitationCodes: ["no_emissions_factor"],
      },
      cost: { state: "not-modelled", currency: "INR" },
    },
    {
      mode: "bus",
      emissions: {
        state: "unavailable",
        reason: "no_verified_factor",
        limitationCodes: ["no_emissions_factor"],
      },
      cost: { state: "provided", currency: "INR", amountInr: 12 },
    },
  ],
  pairs: [
    {
      a: "walk",
      b: "bus",
      exposure: { state: "not-comparable", reason: "regional_not_route" },
      emissions: {
        state: "unavailable",
        reason: "no_verified_factor",
        limitationCodes: ["no_emissions_factor"],
      },
      cost: { state: "not-modelled", currency: "INR" },
    },
  ],
  formula:
    "Each mode reports two separate dimensions beside one journey-level exposure opportunity.",
  limitationCodes: [...JOURNEY_LIMITATION_CODES],
};

describe("journey vocabulary", () => {
  it("pins the seven canonical modes", () => {
    expect([...JOURNEY_MODES]).toEqual([
      "walk",
      "cycle",
      "two-wheeler",
      "bus",
      "train",
      "metro",
      "car",
    ]);
    expect(MODES_MIN).toBe(2);
    expect(MODES_MAX).toBe(4);
  });

  it("keeps the three dimension names and orders them exposure first", () => {
    expect([...JOURNEY_DIMENSIONS]).toEqual(["exposure", "emissions", "cost"]);
  });

  it("maps every household travel answer 1:1 onto the same list", () => {
    expect(Object.keys(PRESELECTED_MODE).sort()).toEqual([...TRAVEL].sort());
    for (const mode of Object.values(PRESELECTED_MODE)) {
      expect(JOURNEY_MODES).toContain(mode);
    }
    expect(PRESELECTED_MODE.train).toBe("train");
  });

  it("pins the absence reasons, including the coverage one", () => {
    expect([...EXPOSURE_ABSENCE_REASONS]).toEqual([
      "insufficient_input",
      "no_observation",
      "observation_expired",
      "outside_forecast_coverage",
      "forecast_gap",
      "source_unavailable",
    ]);
    expect(EMISSIONS_ABSENCE_REASON).toBe("no_verified_factor");
    expect([...JOURNEY_LIMITATION_CODES]).toContain("mode_duration_unavailable");
  });

  it("states the anchor rule in absolute time and refuses interpolation", () => {
    expect(ANCHOR_SELECTION_RULE).toContain("nearest the departure instant");
    expect(ANCHOR_SELECTION_RULE).toContain("absolute difference between timestamps");
    expect(ANCHOR_SELECTION_RULE).toContain("earlier timestamp");
    expect(ANCHOR_SELECTION_RULE).toContain("outside the forecast's coverage");
    expect(ANCHOR_SELECTION_RULE).toContain("no value is ever interpolated");
    expect(ANCHOR_SELECTION_RULE).toContain("90 minutes is a forecast gap");
    expect(ANCHOR_SELECTION_RULE).not.toContain("hour of the day");
    expect(DISPLAY_TIME_ZONE).toBe("Asia/Kolkata");
    expect(MAX_ANCHOR_DISTANCE_MINUTES).toBe(90);
  });

  it("carries the averaging limitation and an ordinal, never an index", () => {
    expect([...JOURNEY_LIMITATION_CODES]).toContain("cpcb_24h_reference_3h_forecast");
    expect(PRESENT_EXPOSURE.bandBasis).toBe(CONCENTRATION_BAND_BASIS);
    expect(exposureOpportunitySchema.safeParse(PRESENT_EXPOSURE).success).toBe(true);
    // A category position is 1–6; an index-shaped field name is rejected.
    expect(
      exposureOpportunitySchema.safeParse({ ...PRESENT_EXPOSURE, bandOrdinal: 0 }).success,
    ).toBe(false);
    expect(
      exposureOpportunitySchema.safeParse({ ...PRESENT_EXPOSURE, bandOrdinal: 7 }).success,
    ).toBe(false);
    expect(exposureOpportunitySchema.safeParse({ ...PRESENT_EXPOSURE, index: 3 }).success).toBe(
      false,
    );
    expect(
      exposureOpportunitySchema.safeParse({ ...PRESENT_EXPOSURE, bandIndicative: false }).success,
    ).toBe(false);
  });

  it("refuses an anchor further than the maximum distance", () => {
    const anchored = {
      ...PRESENT_EXPOSURE,
      anchor: { ...PRESENT_EXPOSURE.anchor, minutesFromDeparture: 90 },
    };
    expect(exposureOpportunitySchema.safeParse(anchored).success).toBe(true);
    const tooFar = {
      ...PRESENT_EXPOSURE,
      anchor: { ...PRESENT_EXPOSURE.anchor, minutesFromDeparture: 91 },
    };
    expect(exposureOpportunitySchema.safeParse(tooFar).success).toBe(false);
  });
});

describe("departure instant", () => {
  it("accepts an ISO 8601 instant with an explicit offset", () => {
    for (const value of [
      "2026-11-20T14:30:00+05:30",
      "2026-11-20T09:00:00Z",
      "2026-11-20T09:00:00.000Z",
      "2026-11-20T14:30Z",
      "2026-11-20T14:30:00-08:00",
    ]) {
      expect(departureAtSchema.safeParse(value).success).toBe(true);
    }
  });

  it("rejects a date-only, local-only or malformed instant", () => {
    for (const value of [
      "2026-11-20",
      "2026-11-20T14:30",
      "2026-11-20T14:30:00",
      "14:30",
      "2026-11-20 14:30",
      "not-a-date",
      "2026-13-40T99:99:00Z",
    ]) {
      expect(departureAtSchema.safeParse(value).success).toBe(false);
    }
  });

  it("is required by the comparison input", () => {
    expect(journeyCompareInputSchema.safeParse(MINIMAL_INPUT).success).toBe(true);
    expect(
      journeyCompareInputSchema.safeParse({ distanceKm: 4, modes: ["walk", "bus"] }).success,
    ).toBe(false);
  });
});

describe("comparison input", () => {
  it("accepts the minimal body and a full one", () => {
    expect(journeyCompareInputSchema.safeParse(MINIMAL_INPUT).success).toBe(true);
    expect(
      journeyCompareInputSchema.safeParse({
        ...MINIMAL_INPUT,
        minutes: 30,
        fares: { bus: 12 },
      }).success,
    ).toBe(true);
  });

  it("bounds distance and duration at the exact edges", () => {
    expect(journeyCompareInputSchema.safeParse({ ...MINIMAL_INPUT, distanceKm: 0.1 }).success).toBe(
      true,
    );
    expect(journeyCompareInputSchema.safeParse({ ...MINIMAL_INPUT, distanceKm: 100 }).success).toBe(
      true,
    );
    for (const distanceKm of [0, 0.05, 101, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(journeyCompareInputSchema.safeParse({ ...MINIMAL_INPUT, distanceKm }).success).toBe(
        false,
      );
    }
    expect(journeyCompareInputSchema.safeParse({ ...MINIMAL_INPUT, minutes: 0 }).success).toBe(
      true,
    );
    expect(journeyCompareInputSchema.safeParse({ ...MINIMAL_INPUT, minutes: 720 }).success).toBe(
      true,
    );
    for (const minutes of [-1, 721, 12.5, Number.NaN]) {
      expect(journeyCompareInputSchema.safeParse({ ...MINIMAL_INPUT, minutes }).success).toBe(
        false,
      );
    }
  });

  it("requires 2–4 unique canonical modes", () => {
    expect(journeyCompareInputSchema.safeParse({ ...MINIMAL_INPUT, modes: ["walk"] }).success).toBe(
      false,
    );
    expect(
      journeyCompareInputSchema.safeParse({
        ...MINIMAL_INPUT,
        modes: ["walk", "bus", "metro", "car", "cycle"],
      }).success,
    ).toBe(false);
    expect(
      journeyCompareInputSchema.safeParse({ ...MINIMAL_INPUT, modes: ["walk", "walk"] }).success,
    ).toBe(false);
    expect(
      journeyCompareInputSchema.safeParse({ ...MINIMAL_INPUT, modes: ["walk", "plane"] }).success,
    ).toBe(false);
  });

  it("accepts a partial fare record, bounded to the documented maximum", () => {
    expect(
      journeyCompareInputSchema.safeParse({ ...MINIMAL_INPUT, fares: { walk: 0 } }).success,
    ).toBe(true);
    expect(
      journeyCompareInputSchema.safeParse({ ...MINIMAL_INPUT, fares: { bus: 10000 } }).success,
    ).toBe(true);
    for (const fare of [-1, 10001, Number.NaN, Number.POSITIVE_INFINITY, "12"]) {
      expect(
        journeyCompareInputSchema.safeParse({ ...MINIMAL_INPUT, fares: { bus: fare } }).success,
      ).toBe(false);
    }
    expect(
      journeyCompareInputSchema.safeParse({ ...MINIMAL_INPUT, fares: { plane: 10 } }).success,
    ).toBe(false);
  });

  it("rejects free text and any household or scoring field", () => {
    for (const extra of [
      { note: "hello" },
      { household: { travel: "bus" } },
      { name: "Aarav" },
      { score: 3 },
      { winner: "bus" },
      { startHour: 14 },
    ]) {
      expect(journeyCompareInputSchema.safeParse({ ...MINIMAL_INPUT, ...extra }).success).toBe(
        false,
      );
    }
  });
});

describe("forecast input", () => {
  it("requires the pollutant, the unit and an explicit freshness", () => {
    expect(journeyForecastSchema.safeParse(FORECAST).success).toBe(true);
    const withoutPollutant: Record<string, unknown> = { ...FORECAST };
    delete withoutPollutant.pollutant;
    expect(journeyForecastSchema.safeParse(withoutPollutant).success).toBe(false);
    expect(journeyForecastSchema.safeParse({ ...FORECAST, unit: "aqi" }).success).toBe(false);
    expect(journeyForecastSchema.safeParse({ ...FORECAST, freshness: undefined }).success).toBe(
      false,
    );
  });

  it("rejects an unparseable point", () => {
    expect(
      journeyForecastSchema.safeParse({
        ...FORECAST,
        points: [{ at: "later", value: 62 }],
      }).success,
    ).toBe(false);
  });
});

describe("comparison output", () => {
  it("round-trips and keeps the three dimensions apart", () => {
    expect(journeyCompareOutputSchema.safeParse(OUTPUT).success).toBe(true);
    const parsed = journeyCompareOutputSchema.parse(OUTPUT);
    expect(Object.keys(parsed.modes[0]!).sort()).toEqual(["cost", "emissions", "mode"]);
  });

  it("rejects a score, winner or summed fare anywhere", () => {
    for (const extra of [
      { score: 91 },
      { winner: "bus" },
      { bestMode: "bus" },
      { totalEnteredCostInr: 12 },
      { ranking: ["bus"] },
      { emissions: { state: "unavailable", reason: "no_verified_factor", kg: 0 } },
    ]) {
      expect(journeyCompareOutputSchema.safeParse({ ...OUTPUT, ...extra }).success).toBe(false);
    }
  });

  it("rejects a per-mode exposure row", () => {
    const withPerModeExposure = {
      ...OUTPUT,
      modes: [{ ...OUTPUT.modes[0]!, exposure: PRESENT_EXPOSURE }],
    };
    expect(journeyCompareOutputSchema.safeParse(withPerModeExposure).success).toBe(false);
  });

  it("rejects an exposure without its basis, scope or India-local anchor fields", () => {
    const drop = (key: string) => {
      const rest: Record<string, unknown> = { ...PRESENT_EXPOSURE };
      delete rest[key];
      return { ...OUTPUT, exposure: rest };
    };
    expect(journeyCompareOutputSchema.safeParse(drop("bandBasis")).success).toBe(false);
    expect(journeyCompareOutputSchema.safeParse(drop("scope")).success).toBe(false);
    expect(journeyCompareOutputSchema.safeParse(drop("formula")).success).toBe(false);

    const anchorDrop = (key: string) => {
      const anchor: Record<string, unknown> = { ...PRESENT_EXPOSURE.anchor };
      delete anchor[key];
      return { ...OUTPUT, exposure: { ...PRESENT_EXPOSURE, anchor } };
    };
    for (const key of ["localDate", "localTime", "minutesFromDeparture", "pollutant", "at"]) {
      expect(journeyCompareOutputSchema.safeParse(anchorDrop(key)).success).toBe(false);
    }
  });

  it("rejects an AQI-style basis label", () => {
    const exposure = { ...PRESENT_EXPOSURE, bandBasis: "CPCB NAQI sub-index" };
    expect(journeyCompareOutputSchema.safeParse({ ...OUTPUT, exposure }).success).toBe(false);
    expect(exposureOpportunitySchema.safeParse(exposure).success).toBe(false);
    expect(CONCENTRATION_BAND_BASIS).toBe("CPCB PM2.5 concentration category");
  });

  it("rejects out-of-range bands and an absent exposure with an unknown reason", () => {
    expect(
      exposureOpportunitySchema.safeParse({ ...PRESENT_EXPOSURE, bandOrdinal: 7 }).success,
    ).toBe(false);
    expect(
      exposureOpportunitySchema.safeParse({
        state: "absent",
        reason: "too_far",
        limitationCodes: ["three_hourly_forecast"],
      }).success,
    ).toBe(false);
  });

  it("accepts the coverage absence and the four older reasons", () => {
    for (const reason of EXPOSURE_ABSENCE_REASONS) {
      expect(
        exposureOpportunitySchema.safeParse({
          state: "absent",
          reason,
          limitationCodes: ["three_hourly_forecast"],
        }).success,
      ).toBe(true);
    }
  });

  it("rejects a negative or non-INR cost and an inferred state", () => {
    const withCost = (cost: unknown) => ({
      ...OUTPUT,
      modes: [{ ...OUTPUT.modes[1]!, cost }],
    });
    expect(
      journeyCompareOutputSchema.safeParse(
        withCost({ state: "provided", currency: "INR", amountInr: -1 }),
      ).success,
    ).toBe(false);
    expect(
      journeyCompareOutputSchema.safeParse(
        withCost({ state: "provided", currency: "USD", amountInr: 5 }),
      ).success,
    ).toBe(false);
    expect(
      journeyCompareOutputSchema.safeParse(
        withCost({ state: "inferred", currency: "INR", amountInr: 5 }),
      ).success,
    ).toBe(false);
  });

  it("has no lowercase field name carrying a score or ranking", () => {
    const forbidden = [
      "score",
      "rating",
      "winner",
      "best",
      "rank",
      "greenest",
      "recommended",
      "kg",
      "co2",
      "saving",
      "offset",
      "health",
      "dose",
      "class",
      "composite",
    ];
    const keys: string[] = [];
    const walk = (value: unknown): void => {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === "object") {
        for (const [key, child] of Object.entries(value)) {
          keys.push(key.toLowerCase());
          walk(child);
        }
      }
    };
    walk(OUTPUT);
    for (const word of forbidden) {
      expect(keys).not.toContain(word);
    }
  });
});
