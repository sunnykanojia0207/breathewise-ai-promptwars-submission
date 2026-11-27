import { describe, expect, it } from "vitest";
import { JOURNEY_MODES, type JourneyForecast, type JourneyMode } from "@/contracts/journey";
import { compareJourneys, emissionAvailability } from "@/domain/journey";

/**
 * Emissions (Phase 3.2-a, ADR-029 §5, unchanged by the corrections).
 *
 * There is no verified India-specific per-kilometre emissions factor in this
 * project, so every mode gets the same typed refusal. This file exists to make the
 * refusal impossible to soften: no number, no class, no comparative label, and no
 * implied zero for walking or cycling.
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

const INPUT = {
  distanceKm: 5,
  minutes: 20,
  modes: ["walk", "bus"],
  departureAt: "2026-11-20T15:00:00+05:30",
} as const;

for (const mode of JOURNEY_MODES) {
  it(`reports ${mode} emissions as unavailable with a reason`, () => {
    const result = emissionAvailability(mode as JourneyMode);
    expect(result).toEqual({
      state: "unavailable",
      reason: "no_verified_factor",
      limitationCodes: ["no_emissions_factor"],
    });
  });
}

describe("emissions refusal", () => {
  it("gives every mode the identical answer", () => {
    const answers = JOURNEY_MODES.map((mode) => JSON.stringify(emissionAvailability(mode)));
    expect(new Set(answers).size).toBe(1);
  });

  it("contains no digit at all, so no mode can imply a zero", () => {
    for (const mode of JOURNEY_MODES) {
      expect(JSON.stringify(emissionAvailability(mode))).not.toMatch(/\d/);
    }
  });

  it("has exactly three keys: state, reason, limitations", () => {
    expect(Object.keys(emissionAvailability("car")).sort()).toEqual([
      "limitationCodes",
      "reason",
      "state",
    ]);
  });

  it("does not use class, rating or comparative vocabulary", () => {
    const text = JSON.stringify(JOURNEY_MODES.map((mode) => emissionAvailability(mode)));
    for (const word of [
      "class",
      "rating",
      "rank",
      "better",
      "worse",
      "clean",
      "green",
      "tailpipe",
      "co2",
      "kg",
      "saving",
      "offset",
    ]) {
      expect(text.toLowerCase()).not.toContain(word);
    }
  });

  it("stays unavailable inside a full comparison, beside the other dimensions", () => {
    const output = compareJourneys({ input: INPUT, forecast: FORECAST });
    for (const row of output.modes) {
      expect(row.emissions.state).toBe("unavailable");
      expect(row.emissions.reason).toBe("no_verified_factor");
      // The refusal is not allowed to leak into the exposure panel either.
      expect(output.exposure).not.toHaveProperty("emissions");
    }
    for (const pair of output.pairs) {
      expect(pair.emissions.state).toBe("unavailable");
    }
  });

  it("is listed as a limitation on the journey, not only per mode", () => {
    const output = compareJourneys({ input: INPUT, forecast: FORECAST });
    expect(output.limitationCodes).toContain("no_emissions_factor");
  });
});
