import { describe, expect, it } from "vitest";
import type { AirQualityProvider, ProviderObservation } from "@/services/air-quality/provider";
import { createFixtureProvider } from "@/services/air-quality/fixture-provider";
import {
  ForecastMetadataError,
  buildJourneyMeta,
  getJourneyComparison,
  getJourneyContext,
  toJourneyForecast,
} from "@/services/journey";
import { getAirQualitySnapshot } from "@/services/air-quality/snapshot";
import { journeyCompareInputSchema, journeyCompareOutputSchema } from "@/contracts/journey";
import rawFixture from "../../data/fixtures/mumbai-synthetic.json";

const fixture = createFixtureProvider();
const NOW = new Date("2026-11-20T09:00:00.000Z");

async function observation(): Promise<ProviderObservation> {
  const result = await fixture.fetchObservation({ area: "mumbai", now: NOW });
  if (!result.ok) throw new Error("expected a fixture observation");
  return result.observation;
}

const INPUT = journeyCompareInputSchema.parse({
  departureAt: "2026-11-20T14:45:00+05:30",
  distanceKm: 4.2,
  minutes: 30,
  modes: ["walk", "bus"],
  fares: { walk: 0, bus: 15 },
});

describe("journey service — forecast conversion", () => {
  it("converts a validated observation into the contract forecast", async () => {
    const forecast = toJourneyForecast(await observation(), "fresh");
    expect(forecast.points).toEqual(rawFixture.forecast);
    expect(forecast.pollutant).toBe("pm2_5");
    expect(forecast.unit).toBe("µg/m³");
    expect(forecast.source.resolution).toBeTruthy();
    expect(forecast.freshness).toBe("fresh");
  });

  it("refuses a forecast whose measurement period is not stated", async () => {
    const base = await observation();
    // The observation type lists the published periods, so an empty one can only
    // arrive from an unvalidated source; the guard is what makes that a typed
    // failure instead of a category built on an unknown period.
    const unstated = { ...base, interval: "  " as ProviderObservation["interval"] };
    expect(() => toJourneyForecast(unstated, "fresh")).toThrow(ForecastMetadataError);
  });

  it("never invents a period when the source omits one", async () => {
    const base = await observation();
    try {
      toJourneyForecast({ ...base, interval: "" as ProviderObservation["interval"] }, "fresh");
      throw new Error("expected a metadata error");
    } catch (error) {
      expect(error).toBeInstanceOf(ForecastMetadataError);
      expect((error as Error).message).toContain("24-hour");
    }
  });
});

