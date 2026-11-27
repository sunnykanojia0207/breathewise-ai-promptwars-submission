import { afterEach, describe, expect, it, vi } from "vitest";
import {
  OPEN_METEO_ENDPOINT,
  OPEN_METEO_INDEX_STANDARD,
  OPEN_METEO_SOURCE,
} from "@/contracts/open-meteo";
import {
  BAND_AVERAGING_LIMITATION_LIVE,
  CONCENTRATION_BAND_BASIS,
  PROVIDER_INDEX_DISCLOSURE,
} from "@/contracts/air-quality";
import { classifyConcentration } from "@/domain/air-quality";
import { areaCoordinatesSchema, resolveArea } from "@/services/air-quality/locations";
import { buildAirQualityUrl, fetchOpenMeteo } from "@/services/air-quality/open-meteo/client";
import { createOpenMeteoCache, getOpenMeteoData } from "@/services/air-quality/open-meteo/cache";
import {
  createOpenMeteoProvider,
  localTimeToIso,
  normaliseMassUnit,
  OPEN_METEO_LIMITATION_CODES,
} from "@/services/air-quality/open-meteo/provider";

/**
 * Open-Meteo provider suite.
 *
 * Every network answer here is a **mock**: a hand-built payload shaped exactly
 * like the provider's documented response. No test calls the live API, so the
 * suite is deterministic and cannot slow down or flake with the provider.
 *
 * The suite is organised around the four things that could go wrong quietly:
 * a payload mapped wrongly, a missing value invented, a failure reported as
 * success, and an index mistaken for an Indian reading.
 */

const MUMBAI = resolveArea("mumbai");
if (!MUMBAI) throw new Error("the mumbai area must exist");

function hourly(count = 72): {
  time: string[];
  pm2_5: (number | null)[];
  pm10: (number | null)[];
  us_aqi: (number | null)[];
  european_aqi: (number | null)[];
} {
  const time: string[] = [];
  const pm25: number[] = [];
  const pm10: number[] = [];
  const us: number[] = [];
  const eu: number[] = [];
  const start = Date.UTC(2026, 10, 27, 0, 0);
  for (let index = 0; index < count; index += 1) {
    const at = new Date(start + index * 3_600_000);
    const day = String(at.getUTCDate()).padStart(2, "0");
    const hour = String(at.getUTCHours()).padStart(2, "0");
    time.push(`2026-11-${day}T${hour}:00`);
    pm25.push(70 + index);
    pm10.push(80 + index);
    us.push(150 + index);
    eu.push(70 + index);
  }
  return { time, pm2_5: pm25, pm10, us_aqi: us, european_aqi: eu };
}

/** A payload with exactly the shape the provider returned for Mumbai. */
function payload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    latitude: 19.0625,
    longitude: 72.875,
    generationtime_ms: 0.03,
    utc_offset_seconds: 19_800,
    timezone: "Asia/Kolkata",
    timezone_abbreviation: "IST",
    elevation: 6,
    current_units: {
      time: "iso8601",
      interval: "seconds",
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
      ...overrides,
    },
    hourly_units: {
      time: "iso8601",
      pm2_5: "\u03bcg/m\u00b3",
      pm10: "\u03bcg/m\u00b3",
      us_aqi: "USAQI",
      european_aqi: "EAQI",
    },
    hourly: hourly(),
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function fetchReturning(response: Response | (() => Response)) {
  return vi.fn(async () =>
    typeof response === "function" ? response() : response,
  ) as unknown as typeof fetch;
}

