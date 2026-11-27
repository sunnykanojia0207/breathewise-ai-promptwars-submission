import type { ClockInfo, FreshnessAssessment } from "@/domain/freshness";

/**
 * The `meta` and pre-comparison context the journey service returns.
 *
 * These live in `contracts/` rather than beside the service because they cross the
 * server/client boundary: `POST /api/journey/compare` returns this exact object,
 * and the `/journeys` screen renders it. Keeping one definition means the page and
 * the API cannot drift, and UI code never imports a server module for a type.
 */

/** Coverage and measurement period, in the exact words the UI must show. */
export interface JourneyForecastMeta {
  /** The source's own averaging period, e.g. "1 h mean". Never inferred. */
  interval: string;
  /** CPCB's PM2.5 breakpoints are 24-hour averages. */
  referencePeriod: "24-hour";
  /** The regional forecast publishes three-hourly points. */
  forecastPeriod: "three-hourly";
  coverage: {
    from: string;
    to: string;
    fromLocalDate: string;
    fromLocalTime: string;
    toLocalDate: string;
    toLocalTime: string;
  } | null;
  anchorRule: string;
  maxAnchorDistanceMinutes: number;
}

export interface JourneyMeta {
  generatedAt: string;
  dataKind: "modelled";
  isDemo: true;
  demoProvenance: "synthetic" | "recorded";
  fixtureId: string;
  area: { id: string; label: string; resolution: string };
  sources: string[];
  confidence: string;
  provider: { id: string; label: string; clockMode: "scenario" | "real"; isLive: false };
  freshness: FreshnessAssessment;
  clock: ClockInfo;
  forecast: JourneyForecastMeta;
  /** `false` whenever the exposure panel is a typed absence. */
  exposureUsable: boolean;
}

export type JourneyFailureReason =
  "no_observation" | "provider_unavailable" | "forecast_metadata_unavailable";

/** What the screen needs before the first comparison. */
export interface JourneyContext {
  available: boolean;
  forecast: JourneyForecastMeta;
  freshness: FreshnessAssessment;
  demoProvenance: "synthetic" | "recorded";
  provider: JourneyMeta["provider"];
  clock: ClockInfo;
  /** `null` when the context is usable; otherwise the reason it is not. */
  reason: JourneyFailureReason | null;
}
