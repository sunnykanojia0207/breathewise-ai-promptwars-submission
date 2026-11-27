import { describe, expect, it } from "vitest";
import { JOURNEY_MODES, type JourneyForecast } from "@/contracts/journey";
import {
  compareJourneys,
  journeyModes,
  pairwiseComparisons,
  preselectedMode,
} from "@/domain/journey";

/**
 * Comparison (Phase 3.2-a corrections, ADR-029).
 *
 * Three facts this file protects:
 *  1. exposure is stated **once** for the journey — it is not repeated per mode,
 *     and pairwise exposure stays not-comparable;
 *  2. cost is only what the reader typed, and the fares of alternative modes are
 *     never summed into a "total trip cost";
 *  3. nothing is scored, ranked or named best.
 */

const SOURCE = {
  sourceId: "open-meteo-cams",
  sourceLabel: "CAMS regional forecast",
  resolution: "regional model grid",
  observedAt: "2026-11-20T08:00:00.000Z",
  isDemo: true,
};

const FORECAST: JourneyForecast = {
  points: [
    { at: "2026-11-20T09:00:00.000Z", value: 62 },
    { at: "2026-11-20T12:00:00.000Z", value: 58 },
    { at: "2026-11-20T15:00:00.000Z", value: 71 },
  ],
  pollutant: "pm2_5",
  unit: "µg/m³",
  source: SOURCE,
  freshness: "fresh",
};

function compare(
  overrides: Record<string, unknown> = {},
  forecast: JourneyForecast | null = FORECAST,
) {
  return compareJourneys({
    input: {
      distanceKm: 6.4,
      minutes: 28,
      modes: ["bus", "walk"],
      departureAt: "2026-11-20T15:00:00+05:30",
      ...overrides,
    },
    forecast,
  });
}

describe("journey comparison — shape", () => {
  it("carries three dimensions with exposure outside the per-mode rows", () => {
    const output = compare();
    expect(output.exposureScope).toBe("journey");
    expect(output.exposure.state).toBe("present");
    expect(output.durationSource).toBe("user-provided");
    expect(output.minutes).toBe(28);
    for (const row of output.modes) {
      expect(Object.keys(row).sort()).toEqual(["cost", "emissions", "mode"]);
      expect(row).not.toHaveProperty("exposure");
    }
  });

  it("states one shared exposure for the whole journey", () => {
    const output = compare({ modes: ["walk", "bus", "metro", "car"] });
    // There is exactly one exposure object in the payload, so no screen can show
    // four different readings for one regional forecast.
    const markers = JSON.stringify(output).match(/"bandNameKey"/g) ?? [];
    expect(markers).toHaveLength(1);
  });

  it("carries no score, rating, winner, rank or recommendation field", () => {
    const spans = compare({ modes: ["walk", "bus", "metro"] });
    const keys = new Set<string>();
    const walk = (value: unknown): void => {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === "object") {
        for (const [key, child] of Object.entries(value)) {
          keys.add(key.toLowerCase());
          walk(child);
        }
      }
    };
    walk(spans);
    for (const forbidden of [
      "score",
      "rating",
      "winner",
      "best",
      "rank",
      "recommended",
      "recommendation",
      "greenest",
      "composite",
      "totalenteredcostinr",
      "total",
    ]) {
      expect(keys.has(forbidden)).toBe(false);
    }
  });

  it("keeps the one user-provided duration and says mode durations are unavailable", () => {
    const output = compare();
    expect(output.minutes).toBe(28);
    expect(output.durationSource).toBe("user-provided");
    expect(output.limitationCodes).toContain("mode_duration_unavailable");
    // No mode row carries its own duration.
    for (const row of output.modes) {
      expect(JSON.stringify(row)).not.toContain("minutes");
    }
  });

  it("is deterministic and independent of forecast point order", () => {
    const first = compare();
    const second = compare({}, { ...FORECAST, points: [...FORECAST.points].reverse() });
    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
  });
});

describe("journey comparison — cost", () => {
  it("is not modelled by default and never inferred", () => {
    const output = compare();
    for (const row of output.modes) {
      expect(row.cost).toEqual({ state: "not-modelled", currency: "INR" });
    }
  });

  it("preserves an entered fare exactly, including 0 and a fraction", () => {
    const output = compare({ fares: { walk: 0, bus: 12.5 } });
    const bus = output.modes.find((row) => row.mode === "bus");
    const walk = output.modes.find((row) => row.mode === "walk");
    expect(bus?.cost).toEqual({ state: "provided", currency: "INR", amountInr: 12.5 });
    expect(walk?.cost).toEqual({ state: "provided", currency: "INR", amountInr: 0 });
  });

  it("does not infer a fare for a mode the reader left blank", () => {
    const output = compare({ modes: ["bus", "train"], fares: { bus: 15 } });
    const train = output.modes.find((row) => row.mode === "train");
    expect(train?.cost).toEqual({ state: "not-modelled", currency: "INR" });
  });

  it("never sums alternative fares into a total trip cost", () => {
    const output = compare({ modes: ["walk", "bus", "car"], fares: { bus: 15, car: 60 } });
    expect(output).not.toHaveProperty("totalEnteredCostInr");
    expect(Object.keys(output)).not.toContain("total");
    // The only rupee figures are the entered fares and the pairwise differences.
    const rupees = JSON.stringify(output).match(/"amountInr":\d+/g) ?? [];
    expect(rupees).toEqual(['"amountInr":15', '"amountInr":60']);
  });

  it("rejects a negative, non-finite or out-of-range fare instead of clamping", () => {
    for (const fare of [-1, Number.NaN, Number.POSITIVE_INFINITY, 10001]) {
      expect(() => compare({ fares: { bus: fare } })).toThrow();
    }
  });
});

