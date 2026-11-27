import { z } from "zod";
import type { PresentEvidence } from "@/domain/evidence";
import type { FreshnessState } from "@/domain/freshness";
import type { MessageKey } from "@/lib/i18n";

const FRESHNESS_STATES = ["fresh", "aging", "stale", "expired", "unavailable"] as const;

/**
 * Community Clean-Air Brief contracts (Phase 3.3, docs/PHASE_3_PLAN.md §8).
 *
 * Three facts are encoded here rather than hoped for:
 *
 *  1. The action library is closed. Every id, tier, season and source is an enum,
 *     so an edit to `data/reference/community-actions.json` that adds an uncited or
 *     mistranslated action fails at module load instead of rendering.
 *  2. The brief is one region. `Mumbai` is a coarse regional model area; there is
 *     no ward, street, building or station field anywhere in this file, so a later
 *     edit cannot introduce a precision the source does not have.
 *  3. Nothing here is a social feature. There is no field for a post, a comment, a
 *     reaction, a report, a ranking or a profile — the route inventory test asserts
 *     that no other community endpoint exists either.
 */

/** The one area this brief covers (C-4 naming: the screen is `/community`). */
export const COMMUNITY_AREAS = ["mumbai"] as const;
export type CommunityArea = (typeof COMMUNITY_AREAS)[number];

/** Twelve hours: the window the brief draws, counted from the first published point. */
export const TREND_HORIZON_HOURS = 12;

/** Two or three actions make a brief. Fewer is a draft, more is a shopping list. */
export const MIN_SELECTED_ACTIONS = 2;
export const MAX_SELECTED_ACTIONS = 3;

export const COMMUNITY_TIERS = ["household", "community"] as const;
export type CommunityTier = (typeof COMMUNITY_TIERS)[number];

export const COMMUNITY_SEASONS = ["all-year", "winter", "summer", "monsoon"] as const;
export type CommunitySeason = (typeof COMMUNITY_SEASONS)[number];

/**
 * Closed action vocabulary. A test asserts this tuple matches the reference file
 * exactly, so an id can only change by changing the contract and its copy.
 */
export const COMMUNITY_ACTION_IDS = [
  "household/kitchen-exhaust-when-cooking",
  "household/skip-incense-and-candles",
  "household/hepa-cleaner-one-room",
  "household/damp-clean-during-dust",
  "community/no-open-burning",
  "community/one-short-trip-without-a-car",
  "community/share-the-school-run",
  "community/walk-together-once-a-week",
] as const;
export type CommunityActionId = (typeof COMMUNITY_ACTION_IDS)[number];

/** Closed source vocabulary, quoted from `docs/DATA_SOURCES_AND_LICENSING.md` §8. */
export const COMMUNITY_SOURCE_IDS = ["who-2021-aqg", "epa-indoor-air", "epa-air-cleaners"] as const;
export type CommunitySourceId = (typeof COMMUNITY_SOURCE_IDS)[number];

export const COMMUNITY_SOURCES: Record<
  CommunitySourceId,
  { publisher: string; title: string; url: string; retrievedAt: string }
> = {
  "who-2021-aqg": {
    publisher: "World Health Organization",
    title: "WHO global air quality guidelines (2021)",
    url: "https://www.who.int/publications/i/item/9789240034228",
    retrievedAt: "2026-11-24",
  },
  "epa-indoor-air": {
    publisher: "U.S. Environmental Protection Agency",
    title: "Improving Indoor Air Quality",
    url: "https://www.epa.gov/indoor-air-quality-iaq/improving-indoor-air-quality",
    retrievedAt: "2026-11-24",
  },
  "epa-air-cleaners": {
    publisher: "U.S. Environmental Protection Agency",
    title: "Guide to Air Cleaners in the Home",
    url: "https://www.epa.gov/indoor-air-quality-iaq/guide-air-cleaners-home",
    retrievedAt: "2026-11-24",
  },
};

/**
 * Codes, never prose. Every one of them is true of this brief on every request:
 * the trend is a forecast, the area is a model grid, no station is configured,
 * the points are three-hourly, and the PM2.5 band uses 24-hour breakpoints.
 */
