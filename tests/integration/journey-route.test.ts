/* eslint-disable @typescript-eslint/no-explicit-any -- the problem+json envelope is asserted field by field. */
import { describe, expect, it } from "vitest";
import { POST } from "../../app/api/journey/compare/route";

/** The route, called the way Next calls it: one `Request` in, one `Response` out. */

const URL_BASE = "http://127.0.0.1:3201/api/journey/compare";

const VALID = {
  departureAt: "2026-11-20T14:45:00+05:30",
  distanceKm: 4.2,
  minutes: 30,
  modes: ["walk", "bus"],
  fares: { walk: 0, bus: 15 },
};

async function call(
  body: unknown,
  options: { query?: string; raw?: string; method?: string } = {},
) {
  const url = `${URL_BASE}${options.query ?? ""}`;
  const response = await POST(
    new Request(url, {
      method: options.method ?? "POST",
      headers: { "content-type": "application/json" },
      body: options.raw ?? JSON.stringify(body),
    }),
  );
  // The envelope is asserted field by field; `any` keeps the failures readable.
  return { response, json: (await response.json()) as Record<string, any> };
}

describe("POST /api/journey/compare — success", () => {
  it("returns the comparison and its meta, uncached", async () => {
    const { response, json } = await call(VALID);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(json.data.exposure.state).toBe("present");
    expect(json.data.exposure.bandOrdinal).toBe(2);
    expect(json.data.exposure.bandIndicative).toBe(true);
    expect(json.meta.exposureUsable).toBe(true);
    expect(json.meta.isDemo).toBe(true);
    expect(json.meta.provider.isLive).toBe(false);
  });

  it("serves the indicative band with its averaging qualification", async () => {
    const { json } = await call(VALID);
    expect(json.data.exposure.bandBasis).toContain("CPCB PM2.5");
    expect(json.data.exposure.limitationCodes).toContain("cpcb_24h_reference_3h_forecast");
    // "official" appears only inside a negation, never as a claim.
    expect(json.data.exposure.formula).toContain("not an official AQI value");
    expect(JSON.stringify(json).toLowerCase()).not.toContain("is the official");
  });

  it("never returns an index, a score or a total", async () => {
    const { json } = await call(VALID);
    const text = JSON.stringify(json);
    // No field carries a combined judgement (the prose may say "no score").
    for (const field of ['"index"', '"score"', '"rank"', '"total"', '"totalInr"', '"saving"']) {
      expect(text).not.toContain(field);
    }
    expect(text).not.toContain("recommended");
  });

  it("keeps the fares as user-provided values", async () => {
    const { json } = await call(VALID);
    expect(json.data.modes).toEqual([
      {
        mode: "walk",
        emissions: {
          state: "unavailable",
          reason: "no_verified_factor",
          limitationCodes: ["no_emissions_factor"],
        },
        cost: { state: "provided", currency: "INR", amountInr: 0 },
      },
      {
        mode: "bus",
        emissions: {
          state: "unavailable",
          reason: "no_verified_factor",
          limitationCodes: ["no_emissions_factor"],
        },
        cost: { state: "provided", currency: "INR", amountInr: 15 },
      },
    ]);
    expect(json.data.pairs[0].cost).toEqual({
      state: "comparable",
      currency: "INR",
      differenceInr: -15,
    });
  });

  it("reports an expired sample as an absence, still at 200", async () => {
    const { response, json } = await call(VALID, { query: "?scenario=expired" });
    expect(response.status).toBe(200);
    expect(json.data.exposure.state).toBe("absent");
    expect(json.data.exposure.reason).toBe("observation_expired");
    expect(json.meta.exposureUsable).toBe(false);
    expect(json.data.modes).toHaveLength(2);
  });
});

describe("POST /api/journey/compare — refusals", () => {
  const cases: Array<[string, unknown]> = [
    ["a date without a time", { ...VALID, departureAt: "2026-11-20" }],
    ["a timestamp without an offset", { ...VALID, departureAt: "2026-11-20T14:45:00" }],
    ["one mode", { ...VALID, modes: ["bus"] }],
    ["five modes", { ...VALID, modes: ["walk", "cycle", "bus", "train", "metro"] }],
    ["a repeated mode", { ...VALID, modes: ["bus", "bus"] }],
    ["a zero distance", { ...VALID, distanceKm: 0 }],
    ["a fare above the ceiling", { ...VALID, fares: { bus: 10001 } }],
    ["a negative duration", { ...VALID, minutes: -1 }],
    ["a fractional duration", { ...VALID, minutes: 7.5 }],
  ];

  for (const [label, body] of cases) {
    it(`rejects ${label} with 400 and no data`, async () => {
      const { response, json } = await call(body);
      expect(response.status).toBe(400);
      expect(json.code).toBe("INVALID_INPUT");
      expect(json.data).toBeUndefined();
      expect(response.headers.get("cache-control")).toBe("no-store");
    });
  }

  it("rejects a client-supplied forecast, anchor or band", async () => {
    for (const extra of [
      { forecast: [{ at: "2026-11-20T09:00:00.000Z", value: 10 }] },
      { anchor: { at: "2026-11-20T09:00:00.000Z", value: 10 } },
      { bandOrdinal: 6 },
      { household: { travel: "car" } },
      { aqi: 42 },
    ]) {
      const { response, json } = await call({ ...VALID, ...extra });
      expect(response.status).toBe(400);
      expect(json.code).toBe("INVALID_INPUT");
      expect(json.issues?.length).toBeGreaterThan(0);
      expect(json.issues[0].message).toContain("Unrecognized");
    }
  });

  it("rejects malformed JSON", async () => {
    const { response, json } = await call(undefined, { raw: "{not json" });
    expect(response.status).toBe(400);
    expect(json.detail).toContain("JSON");
  });

  it("rejects an unknown query parameter", async () => {
    const { response, json } = await call(VALID, { query: "?nope=1" });
    expect(response.status).toBe(400);
    expect(json.code).toBe("INVALID_INPUT");
  });

  it("rejects an unknown scenario instead of silently falling back", async () => {
    const { response } = await call(VALID, { query: "?scenario=tomorrow" });
    expect(response.status).toBe(400);
  });
});

describe("POST /api/journey/compare — unavailable source", () => {
  it("answers 503 with a typed code and no data, category or fallback", async () => {
    const { response, json } = await call(VALID, { query: "?scenario=unavailable" });
    expect(response.status).toBe(503);
    expect(json.code).toBe("JOURNEY_SOURCE_UNAVAILABLE");
    expect(json.data).toBeUndefined();
    expect(json.exposureUsable).toBe(false);
    expect(json.isDemo).toBe(true);
    expect(JSON.stringify(json)).not.toContain("bandOrdinal");
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("carries no stack trace in the problem body", async () => {
    const { json } = await call(VALID, { query: "?scenario=unavailable" });
    expect(JSON.stringify(json)).not.toContain("at ");
    expect(json.stack).toBeUndefined();
  });
});
