import { describe, expect, it } from "vitest";
import { fixtureSchema, type Fixture } from "@/contracts/fixture";
import { classifyConcentration } from "@/domain/air-quality";
import { compareJourneys } from "@/domain/journey";
import { buildTodayView, type CurrentTodayView } from "@/domain/today";
import { isPresent } from "@/domain/evidence";
import { assessFreshness } from "@/domain/freshness";
import rawFixture from "../../data/fixtures/mumbai-synthetic.json";

const fixture: Fixture = fixtureSchema.parse(rawFixture);

/** The fixture's own scenario clock: one hour after it was observed. */
function viewAt(effectiveAt: string, source: Fixture = fixture) {
  return buildTodayView({
    observation: {
      ...source,
      value: source.concentration,
      limitationCodes: source.limitations,
    },
    freshness: assessFreshness({
      observedAt: source.observedAt,
      effectiveAt: new Date(effectiveAt),
      basis: "scenario",
    }),
    clock: { basis: "scenario", effectiveAt, simulated: true },
  });
}

/** The current branch, for the assertions that are about a presented value. */
function current(source: Fixture = fixture): CurrentTodayView {
  const view = viewAt(fixture.generatedAt, source);
  if (view.currency !== "current") throw new Error("expected a current view");
  return view;
}

describe("today view model", () => {
  it("classifies the fixture into the documented band", () => {
    const view = current();
    if (!isPresent(view.concentration)) throw new Error("expected a present value");
    expect(view.concentration.value).toBe(62);
    // 62 µg/m³ is in the CPCB PM2.5 "Moderate" row (61–90). It is *not* the
    // second band of the 0–500 NAQI index, which is what this used to say.
    expect(view.band.ordinal).toBe(3);
    expect(view.band.nameKey).toBe("moderate");
    expect(view.pollutant).toBe("pm2_5");
    expect(view.bandBasis).toBe("CPCB PM2.5 concentration category");
    // Indicative, because CPCB breakpoints are 24-hour averages and the forecast
    // is three-hourly. A surface may never present this as an official category.
    expect(view.bandIndicative).toBe(true);
    expect(view.limitationCodes).toContain("cpcb_24h_reference_3h_forecast");
    expect(view.meterCapped).toBe(false);
  });

  it("keeps an extreme concentration exact and clips only the marker", () => {
    const high: Fixture = {
      ...fixture,
      concentration: 820,
    };
    const view = current(high);
    if (!isPresent(view.concentration)) throw new Error("expected a present value");
    // The number is never clamped to the display ceiling.
    expect(view.concentration.value).toBe(820);
    expect(view.band.ordinal).toBe(6);
    expect(view.ledgerPercent).toBe(100);
    expect(view.meterCapped).toBe(true);
  });

  it("agrees with the journey engine on every forecast point", () => {
    // Both screens classify the *same* concentration with the same function. If a
    // second table were reintroduced, this would catch the contradiction.
    const view = current();
    const journeyForecast = {
      points: fixture.forecast,
      pollutant: fixture.pollutant,
      unit: fixture.unit,
      source: {
        sourceId: fixture.source.id,
        sourceLabel: fixture.source.label,
        resolution: fixture.area.resolution,
        observedAt: fixture.observedAt,
        isDemo: true,
      },
      freshness: "fresh" as const,
    };

    for (const point of fixture.forecast) {
      const journey = compareJourneys({
        input: { distanceKm: 4, minutes: 20, modes: ["walk", "bus"], departureAt: point.at },
        forecast: journeyForecast,
      });
      if (journey.exposure.state !== "present") throw new Error("expected a present exposure");
      const expected = classifyConcentration(fixture.pollutant, point.value);
      expect(journey.exposure.bandOrdinal).toBe(expected.ordinal);
      expect(journey.exposure.bandNameKey).toBe(expected.nameKey);
      expect(journey.exposure.bandBasis).toBe(view.bandBasis);
    }
  });

  it("positions the value inside its own concentration band", () => {
    const view = current();
    // Band 3 of 6 owns 33.3–50 % of the track; 62 is just inside its 61 lower bound.
    expect(view.ledgerPercent).toBeCloseTo(33.9, 1);
    expect(view.ledgerPercent).toBeGreaterThanOrEqual(0);
    expect(view.ledgerPercent).toBeLessThanOrEqual(100);
  });

  it("marks the reading as demo data with synthetic provenance", () => {
    const view = current();
    expect(view.isDemo).toBe(true);
    expect(view.demoProvenance).toBe("synthetic");
    expect(view.concentration.isDemo).toBe(true);
    expect(view.concentration.demoProvenance).toBe("synthetic");
  });

  it("carries every provenance field the UI promises to show", () => {
    const view = current();
    const evidence = view.concentration;
    if (!isPresent(evidence)) throw new Error("expected a present value");
    expect(isPresent(evidence)).toBe(true);
    expect(evidence.sourceLabel.length).toBeGreaterThan(0);
    expect(evidence.resolution).toBe("regional model grid");
    expect(evidence.interval).toBe("1 h mean");
    expect(evidence.confidence).toBe("medium");
    expect(Date.parse(evidence.observedAt)).toBeGreaterThan(0);
    expect(Date.parse(evidence.retrievedAt)).toBeGreaterThan(0);
    expect(evidence.limitationCodes).toEqual(fixture.limitations);
  });

  it("never invents a resolution in kilometres", () => {
    const view = current();
    expect(JSON.stringify(view)).not.toMatch(/\d+\s?km\b/);
  });

  it("copies the forecast points without interpolation", () => {
    const view = current();
    expect(view.forecast.points).toEqual(
      fixture.forecast.map((point) => ({ at: point.at, value: point.value })),
    );
    expect(view.forecast.isDemo).toBe(true);
  });

  it("derives the briefing from the same numbers the chart draws", () => {
    const view = current();
    expect(view.briefing.peak.value).toBe(71);
    expect(view.briefing.cleanest.value).toBe(47);
    expect(view.briefing.trend).toBe("falling");
    expect(view.briefing.primaryRuleId).toBe("shift_outdoor_to_cleanest_window");
  });

  it("is a pure function of the fixture and the effective time", () => {
    expect(viewAt(fixture.generatedAt)).toEqual(viewAt(fixture.generatedAt));
  });

  it("falls back to the observation when the forecast is empty", () => {
    const view = current({ ...fixture, forecast: [] });
    expect(view.plan).toEqual([]);
    expect(view.planPeriods).toEqual([]);
    expect(view.briefing.primaryRuleId).toBeNull();
    expect(view.briefing.peak).toEqual({ at: fixture.observedAt, value: fixture.concentration });
    expect(view.briefing.cleanest).toEqual({
      at: fixture.observedAt,
      value: fixture.concentration,
    });
  });

  it("flows a recorded fixture through unchanged", () => {
    const recorded: Fixture = {
      ...fixture,
      basis: "recorded",
      source: { ...fixture.source, id: "open-meteo-cams", label: "Open-Meteo (CAMS)" },
    };
    const view = current(recorded);
    expect(view.demoProvenance).toBe("recorded");
    expect(view.concentration.isDemo).toBe(true);
    expect(view.plan[0]?.limitationCodes).not.toContain("sample_not_current");
  });
});