export const COMMUNITY_LIMITATION_CODES = [
  "forecast_not_observation",
  "regional_not_ward",
  "no_stations_configured",
  "three_hourly_forecast",
  "cpcb_24h_reference_3h_forecast",
] as const;
export type CommunityLimitationCode = (typeof COMMUNITY_LIMITATION_CODES)[number];

/** Why the trend is absent. Distinct facts, never one vague sentence. */
export const TREND_ABSENCE_REASONS = [
  "no_observation",
  "observation_expired",
  "source_unavailable",
  "no_published_points",
] as const;
export type TrendAbsenceReason = (typeof TREND_ABSENCE_REASONS)[number];

const messageKey = z.string().min(3).max(80);
const timestamp = z.string().refine((value) => !Number.isNaN(Date.parse(value)), {
  message: "expected an ISO 8601 timestamp",
});

/** Shape of `data/reference/community-actions.json`, validated at module load. */
export const communityReferenceSchema = z
  .object({
    schemaVersion: z.literal(1),
    domain: z.literal("community-air-actions"),
    updatedAt: z.string().refine((value) => !Number.isNaN(Date.parse(value))),
    conventions: z.record(z.string(), z.string().min(1)),
    sources: z
      .array(
        z
          .object({
            id: z.enum(COMMUNITY_SOURCE_IDS),
            publisher: z.string().min(3),
            title: z.string().min(3),
            url: z.string().url().startsWith("https://"),
            retrievedAt: z.string().refine((value) => !Number.isNaN(Date.parse(value))),
          })
          .strict(),
      )
      .length(COMMUNITY_SOURCE_IDS.length),
    actions: z
      .array(
        z
          .object({
            id: z.enum(COMMUNITY_ACTION_IDS),
            tier: z.enum(COMMUNITY_TIERS),
            season: z.enum(COMMUNITY_SEASONS),
            titleKey: messageKey,
            whyKey: messageKey,
            sourceId: z.enum(COMMUNITY_SOURCE_IDS),
            citation: z.string().min(40),
            basis: z.string().min(40),
            verifiedAt: z.string().refine((value) => !Number.isNaN(Date.parse(value))),
          })
          .strict(),
      )
      .length(COMMUNITY_ACTION_IDS.length),
  })
  .strict()
  .refine((data) => new Set(data.actions.map((action) => action.id)).size === data.actions.length, {
    message: "reference data must not repeat an action id",
  })
  .refine((data) => new Set(data.sources.map((source) => source.id)).size === data.sources.length, {
    message: "reference data must not repeat a source id",
  })
  .refine((data) => data.actions.every((action) => action.id.startsWith(`${action.tier}/`)), {
    message: "reference action id must be prefixed with its own tier",
  })
  .refine(
    (data) =>
      data.actions.every((action) => {
        const source = data.sources.find((candidate) => candidate.id === action.sourceId);
        return source ? action.citation.includes(source.url) : false;
      }),
    { message: "reference action citation must contain the URL of the source it names" },
  )
  .refine((data) => data.actions.every((action) => action.titleKey !== action.whyKey), {
    message: "an action needs a distinct title and reason key",
  });

export type CommunityReference = z.infer<typeof communityReferenceSchema>;
export type CommunityReferenceAction = CommunityReference["actions"][number];

/** The action as it appears in a brief: keys, tier, season and its citation. */
export const communityActionSchema = z
  .object({
    id: z.enum(COMMUNITY_ACTION_IDS),
    tier: z.enum(COMMUNITY_TIERS),
    season: z.enum(COMMUNITY_SEASONS),
    titleKey: messageKey,
    whyKey: messageKey,
    sourceId: z.enum(COMMUNITY_SOURCE_IDS),
    citation: z.string().min(40),
  })
  .strict();
export type CommunityAction = z.infer<typeof communityActionSchema>;

/** Coverage facts. `hasStations` is `false` today and is stated, not omitted. */
export const communityCoverageSchema = z
  .object({
    scope: z.literal("regional-model-grid"),
    resolution: z.string().min(3),
    horizonHours: z.literal(TREND_HORIZON_HOURS),
    /** The observation's own averaging period, copied from the source. */
    periods: z.string().min(2),
    /** When the sample was generated. `null` when the source did not state it. */
    modelRun: timestamp.nullable(),
    hasStations: z.literal(false),
    stationsConfigured: z.literal(0),
    forecastNotObserved: z.literal(true),
  })
  .strict();
