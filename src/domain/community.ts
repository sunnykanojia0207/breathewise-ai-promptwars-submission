import referenceJson from "../../data/reference/community-actions.json";
import {
  COMMUNITY_ACTION_IDS,
  COMMUNITY_LIMITATION_CODES,
  COMMUNITY_SOURCES,
  MAX_SELECTED_ACTIONS,
  MIN_SELECTED_ACTIONS,
  SUMMARY_KEYS,
  TREND_HORIZON_HOURS,
  communityReferenceSchema,
  orderSelection,
  type CommunityAction,
  type CommunityActionId,
  type CommunityBrief,
  type CommunityReference,
  type TrendAbsenceReason,
} from "@/contracts/community";
import type { Confidence, DemoProvenance, PresentEvidence } from "@/domain/evidence";
import type { FreshnessState } from "@/domain/freshness";
import type { LimitationCode } from "@/contracts/fixture";
import type { MessageKey, Translate } from "@/lib/i18n";

/**
 * The Community Clean-Air Brief, computed once per request from the same regional
 * forecast sample Today renders.
 *
 * Pure: it takes the snapshot's facts as an argument and returns a brief. It reads
 * no clock, no cookie, no request and no network. The only file it reads is the
 * action library, which is validated at module load so an uncited action cannot
 * ship (and so the summary can quote a source for every line it prints).
 *
 * What it deliberately cannot do:
 *  - name a ward, a street, a building or a station;
 *  - show a point that was not published by the source (no hourly curve);
 *  - turn a seasonal or general action into a measured effect;
 *  - rank, score or recommend a combination of actions.
 */

export const COMMUNITY_REFERENCE: CommunityReference = communityReferenceSchema.parse(
  referenceJson as unknown,
);

export const COMMUNITY_ACTIONS: readonly CommunityAction[] = COMMUNITY_REFERENCE.actions.map(
  (action) => ({
    id: action.id,
    tier: action.tier,
    season: action.season,
    titleKey: action.titleKey,
    whyKey: action.whyKey,
    sourceId: action.sourceId,
    citation: action.citation,
  }),
);

/** The facts a brief needs from the air-quality snapshot. Structurally a subset of it. */
export interface CommunitySourceInput {
  area: { id: "mumbai"; label: string; resolution: string };
  unit: "µg/m³";
  interval: string;
  /** When the sample was generated: shown as the model run, only when present. */
  generatedAt: string | null;
  observedAt: string;
  retrievedAt: string;
  sourceId: string;
  sourceLabel: string;
  licence: string;
  confidence: Confidence;
  demoProvenance: DemoProvenance;
  freshness: FreshnessState;
  limitationCodes: readonly LimitationCode[];
  forecast: readonly { at: string; value: number }[];
  currency: "current" | "expired" | "unavailable";
  absenceReason: "no_observation" | "source_unavailable" | "observation_expired" | null;
}

const ABSENT_REASON: Record<"expired" | "unavailable", TrendAbsenceReason> = {
  expired: "observation_expired",
  unavailable: "source_unavailable",
};

function isStrictlyIncreasing(points: readonly { at: string }[]): boolean {
  return points.every(
    (point, index) => index === 0 || Date.parse(point.at) > Date.parse(points[index - 1]!.at),
  );
}

/**
 * The published points inside the horizon, counted from the first one.
 *
 * No resampling, no interpolation, no synthetic hourly point: a 12-hour window
 * over a three-hourly series is five published values, and the chart says so.
 */
export function selectTrendWindow(
  points: readonly { at: string; value: number }[],
): { at: string; value: number }[] {
  const first = points[0];
  if (!first) return [];
  const horizonEnd = Date.parse(first.at) + TREND_HORIZON_HOURS * 60 * 60 * 1000;
  return points.filter((point) => {
    const at = Date.parse(point.at);
    return at >= Date.parse(first.at) && at <= horizonEnd;
  });
}

