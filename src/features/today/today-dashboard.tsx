"use client";

import { AirQualityHero } from "@/features/today/air-quality-hero";
import { LiveAirPanel } from "@/features/today/live-air-panel";
import { BriefingPreview } from "@/features/today/briefing-preview";
import { ForecastChart } from "@/features/today/forecast-chart";
import { PlanTimeline } from "@/features/today/plan-timeline";
import { QuickNav } from "@/features/today/quick-nav";
import { HouseholdSummary } from "@/features/household/household-summary";
import type { TodayView } from "@/domain/today";
import type { DataMode } from "@/contracts/air-quality";

/**
 * Screen order follows the questions a person actually asks, not the data model:
 * what is it → what does it mean → what changes over the day → what do I do →
 * why → where next. The briefing sits after the plan so the deterministic copy
 * can reference it rather than duplicate it.
 */
export function TodayDashboard({
  view,
  dataMode,
  factsId,
}: {
  view: TodayView;
  /** Where these numbers came from, so copy can name it accurately (R-82). */
  dataMode?: DataMode | undefined;
  /** Hash of the current facts, computed on the server; `null` when there are none. */
  factsId: string | null;
}) {
  // An expired sample has no band, plan or briefing to show: the hero explains
  // the absence and the page offers the next honest step instead of a chart
  // drawn from data that no longer describes the current hour.
  if (view.currency !== "current") {
    return (
      <div
        className="space-y-6 sm:space-y-8"
        data-testid="today-dashboard"
        data-currency={view.currency}
      >
        <AirQualityHero view={view} dataMode={dataMode} />
        <QuickNav />
      </div>
    );
  }

  return (
    <div className="space-y-6 sm:space-y-8" data-testid="today-dashboard" data-currency="current">
      <AirQualityHero view={view} dataMode={dataMode} />
      {view.live ? (
        <LiveAirPanel
          live={view.live}
          observedAt={view.observedAt}
          retrievedAt={view.concentration.retrievedAt}
          freshness={view.freshness}
        />
      ) : null}
      <HouseholdSummary />
      <ForecastChart view={view} />
      <PlanTimeline view={view} dataMode={dataMode} />
      <BriefingPreview view={view} dataMode={dataMode} factsId={factsId ?? ""} />
      <QuickNav />
    </div>
  );
}
