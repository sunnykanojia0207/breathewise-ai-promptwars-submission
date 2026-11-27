import { NextResponse } from "next/server";
import { z } from "zod";
import { getEnv } from "@/lib/env";
import { getTodayResult, SnapshotUnavailableError } from "@/services/today";
import {
  BAND_AVERAGING_LIMITATION,
  CONCENTRATION_BAND_BASIS,
  FORECAST_AVERAGING,
  PM25_REFERENCE_AVERAGING,
} from "@/contracts/air-quality";
import { classifyConcentration } from "@/domain/air-quality";
import { DATA_SCENARIOS, type DataScenario } from "@/services/air-quality/scenarios";
import type { PresentEvidence } from "@/domain/evidence";

export const dynamic = "force-dynamic";

/**
 * GET /api/air-quality — the current hour plus the fixture forecast
 * (contract: docs/API.md §2).
 *
 * This route is a projection of the same service the page renders
 * (`getTodayResult`), so the screen and the API cannot disagree about a value or
 * a freshness state — including the expired case, where both refuse to present
 * the sample as the current hour.
 *
 * `no-store` on every response: a sample value must never be cached as if it were
 * a reading, and a freshness label must never be cached at all.
 */
const baseQuery = z
  .object({
    area: z
      .string()
      .regex(/^[a-z][a-z0-9-]{1,30}$/)
      .default("mumbai"),
    window: z.enum(["current", "24h"]).default("current"),
  })
  .strict();

const devQuery = baseQuery.extend({
  /** Development-only. Rejected as an unknown key in production by `baseQuery`. */
  scenario: z.enum(DATA_SCENARIOS).optional(),
});

function problem(
  status: number,
  code: string,
  title: string,
  detail: string,
  extra: Record<string, unknown> = {},
) {
  return NextResponse.json(
    { type: "about:blank", title, status, code, detail, retryable: status >= 500, ...extra },
    {
      status,
      headers: { "content-type": "application/problem+json", "cache-control": "no-store" },
    },
  );
}

function invalidQuery(message: string) {
  return problem(400, "INVALID_INPUT", "Invalid query", message);
}

export async function GET(request: Request) {
  const env = getEnv();
  const dev = env.NODE_ENV !== "production";
  const url = new URL(request.url);
  const query = Object.fromEntries(url.searchParams);
  const parsed = (dev ? devQuery : baseQuery).safeParse(query);

  if (!parsed.success) {
    return invalidQuery(parsed.error.issues[0]?.message ?? "Bad query");
  }

  // Development-only; in production `scenario` is not part of the schema at all.
  const scenario = (dev && "scenario" in parsed.data ? parsed.data.scenario : undefined) as
    DataScenario | undefined;

  let result;
  try {
    result = await getTodayResult({ scenario });
  } catch (error) {
    if (error instanceof SnapshotUnavailableError) {
      const { failure, freshness, clock, provider } = error.snapshot;
      return problem(
        503,
        "AIR_QUALITY_UNAVAILABLE",
        "Air-quality data unavailable",
        failure?.detail ?? "The provider returned no observation.",
        {
          reason: freshness.reason ?? failure?.reason ?? "provider_unavailable",
          provider: { id: provider.id, label: provider.label, isLive: false },
          freshness,
          clock,
          isDemo: true,
          // Explicit: there is no fallback number anywhere in this response.
          usableForCurrentGuidance: false,
        },
      );
    }
    throw error;
  }

  const { view, snapshot } = result;
  const { freshness, clock, provider, observation } = snapshot;

  if (parsed.data.area !== view.area.id) {
    return problem(
      400,
      "INVALID_INPUT",
      "Unknown area",
      `This build serves "${view.area.id}" only. No other area is synthesised on request.`,
    );
  }

  const baseMeta = {
    generatedAt: view.generatedAt,
    dataKind: view.demoProvenance === "synthetic" ? "modelled" : (observation?.kind ?? "modelled"),
    isDemo: true,
    demoProvenance: view.demoProvenance,
    fixtureId: view.fixtureId,
    sources: [view.source.id, "cpcb-naqi"],
    confidence: observation?.confidence ?? "low",
    provider: {
      id: provider.id,
      label: provider.label,
      clockMode: provider.clockMode,
      isLive: false,
    },
    freshness,
    clock,
    usableForCurrentGuidance: view.currency === "current",
  };

  if (view.currency !== "current") {
    // Expired: the observation exists but is no longer "the current hour". No
    // band, no forecast and no numeric value are served as current data.
    return NextResponse.json(
      {
        data: {
          area: view.area,
          pollutant: "pm2_5",
          concentration: view.concentration,
          band: null,
          forecast: [],
          recordedSample: view.recordedValue
            ? {
                state: "recorded",
                value: view.recordedValue.value,
                unit: view.recordedValue.unit,
                observedAt: view.observedAt,
                label: "recorded_sample_not_current",
              }
            : null,
        },
        meta: baseMeta,
      },
      { headers: { "cache-control": "no-store" } },
    );
  }

  const band = classifyConcentration(view.pollutant, view.concentration.value);
  const concentration: PresentEvidence<number> = view.concentration;

  return NextResponse.json(
    {
      data: {
        area: view.area,
        pollutant: "pm2_5",
        concentration,
        band: {
          ordinal: band.ordinal,
          nameKey: band.nameKey,
          basis: CONCENTRATION_BAND_BASIS,
          /** The band is indicative only: see averagingDisclosure. */
          indicative: true,
          averaging: {
            reference: PM25_REFERENCE_AVERAGING,
            forecast: FORECAST_AVERAGING,
            limitationCode: BAND_AVERAGING_LIMITATION,
          },
        },
        forecast:
          parsed.data.window === "24h"
            ? view.forecast.points.map((point) => ({
                at: point.at,
                concentration: {
                  state: "present",
                  kind: concentration.kind,
                  value: point.value,
                  unit: concentration.unit,
                  sourceId: concentration.sourceId,
                  sourceLabel: concentration.sourceLabel,
                  observedAt: point.at,
                  retrievedAt: concentration.retrievedAt,
                  resolution: concentration.resolution,
                  interval: concentration.interval,
                  confidence: concentration.confidence,
                  isDemo: true,
                  demoProvenance: view.demoProvenance,
                  limitations: [],
                  limitationCodes: view.limitationCodes,
                },
              }))
            : [],
      },
      meta: baseMeta,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