function stepHours(points: readonly { at: string }[]): number {
  if (points.length < 2) return 0;
  const gaps: number[] = [];
  for (let index = 1; index < points.length; index += 1) {
    gaps.push(
      (Date.parse(points[index]!.at) - Date.parse(points[index - 1]!.at)) / (60 * 60 * 1000),
    );
  }
  // The most common gap: the published cadence, not an average that could be 2.5 h.
  const counts = new Map<number, number>();
  for (const gap of gaps) counts.set(gap, (counts.get(gap) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? 0;
}

function provenanceFor(
  source: CommunitySourceInput,
  point: { at: string; value: number },
): PresentEvidence<number> {
  return {
    state: "present",
    kind: "modelled",
    value: point.value,
    unit: source.unit,
    sourceId: source.sourceId,
    sourceLabel: source.sourceLabel,
    observedAt: point.at,
    retrievedAt: source.retrievedAt,
    resolution: source.area.resolution,
    interval: source.interval as PresentEvidence<number>["interval"],
    confidence: source.confidence,
    isDemo: true,
    demoProvenance: source.demoProvenance,
    limitations: [...source.limitationCodes],
    limitationCodes: [...source.limitationCodes],
  };
}

export function buildCommunityBrief(source: CommunitySourceInput): CommunityBrief {
  const window = source.currency === "current" ? selectTrendWindow(source.forecast) : [];
  const step = stepHours(window);
  const trendIsUsable = window.length >= 3 && step > 0 && isStrictlyIncreasing(window);

  const trend: CommunityBrief["trend"] = trendIsUsable
    ? {
        state: "present",
        points: window.map((point) => ({ at: point.at, value: point.value })),
        unit: source.unit,
        interval: source.interval,
        stepHours: step,
        horizonHours: TREND_HORIZON_HOURS,
      }
    : {
        state: "absent",
        reason:
          source.currency === "current" ? "no_published_points" : ABSENT_REASON[source.currency],
      };

  const first = window[0] ?? source.forecast[0] ?? { at: source.observedAt, value: 0 };

  return {
    schemaVersion: 1,
    area: { id: source.area.id, label: source.area.label },
    coverage: {
      scope: "regional-model-grid",
      resolution: source.area.resolution,
      horizonHours: TREND_HORIZON_HOURS,
      periods: source.interval,
      modelRun: source.generatedAt,
      hasStations: false,
      stationsConfigured: 0,
      forecastNotObserved: true,
    },
    trend,
    actions: [...COMMUNITY_ACTIONS],
    selection: { min: MIN_SELECTED_ACTIONS, max: MAX_SELECTED_ACTIONS },
    guidanceOnly: true,
    freshness: source.freshness,
    currency: source.currency,
    limitationCodes: [...COMMUNITY_LIMITATION_CODES],
    provenance: provenanceFor(source, first),
    licence: source.licence,
  };
}

/** Alias kept for the phase plan's name: one brief, one builder. */
export const buildCommunityBriefFromSource = buildCommunityBrief;

/**
 * The single source of truth for copied text and `navigator.share` text.
 *
 * Structure is decided here, never in a component; the words come from translation
 * keys, so the Hindi summary is generated by the same code path. Three facts are
 * unconditional: the regional limitation, the attribution block and the demo label
 * — they are present even when the reader has selected nothing.
 */
export interface ShareSummaryInput {
  brief: CommunityBrief;
  selectedIds: readonly string[];
  /** The §8 attribution block, already translated. */
  attribution: string;
  /** The demo label, already translated. */
  demoLabel: string;
  translate: Translate;
}

export function formatShareSummary({
  brief,
  selectedIds,
  attribution,
  demoLabel,
  translate: t,
}: ShareSummaryInput): string {
  const ordered = orderSelection(brief, selectedIds);
  const selected = ordered
    .map((id) => brief.actions.find((action) => action.id === id))
    .filter((action): action is CommunityAction => Boolean(action));

  const coverageLine =
    brief.trend.state === "present"
      ? t(SUMMARY_KEYS.coverage, {
          area: brief.area.label,
          hours: brief.trend.horizonHours,
          points: brief.trend.points.length,
          step: brief.trend.stepHours,
          periods: brief.coverage.periods,
        })
      : t("community.summary.coverageAbsent");

  const actionsBlock =
    selected.length === 0
      ? t(SUMMARY_KEYS.none)
      : [
          t(SUMMARY_KEYS.actionsHeading, { count: selected.length }),
          ...selected.map((action, index) =>
            [
              t(SUMMARY_KEYS.actionLine, {
                index: index + 1,
                title: t(action.titleKey as MessageKey),
              }),
              t("community.summary.actionWhy", { why: t(action.whyKey as MessageKey) }),
              t(SUMMARY_KEYS.actionSource, {
                source: COMMUNITY_SOURCES[action.sourceId].publisher,
              }),
            ].join("\n"),
          ),
        ].join("\n");

  return [
    t(SUMMARY_KEYS.heading, { area: brief.area.label }),
    t(SUMMARY_KEYS.limitation),
    coverageLine,
    actionsBlock,
    `${t(SUMMARY_KEYS.attributionHeading)}\n${attribution}`,
    `${t(SUMMARY_KEYS.demoHeading)}\n${demoLabel}`,
  ].join("\n\n");
}

/** Action ids in library order — the tray renders and the summary prints the same order. */
export function orderSelectedActions(
  brief: CommunityBrief,
  selectedIds: readonly string[],
): CommunityActionId[] {
  return orderSelection(brief, selectedIds);
}

export { COMMUNITY_ACTION_IDS };