export type CommunityCoverage = z.infer<typeof communityCoverageSchema>;

/** The 12-hour trend, as published points only — never an hourly curve. */
export const communityTrendSchema = z.discriminatedUnion("state", [
  z
    .object({
      state: z.literal("present"),
      points: z
        .array(z.object({ at: timestamp, value: z.number().finite() }).strict())
        .min(3)
        .max(5),
      unit: z.literal("µg/m³"),
      interval: z.string().min(2),
      /** Typical gap between published points, derived from the timestamps. */
      stepHours: z.number().int().positive(),
      horizonHours: z.literal(TREND_HORIZON_HOURS),
    })
    .strict(),
  z
    .object({
      state: z.literal("absent"),
      reason: z.enum(TREND_ABSENCE_REASONS),
    })
    .strict(),
]);
export type CommunityTrend = z.infer<typeof communityTrendSchema>;

/** Everything the brief computes; provenance is attached as typed evidence. */
export const communityBriefSchema = z
  .object({
    schemaVersion: z.literal(1),
    area: z.object({ id: z.enum(COMMUNITY_AREAS), label: z.string().min(2) }).strict(),
    coverage: communityCoverageSchema,
    trend: communityTrendSchema,
    actions: z.array(communityActionSchema).length(COMMUNITY_ACTION_IDS.length),
    selection: z
      .object({
        min: z.literal(MIN_SELECTED_ACTIONS),
        max: z.literal(MAX_SELECTED_ACTIONS),
      })
      .strict(),
    /** Always true: the actions are guidance, whether or not a trend is present. */
    guidanceOnly: z.literal(true),
    freshness: z.enum(FRESHNESS_STATES),
    /** `current` only when the observation may be shown as this moment's air. */
    currency: z.enum(["current", "expired", "unavailable"]),
    limitationCodes: z
      .array(z.enum(COMMUNITY_LIMITATION_CODES))
      .min(1)
      .refine((codes) => new Set(codes).size === codes.length, {
        message: "limitation codes must be unique",
      }),
  })
  .strict();
export type CommunityBriefData = z.infer<typeof communityBriefSchema>;
export type CommunityFreshness = FreshnessState;

/**
 * The brief a screen receives. Provenance is its own typed object so the existing
 * `EvidenceBar` can render it unchanged; the JSON body stays exactly the schema
 * above.
 */
export interface CommunityBrief extends CommunityBriefData {
  /** Typed provenance for the first published point: the one value the brief cites. */
  provenance: PresentEvidence<number>;
  /** The source licence line, verbatim from the fixture; never rewritten in the UI. */
  licence: string;
}

/** Why a share summary could not be built. Thrown, never rendered. */
export class CommunitySelectionError extends Error {
  override readonly name = "CommunitySelectionError";
}

/**
 * Order a selection the way the library is ordered, drop duplicates and refuse an
 * id that is not in the brief. The UI gets a predictable order for free: the
 * summary never depends on the order the reader clicked.
 */
export function orderSelection(
  brief: CommunityBrief,
  selectedIds: readonly string[],
): CommunityActionId[] {
  const known = new Set(brief.actions.map((action) => action.id));
  const unique = new Set<CommunityActionId>();

  for (const id of selectedIds) {
    if (!known.has(id as CommunityActionId)) {
      throw new CommunitySelectionError(`Unknown community action: ${id}`);
    }
    unique.add(id as CommunityActionId);
  }

  if (unique.size > MAX_SELECTED_ACTIONS) {
    throw new CommunitySelectionError(`A brief holds at most ${MAX_SELECTED_ACTIONS} actions`);
  }

  return brief.actions.map((action) => action.id).filter((id) => unique.has(id));
}

/** Message keys used by `formatShareSummary`. Structure lives here, words live in JSON. */
export const SUMMARY_KEYS = {
  heading: "community.summary.heading",
  limitation: "community.summary.limitation",
  coverage: "community.summary.coverage",
  actionsHeading: "community.summary.actionsHeading",
  actionLine: "community.summary.actionLine",
  actionSource: "community.summary.actionSource",
  none: "community.summary.none",
  attributionHeading: "community.summary.attributionHeading",
  demoHeading: "community.summary.demoHeading",
} as const satisfies Record<string, MessageKey>;
