import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getTodayResult } from "@/services/today";
import { resetEnvForTests } from "@/lib/env";
import { resetOpenMeteoCache } from "@/services/air-quality/open-meteo/cache";
import { OPEN_METEO_SOURCE } from "@/contracts/open-meteo";
import { BAND_AVERAGING_DISCLOSURE_LIVE, PROVIDER_INDEX_DISCLOSURE } from "@/contracts/air-quality";

/**
 * Service-level suite for the data modes.
 *
 * These tests exercise the *composition* — env → provider registry → snapshot →
 * view model — because that is where a synthetic/live mix-up would actually
 * happen. The provider's own unit suite proves the mapping; this one proves the
 * labels that reach a screen.
 */

function payload(): Record<string, unknown> {
  const time: string[] = [];
  const pm25: number[] = [];
  const pm10: number[] = [];
  const us: number[] = [];
  const eu: number[] = [];
  for (let index = 0; index < 72; index += 1) {
    const hour = String(index % 24).padStart(2, "0");
    const day = index < 24 ? "27" : index < 48 ? "28" : "29";
    time.push(`2026-11-${day}T${hour}:00`);
    pm25.push(70 + index);
    pm10.push(80 + index);
    us.push(150 + index);
    eu.push(70 + index);
  }
  return {
    latitude: 19.0625,
    longitude: 72.875,
    utc_offset_seconds: 19_800,
    timezone: "Asia/Kolkata",
    timezone_abbreviation: "IST",
    current_units: {
      pm2_5: "\u03bcg/m\u00b3",
      pm10: "\u03bcg/m\u00b3",
      carbon_monoxide: "\u03bcg/m\u00b3",
      nitrogen_dioxide: "\u03bcg/m\u00b3",
      sulphur_dioxide: "\u03bcg/m\u00b3",
      ozone: "\u03bcg/m\u00b3",
      us_aqi: "USAQI",
      european_aqi: "EAQI",
    },
    current: {
      time: "2026-11-27T18:30",
      interval: 3600,
      pm2_5: 58.8,
      pm10: 62.9,
      carbon_monoxide: 497,
      nitrogen_dioxide: 33,
      sulphur_dioxide: 19.9,
      ozone: 146,
      us_aqi: 192,
      european_aqi: 73,
    },
    hourly_units: {
      pm2_5: "\u03bcg/m\u00b3",
      pm10: "\u03bcg/m\u00b3",
      us_aqi: "USAQI",
      european_aqi: "EAQI",
    },
    hourly: { time, pm2_5: pm25, pm10, us_aqi: us, european_aqi: eu },
  };
}

const NOW = new Date("2026-11-27T13:20:00Z");

beforeEach(() => {
  process.env.AIR_QUALITY_PROVIDER = "open-meteo";
  delete process.env.AIoT;
  resetEnvForTests();
  resetOpenMeteoCache();
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.AIR_QUALITY_PROVIDER;
  resetEnvForTests();
  resetOpenMeteoCache();
});

describe("live data reaches the view as live", () => {
  it("marks a successful provider response as live and not demo", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify(payload()), {
            status: 200,
            headers: { "content-type": "application/json" },
          }),
      ),
    );

    const { view, snapshot } = await getTodayResult({ now: NOW });
    expect(snapshot.dataMode).toBe("live");
    expect(view.dataMode).toBe("live");
    expect(view.isDemo).toBe(false);
    expect(view.demoProvenance).toBeNull();
    if (view.currency !== "current") throw new Error("expected a current view");

    // The provider value, not the fixture's 62.
    expect(view.concentration.value).toBe(58.8);
    expect(view.concentration.kind).toBe("modelled");
    expect(view.concentration.isDemo).toBe(false);
    expect(view.source.label).toBe(OPEN_METEO_SOURCE.label);
    expect(view.source.attributionUrl).toBe("https://open-meteo.com/");

    // Provider extras ride along, untouched and clearly provider-owned.
    expect(view.live).not.toBeNull();
    expect(view.live?.origin).toBe("live");
    expect(view.live?.pollutants).toHaveLength(6);
    expect(view.live?.indices.map((index) => index.code)).toEqual(["us_aqi", "european_aqi"]);
    expect(view.live?.location.timezone).toBe("Asia/Kolkata");
    expect(view.live?.attribution.termsUrl).toBe("https://open-meteo.com/en/terms");

    // The band is still the CPCB concentration category computed from PM2.5.
    expect(view.band.nameKey).toBe("satisfactory");
    expect(view.bandIndicative).toBe(true);

    // Forecast and current condition are different things.
    expect(view.forecast.points.length).toBeGreaterThan(0);
    expect(view.forecast.points[0]?.value).not.toBe(view.concentration.value);
    expect(view.observedAt).toBe("2026-11-27T13:00:00.000Z");
  });

  it("carries the hourly-model averaging disclosure, not the three-hourly one", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(payload()), { status: 200 })),
    );
    const { view } = await getTodayResult({ now: NOW });
    expect(view.limitationCodes).toContain("cpcb_24h_reference_hourly_model");
    expect(view.limitationCodes).not.toContain("cpcb_24h_reference_3h_forecast");
    expect(BAND_AVERAGING_DISCLOSURE_LIVE).toMatch(/hourly model value/i);
    expect(BAND_AVERAGING_DISCLOSURE_LIVE).toMatch(/not a monitoring-station reading/i);
    expect(PROVIDER_INDEX_DISCLOSURE).toMatch(/Neither is the Indian CPCB/i);
  });
});

describe("a failed live provider falls back to labelled demo data", () => {
  for (const [name, stub] of [
    [
      "timeout",
      () => {
        const error = new Error("aborted");
        error.name = "TimeoutError";
        throw error;
      },
    ],
    ["HTTP 500", () => new Response("boom", { status: 500 })],
    ["HTTP 429", () => new Response("slow down", { status: 429 })],
    ["invalid JSON", () => new Response("<html>", { status: 200 })],
  ] as const) {
    it(`returns demo_fallback on ${name}, never a live claim`, async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => stub()),
      );

      const { view, snapshot } = await getTodayResult({ now: NOW });

      // The provider failed, and the response says so.
      expect(snapshot.dataMode).toBe("demo_fallback");
      expect(snapshot.fallbackFrom).toMatchObject({ providerId: "open-meteo" });
      expect(view.dataMode).toBe("demo_fallback");

      // What is shown is the synthetic fixture, badged as such.
      expect(view.isDemo).toBe(true);
      expect(view.demoProvenance).toBe("synthetic");
      expect(view.concentration.isDemo).toBe(true);
      expect(view.live).toBeNull();
      if (view.currency === "current") {
        expect(view.concentration.value).toBe(62);
        expect(view.forecast.isDemo).toBe(true);
      }
    });
  }

  it("does not mix provider and fixture values in one view", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("boom", { status: 500 })),
    );
    const { view } = await getTodayResult({ now: NOW });
    // No provider block survives a fallback: a view is either live or demo.
    expect(view.live).toBeNull();
    expect(view.source.id).not.toBe(OPEN_METEO_SOURCE.id);
    expect(view.source.id).toMatch(/synthetic|demo|fixture/i);
  });
});

describe("demo mode stays demo", () => {
  it("never calls the network when the provider is configured as demo", async () => {
    process.env.AIR_QUALITY_PROVIDER = "demo";
    resetEnvForTests();
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const { view, snapshot } = await getTodayResult({ now: NOW });
    expect(snapshot.dataMode).toBe("demo");
    expect(view.isDemo).toBe(true);
    expect(view.live).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
