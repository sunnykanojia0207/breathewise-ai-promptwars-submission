import "server-only";

import type { AiEvidenceItem, AiRuleItem } from "@/services/ai/context";
import type { CommunityBrief } from "@/contracts/community";
import type { CurrentTodayView } from "@/domain/today";
import { evidenceFromTodayView, type TodayEvidenceExtras } from "@/services/ai/evidence-from-view";

/**
 * Copilot `community` scope evidence (Phase 3.7, OD-3.13).
 *
 * The brief is a *projection* of the same Today view the screen renders, so this
 * builder adds the three facts a community answer actually needs on top of the same
 * current reading and band — it does not introduce a second provider, a scrape or an
 * independent community workflow (OD-3.11 keeps summarisation inside Copilot).
 *
 * Two rules are encoded here rather than in the prompt:
 *  - only `community`-scoped ids are added, so a community answer can never cite an
 *    indoor plan or a journey it was not given;
 *  - the plan's rule ids are **not** supplied in this scope: a community question is
 *    about the area's trend and coverage, not about Today's household plan.
 */
export function evidenceFromCommunityBrief(
  brief: CommunityBrief,
  view: CurrentTodayView,
  extras: TodayEvidenceExtras = {},
): { evidence: AiEvidenceItem[]; rules: AiRuleItem[] } {
  const base = evidenceFromTodayView(view, extras);
  const at = brief.trend.state === "present" ? brief.trend.points[0]!.at : view.clock.effectiveAt;
  const limitations = [...brief.limitationCodes].slice(0, 6);
  const resolution = brief.coverage.resolution;
  // The brief is a projection of the same view, so it carries the view's own demo
  // flag. It used to say `true` unconditionally, which told the model that live
  // model data was a recording.
  const isDemo = base.evidence[0]?.isDemo ?? true;

  const community: AiEvidenceItem[] = [
    {
      id: "community.trend",
      scope: "community",
      label:
        brief.trend.state === "present" ? "twelve-hour published trend" : "trend not available",
      kind: "modelled",
      // Categorical on purpose: a trend state is not a reading. `0` here would be a
      // fabricated concentration.
      value: null,
      unit: null,
      at,
      isDemo,
      resolution,
      limitationCodes: limitations,
    },
    {
      id: "community.coverage",
      scope: "community",
      label: "coverage window",
      kind: "modelled",
      value: brief.coverage.horizonHours,
      unit: "h",
      at: view.clock.effectiveAt,
      isDemo,
      resolution,
      limitationCodes: limitations,
    },
    {
      id: "community.stations",
      scope: "community",
      label: "stations configured in this source",
      kind: "modelled",
      value: brief.coverage.stationsConfigured,
      unit: null,
      at: view.clock.effectiveAt,
      isDemo,
      resolution,
      limitationCodes: limitations,
    },
  ];

  return {
    // Only the two presence facts travel from Today; the peak, cleanest window and
    // the plan belong to the Today scope.
    evidence: [
      ...base.evidence.filter((item) => item.id === "aq.current" || item.id === "band.current"),
      ...community,
    ],
    rules: [],
  };
}
