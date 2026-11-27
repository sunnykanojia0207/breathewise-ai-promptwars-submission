import type {
  CommunityLimitationCode,
  CommunitySeason,
  CommunityTier,
  TrendAbsenceReason,
} from "@/contracts/community";
import type { MessageKey } from "@/lib/i18n";

/**
 * Codes → copy keys. The domain emits codes and keys; the screen only translates.
 * Nothing user-facing is written in a component, so the Hindi screen is the same
 * code path with a different dictionary.
 */
export const LIMITATION_KEY: Record<CommunityLimitationCode, MessageKey> = {
  forecast_not_observation: "community.limitation.forecast_not_observation",
  regional_not_ward: "community.limitation.regional_not_ward",
  no_stations_configured: "community.limitation.no_stations_configured",
  three_hourly_forecast: "community.limitation.three_hourly_forecast",
  cpcb_24h_reference_3h_forecast: "community.limitation.cpcb_24h_reference_3h_forecast",
};

export const TIER_KEY: Record<CommunityTier, MessageKey> = {
  household: "community.actions.tier.household",
  community: "community.actions.tier.community",
};

export const SEASON_KEY: Record<CommunitySeason, MessageKey> = {
  "all-year": "community.actions.season.all-year",
  winter: "community.actions.season.winter",
  summer: "community.actions.season.summer",
  monsoon: "community.actions.season.monsoon",
};

export const ABSENCE_KEY: Record<TrendAbsenceReason, MessageKey> = {
  no_observation: "community.state.reason.no_observation",
  observation_expired: "community.state.reason.observation_expired",
  source_unavailable: "community.state.reason.source_unavailable",
  no_published_points: "community.state.reason.no_published_points",
};

/** Why an action exists is never shown without its source line. */
export const ACTION_SOURCE_KEY: MessageKey = "community.actions.source";