describe("journey comparison — pairwise", () => {
  it("produces one record per combination and never a winner", () => {
    const output = compare({ modes: ["walk", "bus", "metro"] });
    const expected = (3 * 2) / 2;
    expect(output.pairs).toHaveLength(expected);
    for (const pair of output.pairs) {
      expect(pair.exposure).toEqual({ state: "not-comparable", reason: "regional_not_route" });
      expect(pair.emissions.state).toBe("unavailable");
      expect(pair).not.toHaveProperty("winner");
    }
  });

  it("compares cost only where both fares exist", () => {
    const both = compare({ modes: ["bus", "car"], fares: { bus: 10, car: 30 } });
    expect(both.pairs[0]?.cost).toEqual({
      state: "comparable",
      currency: "INR",
      differenceInr: -20,
    });

    const one = compare({ modes: ["bus", "car"], fares: { bus: 10 } });
    expect(one.pairs[0]?.cost).toEqual({ state: "not-modelled", currency: "INR" });
  });

  it("stops at two rows without inventing a pair", () => {
    expect(pairwiseComparisons([])).toEqual([]);
    const single = compare({ modes: ["walk", "bus"] });
    expect(single.pairs).toHaveLength(1);
  });
});

describe("journey comparison — validation and vocabulary", () => {
  it("accepts 2–4 unique canonical modes and rejects anything else", () => {
    expect(compare({ modes: ["walk", "bus"] }).modes).toHaveLength(2);
    expect(compare({ modes: ["walk", "bus", "metro", "car"] }).modes).toHaveLength(4);
    expect(() => compare({ modes: ["walk"] })).toThrow();
    expect(() => compare({ modes: ["walk", "bus", "metro", "car", "cycle"] })).toThrow();
    expect(() => compare({ modes: ["walk", "walk"] })).toThrow();
    expect(() => compare({ modes: ["walk", "plane"] })).toThrow();
  });

  it("accepts every canonical mode as half of a pair", () => {
    for (const mode of JOURNEY_MODES) {
      const output = compare({ modes: ["walk", mode === "walk" ? "bus" : mode] });
      expect(output.modes.map((row) => row.mode)).toContain(mode);
    }
    expect(journeyModes()).toEqual([...JOURNEY_MODES]);
    expect(journeyModes()).toHaveLength(7);
  });

  it("rejects a distance or duration outside its documented bounds", () => {
    expect(compare({ distanceKm: 0.1 }).distanceKm).toBe(0.1);
    expect(compare({ distanceKm: 100 }).distanceKm).toBe(100);
    expect(() => compare({ distanceKm: 0.09 })).toThrow();
    expect(() => compare({ distanceKm: 101 })).toThrow();
    expect(compare({ minutes: 0 }).minutes).toBe(0);
    expect(compare({ minutes: 720 }).minutes).toBe(720);
    expect(() => compare({ minutes: 721 })).toThrow();
    expect(() => compare({ minutes: -1 })).toThrow();
    expect(() => compare({ minutes: 12.5 })).toThrow();
  });

  it("rejects unknown input keys, including household data", () => {
    for (const extra of [{ household: {} }, { name: "x" }, { score: 1 }]) {
      expect(() => compare(extra)).toThrow();
    }
  });

  it("echoes the departure instant exactly as validated", () => {
    const output = compare({ departureAt: "2026-11-20T14:30:00+05:30" });
    expect(output.departureAt).toBe("2026-11-20T14:30:00+05:30");
  });
});

describe("journey comparison — forecast absence", () => {
  it("still reports the modes when the forecast is gone", () => {
    const output = compare({}, null);
    expect(output.modes).toHaveLength(2);
    expect(output.exposure).toEqual({
      state: "absent",
      reason: "source_unavailable",
      limitationCodes: [
        "three_hourly_forecast",
        "regional_not_route",
        "cpcb_24h_reference_3h_forecast",
      ],
    });
  });

  it("reports an expired snapshot as expired, not as a number", () => {
    const output = compare({}, { ...FORECAST, freshness: "expired" });
    expect(output.exposure.state === "absent" && output.exposure.reason).toBe(
      "observation_expired",
    );
  });

  it("reports a departure outside coverage as its own reason", () => {
    const output = compare({ departureAt: "2026-11-22T10:00:00+05:30" });
    expect(output.exposure.state === "absent" && output.exposure.reason).toBe(
      "outside_forecast_coverage",
    );
    // The mode and cost dimensions are unaffected by the forecast absence.
    expect(output.modes).toHaveLength(2);
  });
});

describe("household preselect", () => {
  it("maps the five travel answers 1:1 onto the canonical list", () => {
    expect(preselectedMode("walk")).toBe("walk");
    expect(preselectedMode("two-wheeler")).toBe("two-wheeler");
    expect(preselectedMode("car")).toBe("car");
    expect(preselectedMode("bus")).toBe("bus");
    expect(preselectedMode("train")).toBe("train");
    expect(preselectedMode("train")).not.toBe("metro");
  });
});
