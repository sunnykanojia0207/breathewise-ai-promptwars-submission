/* eslint-disable @typescript-eslint/no-explicit-any -- the problem+json envelope is asserted field by field. */
import { describe, expect, it, vi } from "vitest";

/**
 * The catch-all in the journey route, isolated.
 *
 * A dedicated file because the failure has to be injected at the service boundary:
 * `getJourneyComparison` is mocked to throw, and `resolveScenario`/`getJourneyContext`
 * still come from the real module so the route's own wiring is exercised.
 *
 * 503 is a statement about the *source* ("the provider cannot answer"). An unexpected
 * application error is not that: it is 500, and the client is told it is retryable.
 */
vi.mock("@/services/journey", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("@/services/journey");
  return {
    ...actual,
    getJourneyComparison: async () => {
      throw new Error("boom: a bug inside the comparison");
    },
  };
});

const { POST } = await import("../../app/api/journey/compare/route");

const BODY = {
  departureAt: "2026-11-20T14:45:00+05:30",
  distanceKm: 4.2,
  minutes: 30,
  modes: ["walk", "bus"],
};

async function call(): Promise<{ response: Response; json: Record<string, any> }> {
  const response = await POST(
    new Request("http://127.0.0.1:3201/api/journey/compare", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(BODY),
    }),
  );
  return { response, json: (await response.json()) as Record<string, any> };
}

describe("POST /api/journey/compare — unexpected failure", () => {
  it("answers 500, not 503, when the application itself throws", async () => {
    const { response, json } = await call();
    expect(response.status).toBe(500);
    expect(json.code).toBe("INTERNAL_ERROR");
    expect(json.retryable).toBe(true);
  });

  it("keeps the envelope uncached and free of internals", async () => {
    const { response, json } = await call();
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("content-type")).toContain("application/problem+json");
    const text = JSON.stringify(json);
    expect(text).not.toContain("boom");
    expect(text).not.toContain("stack");
  });

  it("returns no data and no fallback value", async () => {
    const { json } = await call();
    expect(json.data).toBeUndefined();
    expect(json.detail).toBeTruthy();
  });
});
