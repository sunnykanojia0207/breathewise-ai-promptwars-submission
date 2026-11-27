import {
  ANCHOR_SELECTION_RULE,
  CURRENCY,
  DISPLAY_TIME_ZONE,
  EMISSIONS_ABSENCE_REASON,
  INDIA_UTC_OFFSET,
  JOURNEY_MODES,
  MAX_ANCHOR_DISTANCE_MINUTES,
  PRESELECTED_MODE,
  journeyCompareInputSchema,
  journeyCompareOutputSchema,
  journeyForecastSchema,
  type EmissionsAvailability,
  type ExposureAbsenceReason,
  type ExposureOpportunity,
  type JourneyCompareInput,
  type JourneyCompareOutput,
  type JourneyForecast,
  type JourneyLimitationCode,
  type JourneyMode,
  type ModeComparison,
  type PairwiseComparison,
  type UserCost,
} from "@/contracts/journey";
import type { Travel } from "@/contracts/household";
import { BAND_AVERAGING_LIMITATION, CONCENTRATION_BAND_BASIS } from "@/contracts/air-quality";
import { classifyConcentration } from "@/domain/air-quality";
import type { ForecastPoint } from "@/domain/plan";

/**
 * Journey comparison (Phase 3.2-a, docs/PHASE_3_PLAN.md §7, ADR-029).
 *
 * Pure functions only: no clock, no network, no storage, no AI. The forecast and
 * its freshness arrive as arguments, so an expired snapshot is a *value* a test
 * can produce instead of a state that needs waiting for.
 *
 * What this engine refuses to do, on purpose:
 *  - it never computes an inhaled dose, an intake, or a personal health risk;
 *  - it never turns distance into a fare;
 *  - it never gives emissions a number for any mode;
 *  - it never ranks the modes, or produces a score to rank them with;
 *  - it never adds up the fares of alternative modes as if they were one trip.
 */

