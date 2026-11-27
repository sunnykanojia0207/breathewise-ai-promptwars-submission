/**
 * Shared air-quality band vocabulary, at the contract layer.
 *
 * Both the fixture contract and the domain classification import these values, so
 * the basis label and the averaging disclosure exist **once**. A duplicated string
 * is how a screen and an API end up disagreeing about what a band means.
 */

/**
 * The label every surface must use instead of "AQI". A band is a per-pollutant
 * concentration category, not the multi-pollutant National Air Quality Index.
 */
export const CONCENTRATION_BAND_BASIS = "CPCB PM2.5 concentration category" as const;
export type ConcentrationBandBasis = typeof CONCENTRATION_BAND_BASIS;

/**
 * The CPCB PM2.5 concentration breakpoints are **24-hour average** breakpoints.
 * The regional forecast this product holds is **three-hourly**. The two periods
 * are not the same measurement, so the band is indicative only.
 */
export const PM25_REFERENCE_AVERAGING = "24-hour" as const;
export const FORECAST_AVERAGING = "three-hourly" as const;

/** Typed limitation code carried by data, API responses and journey results. */
export const BAND_AVERAGING_LIMITATION = "cpcb_24h_reference_3h_forecast" as const;
export type BandAveragingLimitation = typeof BAND_AVERAGING_LIMITATION;

/**
 * The sentence that must accompany an indicative band. Kept here so the UI copy,
 * the methodology page and the tests quote one wording.
 */
export const BAND_AVERAGING_DISCLOSURE =
  "Indicative PM2.5 reference band: CPCB 24-hour concentration breakpoints applied to a " +
  "three-hourly regional forecast value. This is not an official CPCB AQI value or a " +
  "24-hour average.";

/** Category positions, in order. Never an index value. */
export const BAND_ORDINALS = [1, 2, 3, 4, 5, 6] as const;
export type BandOrdinal = (typeof BAND_ORDINALS)[number];

/**
 * The live Open-Meteo path publishes **hourly** model values, not a three-hourly
 * regional forecast. The CPCB breakpoints are still 24-hour averages, so the band
 * stays indicative — but the disclosure must name the right averaging, or it
 * would describe a different dataset than the one on screen.
 */
export const BAND_AVERAGING_LIMITATION_LIVE = "cpcb_24h_reference_hourly_model" as const;
export type BandAveragingLimitationLive = typeof BAND_AVERAGING_LIMITATION_LIVE;

export const BAND_AVERAGING_DISCLOSURE_LIVE =
  "Indicative PM2.5 reference band: CPCB 24-hour concentration breakpoints applied to an " +
  "hourly model value. This is not an official CPCB AQI value, not a monitoring-station " +
  "reading and not a 24-hour average.";

/**
 * The sentence that must accompany a provider-supplied US or European index.
 * It exists so no screen can imply these are the Indian CPCB index.
 */
export const PROVIDER_INDEX_DISCLOSURE =
  "US AQI and European AQI are the provider's own indices, calculated with US EPA and " +
  "European Environment Agency breakpoints. Neither is the Indian CPCB National Air " +
  "Quality Index, and neither is comparable with the CPCB PM2.5 concentration categories " +
  "shown on this page.";

/** Where every live value came from, quoted by the API, the UI and the docs. */
export const OPEN_METEO_ATTRIBUTION = "Air-quality data by Open-Meteo" as const;

/**
 * Where a served value came from, as reported to the client (Phase 2.2).
 *
 * Declared in the contract layer rather than the provider service so UI code can
 * name the four modes without importing a service module (the lint rule that keeps
 * UI off `@/services/*` is deliberate). The service re-exports this type, so there
 * is exactly one definition.
 */
export type DataMode = "live" | "cached" | "demo" | "demo_fallback";