function providerWith(fetchImpl: typeof fetch, cache = createOpenMeteoCache(30 * 60 * 1000)) {
  return {
    provider: createOpenMeteoProvider({ fetchImpl, cache }),
    cache,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("request construction", () => {
  it("targets the documented endpoint with only allowlisted parameters", () => {
    const url = buildAirQualityUrl(MUMBAI);
    expect(url.origin + url.pathname).toBe(OPEN_METEO_ENDPOINT);
    expect(url.searchParams.get("latitude")).toBe("19.0760");
    expect(url.searchParams.get("longitude")).toBe("72.8777");
    expect(url.searchParams.get("timezone")).toBe("Asia/Kolkata");
    expect(url.searchParams.get("forecast_days")).toBe("3");
    expect(url.searchParams.get("current")).toBe(
      "pm2_5,pm10,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone,us_aqi,european_aqi",
    );
    expect(url.searchParams.get("hourly")).toBe("pm2_5,pm10,us_aqi,european_aqi");
  });

  it("accepts only a closed list of areas, never coordinates from a caller", () => {
    expect(resolveArea("mumbai")?.latitude).toBe(19.076);
    expect(resolveArea("19.0760,72.8777")).toBeNull();
    expect(resolveArea("atlantis")).toBeNull();
    // Out-of-range coordinates cannot even be described by the schema.
    expect(
      areaCoordinatesSchema.safeParse({
        id: "nowhere",
        label: "Nowhere",
        latitude: 95,
        longitude: 200,
        timezone: "UTC",
      }).success,
    ).toBe(false);
  });

  it("rejects an area id that is not configured without any network call", async () => {
    const fetchImpl = fetchReturning(jsonResponse(payload()));
    const { provider } = providerWith(fetchImpl);
    const result = await provider.fetchObservation({ area: "atlantis", now: new Date() });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("no_observation");
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe("a valid provider response", () => {
  it("maps the current hour, its units and its provenance", async () => {
    const { provider } = providerWith(fetchReturning(jsonResponse(payload())));
    const result = await provider.fetchObservation({ area: "mumbai", now: new Date() });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const observation = result.observation;
    expect(observation.value).toBe(58.8);
    // The provider writes U+03BC; the app vocabulary uses U+00B5.
    expect(observation.unit).toBe("\u00b5g/m\u00b3");
    // 18:30 IST is 13:00 UTC — the offset is applied, not assumed.
    expect(observation.observedAt).toBe("2026-11-27T13:00:00.000Z");
    expect(observation.kind).toBe("modelled");
    expect(observation.basis).toBe("live");
    expect(observation.source.label).toBe(OPEN_METEO_SOURCE.label);
    expect(observation.source.attributionUrl).toBe("https://open-meteo.com/");
    expect(observation.location).toMatchObject({
      areaId: "mumbai",
      timezone: "Asia/Kolkata",
    });
    expect(observation.origin).toBe("live");
  });

  it("keeps every pollutant in the provider's own unit and includes nulls", async () => {
    const { provider } = providerWith(
      fetchReturning(jsonResponse(payload({ nitrogen_dioxide: null }))),
    );
    const result = await provider.fetchObservation({ area: "mumbai", now: new Date() });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const pollutants = result.observation.pollutants ?? [];
    expect(pollutants.map((p) => p.code)).toEqual([
      "pm2_5",
      "pm10",
      "carbon_monoxide",
      "nitrogen_dioxide",
      "sulphur_dioxide",
      "ozone",
    ]);
    const no2 = pollutants.find((p) => p.code === "nitrogen_dioxide");
    // A null stays null: not 0, not dropped, not borrowed from another gas.
    expect(no2?.value).toBeNull();
    expect(no2?.unit).toBe("\u03bcg/m\u00b3");
    expect(pollutants.find((p) => p.code === "pm10")?.value).toBe(62.9);
  });

  it("separates the current hour from the forecast series", async () => {
    const { provider } = providerWith(fetchReturning(jsonResponse(payload())));
    const result = await provider.fetchObservation({ area: "mumbai", now: new Date() });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const { observation } = result;
    expect(observation.forecast.length).toBeGreaterThan(0);
    expect(observation.forecast.length).toBeLessThanOrEqual(18);
    for (const point of observation.forecast) {
      expect(Date.parse(point.at)).toBeGreaterThanOrEqual(Date.parse(observation.observedAt));
    }
    // The forecast is a series, never a re-presentation of the current value.
    expect(observation.forecast.map((p) => p.value)).not.toEqual(
      new Array(observation.forecast.length).fill(observation.value),
    );
  });

  it("keeps US AQI and European AQI distinct, labelled and non-CPCB", async () => {
    const { provider } = providerWith(fetchReturning(jsonResponse(payload())));
    const result = await provider.fetchObservation({ area: "mumbai", now: new Date() });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const indices = result.observation.indices ?? [];
    expect(indices).toHaveLength(2);
    const us = indices.find((i) => i.code === "us_aqi");
    const eu = indices.find((i) => i.code === "european_aqi");
    expect(us).toMatchObject({ value: 192, unit: "USAQI", isCpcb: false });
    expect(eu).toMatchObject({ value: 73, unit: "EAQI", isCpcb: false });
    expect(us?.standard).toBe(OPEN_METEO_INDEX_STANDARD.us_aqi.full);
    expect(eu?.standard).toBe(OPEN_METEO_INDEX_STANDARD.european_aqi.full);
    // Two different standards with two different numbers: never merged, never averaged.
    expect(us?.value).not.toBe(eu?.value);
    expect(us?.standard).not.toBe(eu?.standard);
    expect(us?.isCpcb).toBe(false);
    expect(eu?.isCpcb).toBe(false);
  });
});

describe("missing data", () => {
  it("reports no observation when the current PM2.5 is null instead of substituting", async () => {
    const { provider } = providerWith(fetchReturning(jsonResponse(payload({ pm2_5: null }))));
    const result = await provider.fetchObservation({ area: "mumbai", now: new Date() });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe("no_observation");
    expect(result.detail).toMatch(/no current PM2\.5/i);
    // PM10 was present but must not stand in for PM2.5.
    expect(result.detail).not.toMatch(/62\.9/);
  });

  it("refuses a payload with no current block at all", async () => {
    const body = payload();
    delete body.current;
    const result = await fetchOpenMeteo(MUMBAI, { fetchImpl: fetchReturning(jsonResponse(body)) });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("invalid_payload");
  });
});

describe("provider failure modes", () => {
  it("reports invalid JSON", async () => {
    const fetchImpl = fetchReturning(
      new Response("<html>bad gateway</html>", { status: 200 }) as Response,
    );
    const result = await fetchOpenMeteo(MUMBAI, { fetchImpl });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("invalid_json");
  });

  it("reports HTTP 429 as a retryable rate limit", async () => {
    const result = await fetchOpenMeteo(MUMBAI, {
      fetchImpl: fetchReturning(jsonResponse({ error: true, reason: "Too many requests" }, 429)),
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("rate_limited");
      expect(result.status).toBe(429);
      expect(result.retryable).toBe(true);
    }
  });

  it("reports HTTP 500 as a retryable server error", async () => {
    const result = await fetchOpenMeteo(MUMBAI, {
      fetchImpl: fetchReturning(new Response("boom", { status: 500 })),
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("http_server_error");
      expect(result.retryable).toBe(true);
    }
  });

  it("reports a timeout, and passes an abort signal to fetch", async () => {
    const seen: { signal?: AbortSignal | undefined } = {};
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      seen.signal = init?.signal ?? undefined;
      const error = new Error("The operation was aborted due to timeout");
      error.name = "TimeoutError";
      throw error;
    });
    const result = await fetchOpenMeteo(MUMBAI, {
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("timeout");
      expect(result.retryable).toBe(true);
    }
    expect(seen.signal).toBeDefined();
  });

  it("reports a network error and never throws to the caller", async () => {
    const fetchImpl = vi.fn(async () => {
      const error = new Error("getaddrinfo ENOTFOUND");
      error.name = "TypeError";
      throw error;
    });
    const result = await fetchOpenMeteo(MUMBAI, {
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("network");
  });

  it("refuses a response that came from a different host", async () => {
    const response = jsonResponse(payload());
    Object.defineProperty(response, "url", { value: "https://evil.example.com/v1/air-quality" });
    const result = await fetchOpenMeteo(MUMBAI, { fetchImpl: fetchReturning(response) });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("network");
  });
});

describe("cache", () => {
  it("serves the second call from cache without another provider request", async () => {
    const fetchImpl = fetchReturning(jsonResponse(payload()));
    const cache = createOpenMeteoCache(30 * 60 * 1000);
    const { provider } = providerWith(fetchImpl, cache);
    const now = new Date("2026-11-27T13:05:00Z");

    const first = await provider.fetchObservation({ area: "mumbai", now });
    const second = await provider.fetchObservation({ area: "mumbai", now });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(first.ok && first.observation.origin).toBe("live");
    expect(second.ok && second.observation.origin).toBe("cached");
    // A cache hit is a different transport, not a different value.
    if (first.ok && second.ok) {
      expect(second.observation.value).toBe(first.observation.value);
      expect(second.observation.retrievedAt).toBe(first.observation.retrievedAt);
      expect(second.observation.cacheAgeMs).toBe(0);
    }
  });

  it("expires the entry after the TTL and fetches again", async () => {
    // A fresh Response per call: a consumed body cannot be read twice.
    const fetchImpl = fetchReturning(() => jsonResponse(payload()));
    const cache = createOpenMeteoCache(30 * 60 * 1000);
    const provider = createOpenMeteoProvider({ fetchImpl, cache });

    const t0 = new Date("2026-11-27T13:00:00Z");
    const t1 = new Date("2026-11-27T13:29:00Z");
    const t2 = new Date("2026-11-27T13:31:00Z");

    await provider.fetchObservation({ area: "mumbai", now: t0 });
    await provider.fetchObservation({ area: "mumbai", now: t1 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    const after = await provider.fetchObservation({ area: "mumbai", now: t2 });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(after.ok && after.observation.origin).toBe("live");
  });

  it("does not overwrite a good entry with a failure", async () => {
    const cache = createOpenMeteoCache(30 * 60 * 1000);
    const location = MUMBAI;
    await getOpenMeteoData(location, {
      cache,
      nowMs: 1_000,
      fetchImpl: fetchReturning(jsonResponse(payload())),
    });
    // A second call inside the TTL is a hit, so the failing fetch never runs.
    const failing = vi.fn(async () => {
      throw new Error("should not be called");
    });
    const hit = await getOpenMeteoData(location, {
      cache,
      nowMs: 2_000,
      fetchImpl: failing as unknown as typeof fetch,
    });
    expect(hit.ok).toBe(true);
    if (hit.ok) expect(hit.origin).toBe("cached");
    expect(failing).not.toHaveBeenCalled();
  });

  it("collapses concurrent requests into one upstream call", async () => {
    const fetchImpl = fetchReturning(jsonResponse(payload()));
    const cache = createOpenMeteoCache(30 * 60 * 1000);
    const options = { cache, nowMs: 5_000, fetchImpl };
    const [a, b, c] = await Promise.all([
      getOpenMeteoData(MUMBAI, options),
      getOpenMeteoData(MUMBAI, options),
      getOpenMeteoData(MUMBAI, options),
    ]);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect([a.ok, b.ok, c.ok]).toEqual([true, true, true]);
  });
});

describe("provenance and honesty", () => {
  it("never labels a model value as measured or as a station reading", async () => {
    const { provider } = providerWith(fetchReturning(jsonResponse(payload())));
    const result = await provider.fetchObservation({ area: "mumbai", now: new Date() });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const { observation } = result;
    expect(observation.kind).toBe("modelled");
    expect(observation.source.label).toMatch(/model-based/i);
    expect(observation.limitationCodes).toContain("regional_grid_not_station");
    expect(observation.limitationCodes).toContain(BAND_AVERAGING_LIMITATION_LIVE);
    // Nothing in the source block claims a monitoring station.
    const sourceText = JSON.stringify(observation.source).toLowerCase();
    expect(sourceText).not.toMatch(/station|monitor|cpcb/);
    // The grid resolution is stated, and it is not a ward or a street.
    expect(observation.area.resolution).toBe("regional model grid");
    expect(JSON.stringify(observation.area).toLowerCase()).not.toMatch(/ward|street|building/);
  });

  it("keeps the CPCB band a concentration category, computed from PM2.5 only", () => {
    const band = classifyConcentration("pm2_5", 58.8);
    expect(band.nameKey).toBe("satisfactory");
    expect(CONCENTRATION_BAND_BASIS).toMatch(/concentration/i);
    expect(CONCENTRATION_BAND_BASIS).not.toMatch(/index/i);
    // US AQI 192 and European AQI 73 live in a different vocabulary entirely: they
    // cannot be fed into this function at all, and the disclosure says so.
    expect(PROVIDER_INDEX_DISCLOSURE).toMatch(/Neither is the Indian CPCB/i);
    expect(PROVIDER_INDEX_DISCLOSURE).toMatch(/not comparable|Neither is comparable/i);
  });

  it("declares the provider's own limitations rather than the fixture's", async () => {
    const { provider } = providerWith(fetchReturning(jsonResponse(payload())));
    const result = await provider.fetchObservation({ area: "mumbai", now: new Date() });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(OPEN_METEO_LIMITATION_CODES).toEqual(result.observation.limitationCodes);
    expect(result.observation.limitationCodes).not.toContain("sample_not_current");
  });
});

describe("timestamp and unit helpers", () => {
  it("applies the provider's offset instead of the server's timezone", () => {
    expect(localTimeToIso("2026-11-27T18:30", 19_800)).toBe("2026-11-27T13:00:00.000Z");
    expect(localTimeToIso("2026-11-28T00:00", 19_800)).toBe("2026-11-27T18:30:00.000Z");
    expect(localTimeToIso("2026-11-28T00:00", 0)).toBe("2026-11-28T00:00:00.000Z");
    expect(localTimeToIso("not-a-time", 0)).toBeNull();
  });

  it("normalises only the micro sign and refuses any other unit", () => {
    expect(normaliseMassUnit("\u03bcg/m\u00b3")).toBe("\u00b5g/m\u00b3");
    expect(normaliseMassUnit("\u00b5g/m\u00b3")).toBe("\u00b5g/m\u00b3");
    expect(normaliseMassUnit("ppb")).toBeNull();
    expect(normaliseMassUnit("mg/m3")).toBeNull();
  });
});
