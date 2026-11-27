import type {
  ExposureAbsenceReason,
  JourneyLimitationCode,
  JourneyMode,
} from "@/contracts/journey";
import type { MessageKey } from "@/lib/i18n";

/**
 * Copy maps for the journey screen. Every visible string is a dictionary key, so a
 * missing Hindi line is a type error rather than an English sentence in the Hindi UI.
 */

export const MODE_LABEL: Record<JourneyMode, MessageKey> = {
  walk: "journeys.mode.walk",
  cycle: "journeys.mode.cycle",
  "two-wheeler": "journeys.mode.twoWheeler",
  bus: "journeys.mode.bus",
  train: "journeys.mode.train",
  metro: "journeys.mode.metro",
  car: "journeys.mode.car",
};

export const BAND_LABEL: Record<
  "good" | "satisfactory" | "moderate" | "poor" | "veryPoor" | "severe",
  MessageKey
> = {
  good: "band.good",
  satisfactory: "band.satisfactory",
  moderate: "band.moderate",
  poor: "band.poor",
  veryPoor: "band.veryPoor",
  severe: "band.severe",
};

export const LIMITATION_LABEL: Record<JourneyLimitationCode, MessageKey> = {
  three_hourly_forecast: "journeys.limit.three_hourly_forecast",
  regional_not_route: "journeys.limit.regional_not_route",
  not_a_dose: "journeys.limit.not_a_dose",
  no_emissions_factor: "journeys.limit.no_emissions_factor",
  mode_duration_unavailable: "journeys.limit.mode_duration_unavailable",
  cpcb_24h_reference_3h_forecast: "journeys.limit.cpcb_24h_reference_3h_forecast",
};

export const ABSENCE_TITLE: Record<ExposureAbsenceReason, MessageKey> = {
  insufficient_input: "journeys.absence.insufficient_input.title",
  no_observation: "journeys.absence.no_observation.title",
  observation_expired: "journeys.absence.observation_expired.title",
  outside_forecast_coverage: "journeys.absence.outside_forecast_coverage.title",
  forecast_gap: "journeys.absence.forecast_gap.title",
  source_unavailable: "journeys.absence.source_unavailable.title",
};

export const ABSENCE_BODY: Record<ExposureAbsenceReason, MessageKey> = {
  insufficient_input: "journeys.absence.insufficient_input.body",
  no_observation: "journeys.absence.no_observation.body",
  observation_expired: "journeys.absence.observation_expired.body",
  outside_forecast_coverage: "journeys.absence.outside_forecast_coverage.body",
  forecast_gap: "journeys.absence.forecast_gap.body",
  source_unavailable: "journeys.absence.source_unavailable.body",
};
