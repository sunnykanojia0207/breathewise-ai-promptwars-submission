import { describe, expect, it } from "vitest";
import { fixtureSchema } from "@/contracts/fixture";
import { assessFreshness } from "@/domain/freshness";
import { parseEnv } from "@/lib/env";
import { createFixtureProvider } from "@/services/air-quality/fixture-provider";
import {
  ProviderSelectionError,
  resolveAirQualityProvider,
} from "@/services/air-quality/provider-registry";
import { getAirQualitySnapshot, resolveClock } from "@/services/air-quality/snapshot";
import { unavailableProvider } from "@/services/air-quality/unavailable-provider";
import type { AirQualityProvider } from "@/services/air-quality/provider";
import { getTodayResult } from "@/services/today";
import rawFixture from "../../data/fixtures/mumbai-synthetic.json";

const fixture = fixtureSchema.parse(rawFixture);
const HOUR = 60 * 60 * 1000;
const provider = createFixtureProvider();

async function snapshotAt(
  offsetMs: number,
  scenario?: Parameters<typeof getAirQualitySnapshot>[0]["scenario"],
) {
  const requestedNow = new Date(Date.parse(fixture.generatedAt) + offsetMs);
  return getAirQualitySnapshot({ area: "mumbai", provider, requestedNow, scenario });
}

describe("fixture provider", () => {
  it("returns the validated fixture as an observation", async () => {
    const result = await provider.fetchObservation({ area: "mumbai", now: new Date() });
    if (!result.ok) throw new Error("expected a success");
    expect(result.observation.value).toBe(62);
    expect(result.observation.observedAt).toBe(fixture.observedAt);
    expect(result.observation.retrievedAt).toBe(fixture.retrievedAt);
    expect(result.observation.generatedAt).toBe(fixture.generatedAt);
    expect(result.observation.basis).toBe("synthetic");
    expect(result.observation.forecast).toEqual(fixture.forecast);
    expect(result.observation.limitationCodes).toEqual(fixture.limitations);
  });

  it("declares itself offline and scenario-clocked", () => {
    expect(provider.networkAccess).toBe(false);
    expect(provider.dataBasis).toBe("synthetic");
    expect(provider.clockMode).toBe("scenario");
    expect(provider.id).toBe("fixture-demo");
  });

  it("refuses an area it does not serve instead of synthesising one", async () => {
    const result = await provider.fetchObservation({ area: "delhi", now: new Date() });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe("no_observation");
    expect(result.detail).toContain("mumbai");
  });

  it("never rewrites the observation timestamp for the requested time", async () => {
    const late = new Date(Date.parse(fixture.observedAt) + 40 * HOUR);
    const result = await provider.fetchObservation({ area: "mumbai", now: late });
    if (!result.ok) throw new Error("expected a success");
    expect(result.observation.observedAt).toBe(fixture.observedAt);
  });
});

