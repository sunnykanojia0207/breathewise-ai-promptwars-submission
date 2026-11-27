import { z } from "zod";
import {
  BAND_AVERAGING_LIMITATION,
  CONCENTRATION_BAND_BASIS,
  type BandOrdinal,
} from "@/contracts/air-quality";
import type { TRAVEL } from "@/contracts/household";

/**
 * Journey comparison contracts (Phase 3.2-a, docs/PHASE_3_PLAN.md §7, ADR-029).
 *
 * Three facts are encoded here rather than hoped for:
 *
 *  1. The mode vocabulary is closed and canonical (OD-3.4). Household travel
 *     answers preselect one of these modes; they never introduce a second list.
 *  2. The three dimensions are separate. There is no field anywhere for a score,
 *     a rating, a winner, a recommendation, a CO₂ amount, a saving or a health
 *     outcome — so a later edit cannot quietly add one without changing this file
 *     and its tests.
 *  3. Cost exists only if the reader typed it. There is no distance → fare
 *     calculation and no default fare, because a guessed fare is an invented
 *     number (AGENTS.md §5.2).
 */

/** Canonical journey modes (OD-3.4). `train` is the suburban local train. */
export const JOURNEY_MODES = [
  "walk",
  "cycle",
  "two-wheeler",
  "bus",
  "train",
  "metro",
  "car",
] as const;
export type JourneyMode = (typeof JOURNEY_MODES)[number];

/** The three dimensions, always in this order and never merged. */
export const JOURNEY_DIMENSIONS = ["exposure", "emissions", "cost"] as const;
export type JourneyDimension = (typeof JOURNEY_DIMENSIONS)[number];

/**
 * Maps a household travel answer to a preselected mode. It is a total, explicit
 * 1:1 table — a preference never becomes a different mode by inference, and
 * `train` stays the local train rather than being read as `metro`.
 */
export const PRESELECTED_MODE: Readonly<Record<(typeof TRAVEL)[number], JourneyMode>> = {
  walk: "walk",
  "two-wheeler": "two-wheeler",
  car: "car",
  bus: "bus",
  train: "train",
};

/** Distinct facts, not one sentence: no points, an expired snapshot, a dead provider. */
export const EXPOSURE_ABSENCE_REASONS = [
  "insufficient_input",
  "no_observation",
  "observation_expired",
  "outside_forecast_coverage",
  "forecast_gap",
  "source_unavailable",
] as const;
export type ExposureAbsenceReason = (typeof EXPOSURE_ABSENCE_REASONS)[number];

/** The emissions position in this phase: one reason, for all seven modes. */
export const EMISSIONS_ABSENCE_REASON = "no_verified_factor" as const;

export const COST_STATES = ["not-modelled", "provided"] as const;
export type CostState = (typeof COST_STATES)[number];

/** Codes, never prose: the UI maps each to a translatable limitation line. */
export const JOURNEY_LIMITATION_CODES = [
  "three_hourly_forecast",
  "regional_not_route",
  "not_a_dose",
  "no_emissions_factor",
  "mode_duration_unavailable",
  /** CPCB PM2.5 breakpoints are 24-hour averages; the forecast is three-hourly. */
  BAND_AVERAGING_LIMITATION,
] as const;
export type JourneyLimitationCode = (typeof JOURNEY_LIMITATION_CODES)[number];

export const CURRENCY = "INR" as const;

/** Distance bounds, so a typo cannot become a 4,000 km Mumbai commute. */
export const DISTANCE_MIN_KM = 0.1;
export const DISTANCE_MAX_KM = 100;
/** Upper bound on a stated duration: 12 hours. */
export const DURATION_MAX_MINUTES = 720;
/** A single trip's fare, in whole or part rupees. 0 is a real answer (free). */
export const FARE_MIN_INR = 0;
export const FARE_MAX_INR = 10000;
export const MODES_MIN = 2;
export const MODES_MAX = 4;

/**
 * A journey is never anchored to a point further away than this. A 3-hourly series
 * keeps the nearest point within 90 minutes; a sparser series (a provider gap) is
 * a typed `forecast_gap` absence rather than a stale value passed off as current.
 * Exactly 90 minutes is still valid.
 */
export const MAX_ANCHOR_DISTANCE_MINUTES = 90;

/** Time zone every displayed date and time is rendered in, and nothing else. */
export const DISPLAY_TIME_ZONE = "Asia/Kolkata" as const;

/**
 * India's UTC offset is a constant +05:30 (no daylight saving), so a local
 * wall-clock departure can be encoded unambiguously without reading a clock or a
 * tz database. The future picker takes a date and a time in India-local terms and
 * produces exactly this string; the engine then works purely in instants.
 */
export const INDIA_UTC_OFFSET = "+05:30" as const;

/**
 * The stated rule for choosing a forecast anchor, quoted in the UI and tests.
 * Stated in absolute time on purpose: hour-of-day arithmetic would wrap midnight
 * and compare two different days as if they were the same.
 */
