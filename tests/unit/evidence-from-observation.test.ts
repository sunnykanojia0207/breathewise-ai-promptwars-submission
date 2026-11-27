import { describe, expect, it } from "vitest";
import { EVIDENCE_ID_PATTERN } from "@/contracts/ai/shared";
import { evidenceFromObservation } from "@/services/ai/evidence-from-observation";
import type { ProviderObservation } from "@/services/air-quality/provider";

/**
 * Phase 3: the model must see the live companion pollutants and the provider's own
 * indices — and must never mistake one AQI standard for another.
 */

function observation(overrides: Partial<ProviderObservation> = {}): ProviderObservation {
  return {
    providerId: "open-meteo",
    area: "mumbai",
    fixtureId: "live.open-meteo.mumbai",
    source: "Open-Meteo",
    basis: "regional-model",
    kind: "modelled",
    interval: "hourly",
    confidence: "medium",
    pollutant: "pm2_5",
    unit: "μg/m³",
    value: 53.1,
    observedAt: "2026-11-27T15:00:00.000Z",
    retrievedAt: "2026-11-27T15:16:18.058Z",
    generatedAt: "2026-11-27T15:16:18.058Z",
    forecast: [],
    limitationCodes: ["cpcb_24h_reference_hourly_model"],
    location: {
      areaId: "mumbai",
      latitude: 19.076,
      longitude: 72.8777,
      timezone: "Asia/Kolkata",
      resolution: "model grid cell (city centre)",
    },
    pollutants: [
      { code: "pm2_5", value: 53.1, unit: "μg/m³", kind: "modelled", interval: "1 h mean" },
      { code: "pm10", value: 55.6, unit: "μg/m³", kind: "modelled", interval: "1 h mean" },
      {
        code: "carbon_monoxide",
        value: 561,
        unit: "μg/m³",
        kind: "modelled",
        interval: "1 h mean",
      },
      {
        code: "nitrogen_dioxide",
        value: 24.3,
        unit: "μg/m³",
        kind: "modelled",
        interval: "1 h mean",
      },
      {
        code: "sulphur_dioxide",
        value: null,
        unit: "μg/m³",
        kind: "modelled",
        interval: "1 h mean",
      },
      { code: "ozone", value: 130, unit: "μg/m³", kind: "modelled", interval: "1 h mean" },
    ],
    indices: [
      {
        code: "us_aqi",
        value: 178,
        unit: "USAQI",
        standard: "US EPA AQI",
        authority: "US EPA",
        isCpcb: false,
      },
      {
        code: "european_aqi",
        value: 65,
        unit: "EAQI",
        standard: "European AQI",
        authority: "EEA",
        isCpcb: false,
      },
    ],
    ...overrides,
  } as ProviderObservation;
}

const build = (
  o: ProviderObservation | null,
  dataMode: "live" | "cached" | "demo" | "demo_fallback" | undefined = "live",
) =>
  evidenceFromObservation({
    observation: o,
    dataMode,
    limitationCodes: [],
    fallbackResolution: "regional model grid",
  });

describe("evidence from a provider observation", () => {
  it("maps every non-null companion pollutant and drops a null reading", () => {
    const items = build(observation());
    const ids = items.map((item) => item.id);

    expect(ids).toEqual(["aq.pm10", "aq.co", "aq.no2", "aq.o3", "aq.us_aqi", "aq.european_aqi"]);
    // SO2 was null at the source: absent, never `0`.
    expect(ids).not.toContain("aq.so2");
    expect(items.every((item) => item.value !== 0 || item.id === "aq.co")).toBe(true);
  });

  it("keeps every id inside the evidence id pattern", () => {
    for (const item of build(observation())) {
      expect(item.id).toMatch(EVIDENCE_ID_PATTERN);
    }
  });

  it("labels each index with its own standard and marks it as not CPCB", () => {
    const items = build(observation());
    const us = items.find((item) => item.id === "aq.us_aqi")!;
    const eu = items.find((item) => item.id === "aq.european_aqi")!;

    expect(us.label).toContain("US AQI");
    expect(us.label).toContain("not CPCB");
    expect(us.unit).toBe("USAQI");
    expect(eu.label).toContain("European AQI");
    expect(eu.label).toContain("not CPCB");
    expect(eu.unit).toBe("EAQI");
    // Neither index may be described as a CPCB value anywhere in its record.
    for (const item of [us, eu]) {
      expect(item.limitationCodes).toContain("provider_index_not_cpcb");
      expect(item.label.toLowerCase()).not.toMatch(/^cpcb/);
    }
  });

  it("normalises the provider's mu to the app's micro sign", () => {
    const pm10 = build(observation()).find((item) => item.id === "aq.pm10")!;
    expect(pm10.unit).toBe("\u00B5g/m\u00B3");
    expect(pm10.unit).not.toContain("\u03BC");
  });

  it("uses the provider resolution and observation time verbatim", () => {
    const items = build(observation());
    for (const item of items) {
      expect(item.resolution).toBe("model grid cell (city centre)");
      expect(item.at).toBe("2026-11-27T15:00:00.000Z");
    }
  });

  it("labels live and cached data as not demo, and both demo modes as demo", () => {
    expect(build(observation(), "live").every((item) => item.isDemo === false)).toBe(true);
    expect(build(observation(), "cached").every((item) => item.isDemo === false)).toBe(true);
    expect(build(observation(), "demo").every((item) => item.isDemo === true)).toBe(true);
    expect(build(observation(), "demo_fallback").every((item) => item.isDemo === true)).toBe(true);
  });

  it("returns nothing when there is no observation, or no live extras at all", () => {
    expect(build(null)).toEqual([]);
    expect(build({ ...observation(), pollutants: [], indices: [] })).toEqual([]);
  });

  it("drops an unknown pollutant or index code instead of inventing an id", () => {
    const items = build(
      observation({
        pollutants: [
          {
            code: "methane" as never,
            value: 1.2,
            unit: "μg/m³",
            kind: "modelled",
            interval: "1 h mean",
          },
        ],
        indices: [
          {
            code: "cn_aqi" as never,
            value: 99,
            unit: "CNAQI",
            standard: "China AQI",
            authority: "MEE",
            isCpcb: false,
          },
        ],
      }),
    );

    expect(items).toEqual([]);
  });

  it("caps limitation codes at six and keeps the CPCB warning", () => {
    const many = [
      "regional_grid_not_station",
      "hourly_mean_hides_peaks",
      "forecast_uncertainty",
      "sample_not_current",
      "cpcb_24h_reference_3h_forecast",
      "cpcb_24h_reference_hourly_model",
    ] as const;
    const items = build(observation({ limitationCodes: many }));
    const us = items.find((item) => item.id === "aq.us_aqi")!;

    expect(us.limitationCodes.length).toBeLessThanOrEqual(6);
    expect(us.limitationCodes).toContain("provider_index_not_cpcb");
  });
});