describe("snapshot freshness", () => {
  it("is fresh on the fixture's own scenario clock", async () => {
    const snapshot = await snapshotAt(0);
    expect(snapshot.freshness.state).toBe("fresh");
    expect(snapshot.clock.basis).toBe("scenario");
    expect(snapshot.clock.simulated).toBe(true);
    expect(snapshot.clock.offsetMs).toBe(0);
    expect(snapshot.observation).not.toBeNull();
    expect(snapshot.failure).toBeNull();
  });

  it("produces all five documented states from the same fixture", async () => {
    expect((await snapshotAt(0, "fresh")).freshness.state).toBe("fresh");
    expect((await snapshotAt(0, "aging")).freshness.state).toBe("aging");
    expect((await snapshotAt(0, "stale")).freshness.state).toBe("stale");
    expect((await snapshotAt(0, "expired")).freshness.state).toBe("expired");
    const unavailable = await getAirQualitySnapshot({
      area: "mumbai",
      provider: unavailableProvider,
      requestedNow: new Date(),
      scenario: "unavailable",
    });
    expect(unavailable.freshness.state).toBe("unavailable");
  });

  it("recalculates freshness on every projection and keeps the observation intact", async () => {
    const first = await snapshotAt(0, "fresh");
    const later = await snapshotAt(0, "stale");

    expect(first.observation?.value).toBe(later.observation?.value);
    expect(first.observation?.observedAt).toBe(later.observation?.observedAt);
    expect(first.observation?.retrievedAt).toBe(later.observation?.retrievedAt);
    expect(first.freshness.state).toBe("fresh");
    expect(later.freshness.state).toBe("stale");
    expect(later.freshness.ageMs).toBeGreaterThan(first.freshness.ageMs ?? 0);
  });

  it("changes state over time with a real clock and an unchanged observation", async () => {
    const t0 = new Date(Date.parse(fixture.observedAt) + HOUR);
    const t1 = new Date(Date.parse(fixture.observedAt) + 8 * HOUR);
    const realProvider: AirQualityProvider = { ...provider, clockMode: "real" };

    const early = await getAirQualitySnapshot({
      area: "mumbai",
      provider: realProvider,
      requestedNow: t0,
    });
    const late = await getAirQualitySnapshot({
      area: "mumbai",
      provider: realProvider,
      requestedNow: t1,
    });

    expect(early.freshness.state).toBe("fresh");
    expect(late.freshness.state).toBe("stale");
    expect(early.observation?.observedAt).toBe(late.observation?.observedAt);
    expect(late.clock.basis).toBe("real");
    expect(late.freshness.effectiveAt).toBe(t1.toISOString());
  });

  it("recomputes rather than caching: a third call sees the newest time", async () => {
    let calls = 0;
    const counting: AirQualityProvider = {
      ...provider,
      clockMode: "real",
      async fetchObservation(input) {
        calls += 1;
        return provider.fetchObservation(input);
      },
    };
    const base = Date.parse(fixture.observedAt);
    for (const offset of [HOUR, 3 * HOUR, 9 * HOUR]) {
      await getAirQualitySnapshot({
        area: "mumbai",
        provider: counting,
        requestedNow: new Date(base + offset),
      });
    }
    expect(calls).toBe(3);
  });

  it("reports a provider failure without inventing a value", async () => {
    const snapshot = await getAirQualitySnapshot({
      area: "mumbai",
      provider: unavailableProvider,
      requestedNow: new Date("2026-11-20T09:00:00.000Z"),
    });
    expect(snapshot.observation).toBeNull();
    expect(snapshot.area).toBeNull();
    expect(snapshot.failure?.reason).toBe("provider_unavailable");
    expect(snapshot.freshness.state).toBe("unavailable");
    expect(snapshot.freshness.reason).toBe("provider_unavailable");
    expect(snapshot.freshness.ageMs).toBeNull();
    expect(snapshot.demoProvenance).toBe("synthetic");
  });
});

describe("clock resolution", () => {
  it("falls back to the requested time when there is no observation", async () => {
    const now = new Date("2026-11-20T12:00:00.000Z");
    const clock = resolveClock({ provider, observation: null, requestedNow: now });
    expect(clock.basis).toBe("real");
    expect(clock.effectiveAt).toBe(now.toISOString());
  });

  it("uses the fixture anchor plus the scenario offset", async () => {
    const result = await provider.fetchObservation({ area: "mumbai", now: new Date() });
    if (!result.ok) throw new Error("expected a success");
    const clock = resolveClock({
      provider,
      observation: result.observation,
      requestedNow: new Date("2026-01-01T00:00:00.000Z"),
      scenario: "expired",
    });
    expect(clock.anchorAt).toBe(fixture.generatedAt);
    expect(clock.effectiveAt).toBe(
      new Date(Date.parse(fixture.generatedAt) + 30 * HOUR).toISOString(),
    );
  });

  it("ignores the scenario offset for a real-clock provider", () => {
    const now = new Date("2026-11-20T12:00:00.000Z");
    const clock = resolveClock({
      provider: { ...provider, clockMode: "real" },
      observation: null,
      requestedNow: now,
      scenario: "expired",
    });
    expect(clock.offsetMs).toBe(0);
  });
});