export const ANCHOR_SELECTION_RULE =
  "the published forecast point nearest the departure instant, measured as the absolute " +
  "difference between timestamps in Asia/Kolkata time; an exact tie goes to the earlier " +
  "timestamp; a departure outside the forecast's coverage returns no anchor; a nearest point " +
  `further than ${MAX_ANCHOR_DISTANCE_MINUTES} minutes is a forecast gap, not an anchor; ` +
  "no value is ever interpolated or extrapolated";

const isoTimestamp = z
  .string()
  .refine((value) => !Number.isNaN(Date.parse(value)) && value.includes("T"), {
    message: "must be an ISO 8601 timestamp",
  });

/**
 * A departure instant must be unambiguous: an ISO 8601 date-time with an explicit
 * offset (`Z` or `±HH:MM`). A bare local time or a date-only string is rejected,
 * because the same wall-clock hour means different instants in different zones.
 */
export const departureAtSchema = z
  .string()
  .refine(
    (value) =>
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.test(value) &&
      !Number.isNaN(Date.parse(value)),
    {
      message:
        "must be an ISO 8601 date-time with an explicit offset, for example 2026-11-20T14:30:00+05:30",
    },
  );

const finiteNumber = z.number().finite();

const uniqueModes = (modes: readonly JourneyMode[]) => new Set(modes).size === modes.length;

/**
 * Comparison input. Deliberately carries no household object, no name, no
 * location beyond the coarse area the forecast already is, and no free text.
 */
export const journeyCompareInputSchema = z
  .object({
    distanceKm: finiteNumber.min(DISTANCE_MIN_KM).max(DISTANCE_MAX_KM),
    /** Optional on purpose: without it there is no exposure opportunity to state. */
    minutes: z.number().int().min(0).max(DURATION_MAX_MINUTES).optional(),
    modes: z
      .array(z.enum(JOURNEY_MODES))
      .min(MODES_MIN)
      .max(MODES_MAX)
      .refine(uniqueModes, { message: "modes must be unique" }),
    /**
     * When the journey starts, as an instant with an explicit offset. This is the
     * only time input: the engine derives the India-local anchor from it and reads
     * no clock, so the same request always selects the same forecast point.
     */
    departureAt: departureAtSchema,
    /**
     * Per-mode fare the reader typed. Absent = not modelled, never 0.
     * `partialRecord`: a fare for one mode must not require a fare for the other
     * six, and an unknown mode key is still rejected.
     */
    fares: z
      .partialRecord(z.enum(JOURNEY_MODES), finiteNumber.min(FARE_MIN_INR).max(FARE_MAX_INR))
      .optional(),
  })
  .strict();
export type JourneyCompareInput = z.infer<typeof journeyCompareInputSchema>;

/** A forecast point as the journey engine reads it: an instant and a value. */
export const journeyForecastPointSchema = z
  .object({ at: isoTimestamp, value: finiteNumber.min(0) })
  .strict();

export const journeyForecastSourceSchema = z
  .object({
    sourceId: z.string().min(3),
    sourceLabel: z.string().min(3),
    resolution: z.string().min(3),
    observedAt: isoTimestamp,
    isDemo: z.boolean(),
  })
  .strict();
export type JourneyForecastSource = z.infer<typeof journeyForecastSourceSchema>;

/**
 * The forecast the comparison is allowed to use, with its freshness already
 * assessed by the caller (`domain/freshness.ts`). Keeping freshness in the input
 * makes the engine clock-free and lets a test assert the expired branch directly.
 */
export const journeyForecastSchema = z
  .object({
    points: z.array(journeyForecastPointSchema),
    /** Categories are per pollutant, so the forecast must declare which one it is. */
    pollutant: z.literal("pm2_5"),
    unit: z.literal("µg/m³"),
    source: journeyForecastSourceSchema,
    freshness: z.enum(["fresh", "aging", "stale", "expired", "unavailable"]),
  })
  .strict();
export type JourneyForecast = z.infer<typeof journeyForecastSchema>;

/**
 * Limitation codes are a set rendered in order: a duplicate is a bug in the
 * assembler, not a second limitation, so it is rejected at the boundary.
 */
const limitationCodes = z
  .array(z.enum(JOURNEY_LIMITATION_CODES))
  .min(1)
  .refine((codes) => new Set(codes).size === codes.length, {
    message: "limitation codes must not repeat",
  });

const bandNameKeySchema = z.enum([
  "good",
  "satisfactory",
  "moderate",
  "poor",
  "veryPoor",
  "severe",
]);

/**
 * Exposure opportunity: the CPCB **PM2.5 concentration category** of the nearest
 * forecast anchor to the departure instant, with the journey's minutes. Ordinal +
 * minutes — never a dose, an intake, a route measurement or a personal risk.
 * It is computed once for the journey and is deliberately not repeated per mode.
 */
