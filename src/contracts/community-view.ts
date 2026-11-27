import type { ClockInfo, FreshnessAssessment } from "@/domain/freshness";

/**
 * The community brief's server `meta`, shared by the route and the screen.
 *
 * It lives in `contracts/` because it crosses the server/client wire: the page
 * renders it and the API returns it. UI code must not import a server service for
 * a type (ESLint `no-restricted-imports`), and the two surfaces must not drift.
 */
export interface CommunityMeta {
  generatedAt: string;
  dataKind: "modelled";
  isDemo: true;
  demoProvenance: "synthetic" | "recorded";
  fixtureId: string;
  area: { id: string; label: string; resolution: string };
  sources: string[];
  confidence: "high" | "medium" | "low";
  provider: { id: string; label: string; clockMode: "scenario" | "real"; isLive: false };
  freshness: FreshnessAssessment;
  clock: ClockInfo;
  coverage: {
    horizonHours: 12;
    periods: string;
    modelRun: string | null;
    hasStations: false;
  };
  trendUsable: boolean;
}