describe("provider selection", () => {
  const env = parseEnv({ NODE_ENV: "development", AIR_QUALITY_PROVIDER: "demo" });

  it("selects the fixture provider for the demo mode", () => {
    expect(resolveAirQualityProvider({ env }).id).toBe("fixture-demo");
  });

  it("never selects the development provider in production", () => {
    const production = parseEnv({ NODE_ENV: "production", AIR_QUALITY_PROVIDER: "demo" });
    expect(() => resolveAirQualityProvider({ env: production, scenario: "unavailable" })).toThrow(
      ProviderSelectionError,
    );
  });

  it("rejects an id that has no enabled implementation", () => {
    // The env enum is the first gate; this is the registry's own guard, reached
    // only if an id without an adapter were ever allowed through.
    expect(() =>
      resolveAirQualityProvider({
        env: { ...env, AIR_QUALITY_PROVIDER: "openaq" as typeof env.AIR_QUALITY_PROVIDER },
      }),
    ).toThrow(ProviderSelectionError);
  });

  it("selects the live adapter only when it is configured, and keeps the demo path offline", () => {
    const demo = resolveAirQualityProvider({ env: { ...env, AIR_QUALITY_PROVIDER: "demo" } });
    expect(demo.networkAccess).toBe(false);
    expect(demo.id).toBe("fixture-demo");

    const live = resolveAirQualityProvider({ env: { ...env, AIR_QUALITY_PROVIDER: "open-meteo" } });
    expect(live.networkAccess).toBe(true);
    expect(live.id).toBe("open-meteo");
    expect(live.clockMode).toBe("real");

    // A development scenario always resolves to the fixture, never to the network.
    const scenario = resolveAirQualityProvider({
      env: { ...env, AIR_QUALITY_PROVIDER: "open-meteo" },
      scenario: "stale",
    });
    expect(scenario.networkAccess).toBe(false);
    expect(resolveAirQualityProvider({ env, scenario: "unavailable" }).networkAccess).toBe(false);
  });
});

describe("Today view from the service", () => {
  it("yields a current view with a freshness assessment on a normal request", async () => {
    const { view, snapshot } = await getTodayResult();
    expect(view.currency).toBe("current");
    expect(view.freshness.state).toBe("fresh");
    expect(snapshot.freshness).toEqual(view.freshness);
    expect(view.clock.effectiveAt).toBe(snapshot.clock.effectiveAt);
  });

  it("yields an absent view for an expired sample, with no band and no forecast", async () => {
    const { view } = await getTodayResult({ scenario: "expired" });
    expect(view.currency).toBe("expired");
    if (view.currency === "current") throw new Error("expected an absent view");
    expect(view.concentration.state).toBe("absent");
    expect(view.absenceReason).toBe("observation_expired");
    expect(view.recordedValue).toEqual({ value: 62, unit: "µg/m³" });
    expect("band" in view).toBe(false);
    expect("forecast" in view).toBe(false);
  });

  it("throws a typed error when the provider fails, with the reason preserved", async () => {
    await expect(getTodayResult({ scenario: "unavailable" })).rejects.toMatchObject({
      name: "SnapshotUnavailableError",
      snapshot: { failure: { reason: "provider_unavailable" } },
    });
  });
});

describe("freshness is not stored", () => {
  it("keeps the assessment out of the fixture contract", () => {
    expect(JSON.stringify(fixture)).not.toContain("freshness");
  });

  it("derives the same state twice from the same inputs", () => {
    const input = {
      observedAt: fixture.observedAt,
      effectiveAt: new Date(fixture.generatedAt),
      basis: "scenario" as const,
    };
    expect(assessFreshness(input)).toEqual(assessFreshness(input));
  });
});