export const exposureOpportunitySchema = z.discriminatedUnion("state", [
  z
    .object({
      state: z.literal("present"),
      bandNameKey: bandNameKeySchema,
      minutes: z.number().int().min(0).max(DURATION_MAX_MINUTES),
      /** Category position 1–6. Never an AQI index value. */
      bandOrdinal: z.number().int().min(1).max(6),
      /** The same basis label, so no surface can call this an AQI index. */
      bandBasis: z.literal(CONCENTRATION_BAND_BASIS),
      /** Always indicative: 24-hour CPCB breakpoints on a three-hourly point. */
      bandIndicative: z.literal(true),
      anchor: z
        .object({
          /** The published point's own instant, preserved exactly as it arrived. */
          at: isoTimestamp,
          value: finiteNumber.min(0),
          unit: z.literal("µg/m³"),
          pollutant: z.literal("pm2_5"),
          /** The anchor's date in Asia/Kolkata, `YYYY-MM-DD`, for display. */
          localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          /** The anchor's 24-hour time in Asia/Kolkata, `HH:mm`, for display. */
          localTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
          /**
           * Absolute minutes between the departure instant and the anchor.
           * Bounded by `MAX_ANCHOR_DISTANCE_MINUTES`: a nearer point is required
           * for a valid comparison.
           */
          minutesFromDeparture: finiteNumber.min(0).max(MAX_ANCHOR_DISTANCE_MINUTES),
        })
        .strict(),
      scope: z.literal("journey"),
      formula: z.string().min(40),
      limitationCodes: limitationCodes,
    })
    .strict(),
  z
    .object({
      state: z.literal("absent"),
      reason: z.enum(EXPOSURE_ABSENCE_REASONS),
      limitationCodes: limitationCodes,
    })
    .strict(),
]);
export type ExposureOpportunity = z.infer<typeof exposureOpportunitySchema>;
/** Category position type, shared with the band contracts. */
export type ExposureBandOrdinal = BandOrdinal;

/** Emissions: unavailable for every mode, in this phase and the next. */
export const emissionsAvailabilitySchema = z
  .object({
    state: z.literal("unavailable"),
    reason: z.literal(EMISSIONS_ABSENCE_REASON),
    limitationCodes: limitationCodes,
  })
  .strict();
export type EmissionsAvailability = z.infer<typeof emissionsAvailabilitySchema>;

/** Cost: what the reader typed for this mode, or an explicit "not modelled". */
export const userCostSchema = z.discriminatedUnion("state", [
  z
    .object({
      state: z.literal("provided"),
      currency: z.literal(CURRENCY),
      amountInr: finiteNumber.min(FARE_MIN_INR).max(FARE_MAX_INR),
    })
    .strict(),
  z
    .object({
      state: z.literal("not-modelled"),
      currency: z.literal(CURRENCY),
    })
    .strict(),
]);
export type UserCost = z.infer<typeof userCostSchema>;

/**
 * One mode's row: emissions and cost only. Exposure is **not** repeated here,
 * because a regional forecast cannot produce a per-mode reading and rendering the
 * same value three times would imply three measurements.
 */
export const modeComparisonSchema = z
  .object({
    mode: z.enum(JOURNEY_MODES),
    emissions: emissionsAvailabilitySchema,
    cost: userCostSchema,
  })
  .strict();
export type ModeComparison = z.infer<typeof modeComparisonSchema>;

/**
 * A pair, with each dimension compared only where a comparison exists.
 * `exposure` is never comparable: the forecast is regional, so no per-mode
 * exposure difference can be stated. There is no `winner` field by design.
 */
export const pairwiseComparisonSchema = z
  .object({
    a: z.enum(JOURNEY_MODES),
    b: z.enum(JOURNEY_MODES),
    exposure: z
      .object({
        state: z.literal("not-comparable"),
        reason: z.literal("regional_not_route"),
      })
      .strict(),
    emissions: emissionsAvailabilitySchema,
    cost: z.discriminatedUnion("state", [
      z
        .object({
          state: z.literal("comparable"),
          currency: z.literal(CURRENCY),
          differenceInr: finiteNumber,
        })
        .strict(),
      z.object({ state: z.literal("not-modelled"), currency: z.literal(CURRENCY) }).strict(),
    ]),
  })
  .strict();
export type PairwiseComparison = z.infer<typeof pairwiseComparisonSchema>;

export const journeyCompareOutputSchema = z
  .object({
    distanceKm: finiteNumber.min(DISTANCE_MIN_KM).max(DISTANCE_MAX_KM),
    /** Echoed exactly as validated: the instant the comparison was computed for. */
    departureAt: departureAtSchema,
    /** The one journey duration, user-provided; `null` when none was stated. */
    minutes: z.number().int().min(0).max(DURATION_MAX_MINUTES).nullable(),
    durationSource: z.literal("user-provided"),
    /** Stated explicitly so no screen can imply a per-mode exposure reading. */
    exposureScope: z.literal("journey"),
    /** The single journey-level exposure panel. There is no per-mode exposure. */
    exposure: exposureOpportunitySchema,
    modes: z
      .array(modeComparisonSchema)
      .min(MODES_MIN)
      .max(MODES_MAX)
      .refine((rows) => uniqueModes(rows.map((row) => row.mode)), {
        message: "modes must be unique",
      }),
    pairs: z.array(pairwiseComparisonSchema),
    formula: z.string().min(40),
    limitationCodes: limitationCodes,
  })
  .strict();
export type JourneyCompareOutput = z.infer<typeof journeyCompareOutputSchema>;
