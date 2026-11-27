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