describe("journey service — comparison", () => {
  it("returns the output and meta for a departure inside coverage", async () => {
    const result = await getJourneyComparison(INPUT, { now: NOW });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.output.exposure.state).toBe("present");
    if (result.output.exposure.state !== "present") return;
    expect(result.output.exposure.anchor.minutesFromDeparture).toBe(15);
    expect(result.output.exposure.bandIndicative).toBe(true);
    expect(result.meta.exposureUsable).toBe(true);
    expect(result.meta.isDemo).toBe(true);
    expect(result.meta.dataKind).toBe("modelled");
    expect(result.meta.provider.isLive).toBe(false);
  });

  it("emits each limitation code once", async () => {
    const result = await getJourneyComparison(INPUT, { now: NOW });
    if (!result.ok) throw new Error("expected a comparison");
    const codes = result.output.limitationCodes;
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes).toContain("mode_duration_unavailable");
    expect(codes).toContain("cpcb_24h_reference_3h_forecast");
  });

  it("is deterministic: the same input twice is the same bytes", async () => {
    const first = await getJourneyComparison(INPUT, { now: NOW });
    const second = await getJourneyComparison(INPUT, { now: NOW });
    expect(JSON.stringify(second)).toBe(JSON.stringify(first));
  });

  it("reports a gap rather than picking a distant point", async () => {
    // The recorded fixture publishes a point every three hours, so the nearest one
    // is always within 90 minutes. The gap rule exists for a *missing* point, so
    // the stub removes the 12:00Z one: 11:01Z is then 121 minutes from 09:00Z.
    const base = await observation();
    const provider: AirQualityProvider = {
      ...fixture,
      fetchObservation: async () => ({
        ok: true,
        observation: {
          ...base,
          forecast: base.forecast.filter((point) => point.at !== "2026-11-20T12:00:00.000Z"),
        },
      }),
    };
    const result = await getJourneyComparison(
      { ...INPUT, departureAt: "2026-11-20T16:31:00+05:30" },
      { now: NOW, provider },
    );
    if (!result.ok) throw new Error("expected a comparison");
    expect(result.output.exposure.state).toBe("absent");
    if (result.output.exposure.state !== "absent") return;
    expect(result.output.exposure.reason).toBe("forecast_gap");
    expect(result.meta.exposureUsable).toBe(false);
  });

  it("keeps the fares as typed and never invents a total", async () => {
    const result = await getJourneyComparison(INPUT, { now: NOW });
    if (!result.ok) throw new Error("expected a comparison");
    const [walk, bus] = result.output.modes;
    expect(walk?.cost).toEqual({ state: "provided", currency: "INR", amountInr: 0 });
    expect(bus?.cost).toEqual({ state: "provided", currency: "INR", amountInr: 15 });
    expect(JSON.stringify(result.output)).not.toContain("total");
  });

  it("produces the contract output, not a looser shape", async () => {
    const result = await getJourneyComparison(INPUT, { now: NOW });
    if (!result.ok) throw new Error("expected a comparison");
    expect(journeyCompareOutputSchema.parse(result.output)).toEqual(result.output);
    expect("index" in result.output.exposure).toBe(false);
  });

  it("fails with a typed reason when the source is unavailable", async () => {
    const result = await getJourneyComparison(INPUT, { now: NOW, scenario: "unavailable" });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe("provider_unavailable");
    expect(result.meta.exposureUsable).toBe(false);
    expect(result.detail).toBeTruthy();
  });

  it("fails with a typed reason when the period is missing", async () => {
    const base = await observation();
    const provider: AirQualityProvider = {
      ...fixture,
      fetchObservation: async () => ({
        ok: true,
        observation: { ...base, interval: "" as ProviderObservation["interval"] },
      }),
    };
    const result = await getJourneyComparison(INPUT, { now: NOW, provider });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe("forecast_metadata_unavailable");
    expect(result.meta.forecast.coverage).not.toBeNull();
  });

  it("describes an empty forecast as no coverage, not as a point", async () => {
    const base = await observation();
    const provider: AirQualityProvider = {
      ...fixture,
      fetchObservation: async () => ({ ok: true, observation: { ...base, forecast: [] } }),
    };
    const result = await getJourneyComparison(INPUT, { now: NOW, provider });
    if (!result.ok) throw new Error("expected a comparison");
    expect(result.output.exposure.state).toBe("absent");
    if (result.output.exposure.state !== "absent") return;
    expect(result.output.exposure.reason).toBe("no_observation");
    expect(result.meta.forecast.coverage).toBeNull();
  });
});

describe("journey service — context", () => {
  it("exposes the published window in India-local terms", async () => {
    const context = await getJourneyContext({ now: NOW });
    expect(context.available).toBe(true);
    expect(context.reason).toBeNull();
    expect(context.forecast.coverage).toEqual({
      from: "2026-11-20T09:00:00.000Z",
      to: "2026-11-21T00:00:00.000Z",
      fromLocalDate: "2026-11-20",
      fromLocalTime: "14:30",
      toLocalDate: "2026-11-21",
      toLocalTime: "05:30",
    });
    expect(context.forecast.maxAnchorDistanceMinutes).toBe(90);
    expect(context.forecast.referencePeriod).toBe("24-hour");
    expect(context.forecast.forecastPeriod).toBe("three-hourly");
  });

  it("carries the same freshness the comparison will use", async () => {
    const context = await getJourneyContext({ now: NOW });
    const comparison = await getJourneyComparison(INPUT, { now: NOW });
    if (!comparison.ok) throw new Error("expected a comparison");
    expect(context.freshness).toEqual(comparison.meta.freshness);
  });

  it("says why the context is unusable, without a placeholder window", async () => {
    const context = await getJourneyContext({ now: NOW, scenario: "unavailable" });
    expect(context.available).toBe(false);
    expect(context.reason).toBe("provider_unavailable");
    expect(context.forecast.coverage).toBeNull();
  });
});

describe("journey meta", () => {
  it("reports the source, the demo provenance and the clock", async () => {
    const snapshot = await getAirQualitySnapshot({
      area: "mumbai",
      provider: fixture,
      requestedNow: NOW,
    });
    const meta = buildJourneyMeta(snapshot);
    expect(meta.sources).toContain("cpcb-naqi");
    expect(meta.demoProvenance).toBe("synthetic");
    expect(meta.provider.clockMode).toBe("scenario");
    expect(meta.clock.effectiveAt).toBe(NOW.toISOString());
    expect(meta.forecast.anchorRule.length).toBeGreaterThan(40);
    expect(meta.exposureUsable).toBe(false);
  });
});