const INDIA_DATE_TIME = new Intl.DateTimeFormat("en-GB", {
  timeZone: DISPLAY_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export interface IndiaDateTime {
  /** `YYYY-MM-DD` in Asia/Kolkata. */
  date: string;
  /** `HH:mm`, 24-hour, in Asia/Kolkata. */
  time: string;
}

/**
 * Encode an India-local date and wall-clock time as an unambiguous ISO instant.
 *
 * India has no daylight saving, so `+05:30` is always correct. This is what the
 * future departure picker uses: the reader chooses a local date and time, and the
 * contract receives an offset-carrying timestamp rather than a bare local string.
 */
export function indiaDepartureIso(date: string, time: string): string {
  const normalisedTime = time.length === 5 ? `${time}:00` : time;
  return `${date}T${normalisedTime}${INDIA_UTC_OFFSET}`;
}

/** The India-local date and time of an instant. `Intl` is deterministic; no clock is read. */
export function indiaDateTime(iso: string): IndiaDateTime {
  const parts = INDIA_DATE_TIME.formatToParts(new Date(iso));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((entry) => entry.type === type)?.value ?? "";
  // Some ICU builds render midnight as 24 under h24; normalise to 00.
  const hour = String(Number(part("hour")) % 24).padStart(2, "0");
  return {
    date: `${part("year")}-${part("month")}-${part("day")}`,
    time: `${hour}:${part("minute")}`,
  };
}

export interface AnchorSelection {
  point: ForecastPoint;
  /** Absolute minutes between the departure instant and the published point. */
  minutesFromDeparture: number;
}

export interface ForecastCoverage {
  /** First published instant, ISO 8601. */
  from: string;
  /** Last published instant, ISO 8601. */
  to: string;
}

/** The window a forecast actually covers. Empty series → `null`, never a guess. */
export function forecastCoverage(points: readonly ForecastPoint[]): ForecastCoverage | null {
  if (points.length === 0) return null;
  let from = points[0]!.at;
  let to = points[0]!.at;
  for (const point of points) {
    if (Date.parse(point.at) < Date.parse(from)) from = point.at;
    if (Date.parse(point.at) > Date.parse(to)) to = point.at;
  }
  return { from, to };
}

/** Whether an instant is inside the forecast's published window (inclusive). */
export function isWithinCoverage(points: readonly ForecastPoint[], departureAt: string): boolean {
  const coverage = forecastCoverage(points);
  if (coverage === null) return false;
  const instant = Date.parse(departureAt);
  return instant >= Date.parse(coverage.from) && instant <= Date.parse(coverage.to);
}

/**
 * The nearest forecast anchor to a departure instant (ADR-029).
 *
 * Distance is the **absolute difference between instants**, never hour-of-day:
 * 23:00 and 00:00 on different dates are not "one hour apart" in the sense that
 * matters here, and a departure is never matched to a point from a day the
 * forecast does not cover. An exact tie goes to the **earlier timestamp**, which
 * also resolves a repeated local clock hour (a DST-style repeat) deterministically.
 * No interpolation happens anywhere: the answer is always one published point.
 */
export function nearestAnchor(
  points: readonly ForecastPoint[],
  departureAt: string,
): AnchorSelection | null {
  const departureMs = Date.parse(departureAt);
  if (Number.isNaN(departureMs)) return null;

  let best: AnchorSelection | null = null;

  for (const point of points) {
    const pointMs = Date.parse(point.at);
    if (Number.isNaN(pointMs)) continue;
    const candidate: AnchorSelection = {
      point,
      minutesFromDeparture: Math.abs(departureMs - pointMs) / 60_000,
    };

    if (best === null) {
      best = candidate;
      continue;
    }
    if (candidate.minutesFromDeparture < best.minutesFromDeparture) {
      best = candidate;
      continue;
    }
    if (
      candidate.minutesFromDeparture === best.minutesFromDeparture &&
      pointMs < Date.parse(best.point.at)
    ) {
      best = candidate;
    }
  }

  return best;
}

export const EXPOSURE_FORMULA =
  "Exposure opportunity = an indicative CPCB PM2.5 reference category (24-hour concentration " +
  "breakpoints applied to a three-hourly regional forecast point) for the published point " +
  "nearest the departure instant, carried for the stated journey minutes. It is a " +
  "time-in-category description for the journey, not an official AQI value, a 24-hour " +
  "average, an inhaled dose, an intake or a personal risk.";

export const COMPARISON_FORMULA =
  "Each mode reports two separate dimensions — emissions (unavailable for every mode) and " +
  "cost (only what the reader entered) — beside one journey-level exposure opportunity from " +
  "the regional forecast. No dimension is combined into a score or a ranking.";

const TIME_LIMITATIONS: readonly JourneyLimitationCode[] = [
  "three_hourly_forecast",
  "regional_not_route",
  BAND_AVERAGING_LIMITATION,
];

export interface ExposureInput {
  departureAt: string;
  /** `undefined` when the reader stated no duration: an absent opportunity, not a 0. */
  minutes: number | undefined;
  forecast: JourneyForecast | null;
}

/**
 * Exposure opportunity: a concentration category plus the journey's minutes.
 *
 * Five absences, five reasons — and `insufficient_input` wins first, because a
 * missing duration is the reader's own fact, not a provider's.
 */
export function exposureOpportunity(input: ExposureInput): ExposureOpportunity {
  const { departureAt, minutes, forecast } = input;

  if (minutes === undefined || minutes === null || !Number.isFinite(minutes)) {
    return {
      state: "absent",
      reason: "insufficient_input",
      limitationCodes: [...TIME_LIMITATIONS],
    };
  }

  const absent = (reason: ExposureAbsenceReason): ExposureOpportunity => ({
    state: "absent",
    reason,
    limitationCodes: [...TIME_LIMITATIONS],
  });

  if (forecast === null) return absent("source_unavailable");
  if (forecast.freshness === "unavailable") return absent("source_unavailable");
  if (forecast.freshness === "expired") return absent("observation_expired");
  if (forecast.points.length === 0) return absent("no_observation");
  if (!isWithinCoverage(forecast.points, departureAt)) {
    return absent("outside_forecast_coverage");
  }

  const anchor = nearestAnchor(forecast.points, departureAt);
  if (anchor === null) return absent("no_observation");
  // A sparse series (a provider gap) must not pass a distant point off as current.
  if (anchor.minutesFromDeparture > MAX_ANCHOR_DISTANCE_MINUTES) return absent("forecast_gap");

  const band = classifyConcentration(forecast.pollutant, anchor.point.value);
  const local = indiaDateTime(anchor.point.at);

  return {
    state: "present",
    bandOrdinal: band.ordinal,
    bandNameKey: band.nameKey,
    bandBasis: CONCENTRATION_BAND_BASIS,
    bandIndicative: true,
    minutes: Math.round(minutes),
    anchor: {
      at: anchor.point.at,
      value: anchor.point.value,
      unit: forecast.unit,
      pollutant: forecast.pollutant,
      localDate: local.date,
      localTime: local.time,
      minutesFromDeparture: Math.round(anchor.minutesFromDeparture),
    },
    scope: "journey",
    formula: `${EXPOSURE_FORMULA} Anchor rule: ${ANCHOR_SELECTION_RULE}.`,
    limitationCodes: [...TIME_LIMITATIONS],
  };
}

/**
 * Emissions, for every mode. There is no verified India-specific per-kilometre
 * factor in this project, so no mode gets a number, a class, a comparative label
 * or an implied zero for walking and cycling.
 */
export function emissionAvailability(mode: JourneyMode): EmissionsAvailability {
  // The argument exists so the call site names a mode; the answer does not vary.
  void mode;
  return {
    state: "unavailable",
    reason: EMISSIONS_ABSENCE_REASON,
    limitationCodes: ["no_emissions_factor"],
  };
}

function userCost(mode: JourneyMode, fares: JourneyCompareInput["fares"]): UserCost {
  const amount = fares?.[mode];
  if (typeof amount !== "number") return { state: "not-modelled", currency: CURRENCY };
  return { state: "provided", currency: CURRENCY, amountInr: amount };
}

/**
 * Pairwise comparisons. Exposure is `not-comparable` for every pair because the
 * forecast is regional: there is one journey-level reading, not a per-mode one.
 * Cost is comparable only when both fares were entered — and the difference is a
 * comparison of alternatives, never a summed trip cost. Emissions stay unavailable.
 */
export function pairwiseComparisons(rows: readonly ModeComparison[]): PairwiseComparison[] {
  const pairs: PairwiseComparison[] = [];

  for (let i = 0; i < rows.length; i += 1) {
    for (let j = i + 1; j < rows.length; j += 1) {
      const a = rows[i]!;
      const b = rows[j]!;
      const cost =
        a.cost.state === "provided" && b.cost.state === "provided"
          ? {
              state: "comparable" as const,
              currency: CURRENCY,
              differenceInr: Math.round((a.cost.amountInr - b.cost.amountInr) * 100) / 100,
            }
          : { state: "not-modelled" as const, currency: CURRENCY };

      pairs.push({
        a: a.mode,
        b: b.mode,
        exposure: { state: "not-comparable", reason: "regional_not_route" },
        emissions: {
          state: "unavailable",
          reason: EMISSIONS_ABSENCE_REASON,
          limitationCodes: ["no_emissions_factor"],
        },
        cost,
      });
    }
  }

  return pairs;
}

const ALL_LIMITATIONS: JourneyLimitationCode[] = [
  "three_hourly_forecast",
  "regional_not_route",
  "not_a_dose",
  "no_emissions_factor",
  "mode_duration_unavailable",
  BAND_AVERAGING_LIMITATION,
];

export interface CompareJourneyArgs {
  input: unknown;
  forecast: JourneyForecast | null;
}

/**
 * The comparison. Identical input and forecast produce byte-identical output:
 * every branch is a function of its arguments, and nothing reads a clock.
 */
export function compareJourneys({ input, forecast }: CompareJourneyArgs): JourneyCompareOutput {
  const parsed = journeyCompareInputSchema.parse(input);
  const snapshot = forecast === null ? null : journeyForecastSchema.parse(forecast);

  const exposure = exposureOpportunity({
    departureAt: parsed.departureAt,
    minutes: parsed.minutes,
    forecast: snapshot,
  });

  const modes: ModeComparison[] = parsed.modes.map((mode) => ({
    mode,
    emissions: emissionAvailability(mode),
    cost: userCost(mode, parsed.fares),
  }));

  return journeyCompareOutputSchema.parse({
    distanceKm: parsed.distanceKm,
    departureAt: parsed.departureAt,
    minutes: parsed.minutes ?? null,
    durationSource: "user-provided",
    exposureScope: "journey",
    exposure,
    modes,
    pairs: pairwiseComparisons(modes),
    formula: COMPARISON_FORMULA,
    // `ALL_LIMITATIONS` already carries `mode_duration_unavailable`: the duration is
    // always the reader's single figure, so it is not conditional.
    limitationCodes: [...ALL_LIMITATIONS],
  });
}

/** Household preference → preselected mode, by explicit 1:1 table (never inference). */
export function preselectedMode(travel: Travel): JourneyMode {
  return PRESELECTED_MODE[travel];
}

/** The canonical list, for a UI that must render every mode in a fixed order. */
export function journeyModes(): readonly JourneyMode[] {
  return JOURNEY_MODES;
}
