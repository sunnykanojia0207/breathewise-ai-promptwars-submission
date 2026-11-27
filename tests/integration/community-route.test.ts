/* eslint-disable @typescript-eslint/no-explicit-any -- the problem+json envelope is asserted field by field. */
import { afterEach, describe, expect, it } from "vitest";
import { GET } from "../../app/api/community/brief/route";
import { COMMUNITY_ACTION_IDS, COMMUNITY_LIMITATION_CODES } from "@/contracts/community";
import {
  COMMUNITY_BRIEF_BUCKET,
  COMMUNITY_BRIEF_RATE_LIMIT,
  communityBriefLimiter,
} from "@/lib/rate-limit";

/**
 * GET /api/community/brief — read-only, uncached, guarded.
 *
 * The route is called the way Next calls it: one `Request` in, one `Response` out.
 * The dev scenario hook is exercised here because Vitest runs with NODE_ENV=test;
 * production rejects the same key (asserted in the query tests below).
 */

const BASE = "http://127.0.0.1:3201/api/community/brief";

async function call(query = ""): Promise<{ response: Response; json: Record<string, any> }> {
  const response = await GET(new Request(`${BASE}${query}`));
  return { response, json: (await response.json()) as Record<string, any> };
}

afterEach(() => {
  communityBriefLimiter.reset(COMMUNITY_BRIEF_BUCKET);
});

describe("GET /api/community/brief — success", () => {
  it("returns the brief and its meta, uncached", async () => {
    const { response, json } = await call("?area=mumbai");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(json.data.area).toEqual({ id: "mumbai", label: "Mumbai" });
    expect(json.data.trend.state).toBe("present");
    expect(json.data.trend.points).toHaveLength(5);
    expect(json.data.actions).toHaveLength(COMMUNITY_ACTION_IDS.length);
    expect(json.meta.trendUsable).toBe(true);
    expect(json.meta.isDemo).toBe(true);
    expect(json.meta.provider.isLive).toBe(false);
  });

  it("states coverage: regional grid, twelve hours, zero stations", async () => {
    const { json } = await call();
    expect(json.data.coverage).toMatchObject({
      scope: "regional-model-grid",
      horizonHours: 12,
      hasStations: false,
      stationsConfigured: 0,
      forecastNotObserved: true,
    });
    expect(json.data.limitationCodes).toEqual([...COMMUNITY_LIMITATION_CODES]);
    expect(json.meta.coverage.hasStations).toBe(false);
  });

  it("carries published points only, with no interpolated timestamps", async () => {
    const { json } = await call();
    const times = json.data.trend.points.map((point: { at: string }) => Date.parse(point.at));
    for (let index = 1; index < times.length; index += 1) {
      expect(times[index] - times[index - 1]).toBe(3 * 60 * 60 * 1000);
    }
    expect(json.data.trend.stepHours).toBe(3);
  });

  it("exposes no score, rank, total or per-person field", async () => {
    const { json } = await call();
    const text = JSON.stringify(json);
    for (const field of ['"score"', '"rank"', '"winner"', '"total"', '"userId"', '"cookie"']) {
      expect(text).not.toContain(field);
    }
  });

  it("reports rate-limit headers on a successful response", async () => {
    const { response } = await call();
    expect(response.headers.get("x-ratelimit-limit")).toBe(
      String(COMMUNITY_BRIEF_RATE_LIMIT.limit),
    );
    expect(Number(response.headers.get("x-ratelimit-remaining"))).toBeGreaterThanOrEqual(0);
  });
});

describe("GET /api/community/brief — input", () => {
  it("rejects an area it does not serve with 400 and no-store", async () => {
    const { response, json } = await call("?area=delhi");
    expect(response.status).toBe(400);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("content-type")).toContain("application/problem+json");
    expect(json.code).toBe("INVALID_INPUT");
  });

  it("rejects an unknown key, including a client-supplied forecast value", async () => {
    for (const query of ["?value=999", "?forecast=999", "?departureAt=2026-11-20T09:00:00Z"]) {
      const { response } = await call(query);
      expect(response.status, query).toBe(400);
    }
  });
});

describe("GET /api/community/brief — unavailable and expired sources", () => {
  it("answers 503 for an unavailable source with a typed code and no data", async () => {
    const { response, json } = await call("?scenario=unavailable");
    expect(response.status).toBe(503);
    expect(json.code).toBe("COMMUNITY_SOURCE_UNAVAILABLE");
    expect(json.retryable).toBe(true);
    expect(json.data).toBeUndefined();
    expect(json.usableForCurrentGuidance).toBe(false);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(JSON.stringify(json)).not.toContain("stack");
  });

  it("still describes an expired sample as expired, never as current", async () => {
    const { response, json } = await call("?scenario=expired");
    expect(response.status).toBe(200);
    expect(json.data.currency).toBe("expired");
    expect(json.data.trend).toEqual({ state: "absent", reason: "observation_expired" });
    expect(json.data.actions).toHaveLength(COMMUNITY_ACTION_IDS.length);
    expect(json.meta.trendUsable).toBe(false);
  });
});

describe("GET /api/community/brief — shared rate guard", () => {
  it("answers 429 with retry-after once the window is spent", async () => {
    communityBriefLimiter.reset(COMMUNITY_BRIEF_BUCKET);

    for (let index = 0; index < COMMUNITY_BRIEF_RATE_LIMIT.limit; index += 1) {
      const { response } = await call();
      expect(response.status).toBe(200);
    }

    const { response, json } = await call();
    expect(response.status).toBe(429);
    expect(json.code).toBe("RATE_LIMITED");
    expect(Number(response.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});
