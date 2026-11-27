import { z } from "zod";

/**
 * Open-Meteo Air Quality response contract (provider boundary).
 *
 * Source: https://open-meteo.com/en/docs/air-quality-api
 * Endpoint: https://air-quality-api.open-meteo.com/v1/air-quality
 *
 * **What these numbers are.** Open-Meteo serves a *model* — a gridded atmospheric
 * composition forecast, not a monitoring station. Every surface that renders one
 * of these values labels it as model-based and never as a CPCB station reading
 * (AGENTS.md §5.3, §5.6). The label lives here so the provider, the API and the UI
 * quote one string.
 *
 * **What these indices are not.** `us_aqi` and `european_aqi` are two different
 * national indices with their own breakpoints and pollutants. Neither is the
 * Indian CPCB National Air Quality Index, and neither is comparable to the CPCB
 * PM2.5 concentration categories this product applies. They are carried as
 * separate, provider-supplied, clearly labelled values and are never merged into
 * a band, a score or a recommendation.
 */

export const OPEN_METEO_PROVIDER_ID = "open-meteo" as const;
export const OPEN_METEO_ENDPOINT = "https://air-quality-api.open-meteo.com/v1/air-quality" as const;

/** Attribution strings. Rendered next to the data, not in a footer nobody reads. */
export const OPEN_METEO_SOURCE = {
  id: OPEN_METEO_PROVIDER_ID,
  label: "Open-Meteo model-based air-quality data",
  attributionUrl: "https://open-meteo.com/",
  termsUrl: "https://open-meteo.com/en/terms",
  licence: "Open-Meteo.com (CC BY 4.0) — free API, non-commercial terms",
} as const;

/** The six provider concentrations this build requests, in display order. */
export const OPEN_METEO_POLLUTANTS = [
  "pm2_5",
  "pm10",
  "carbon_monoxide",
  "nitrogen_dioxide",
  "sulphur_dioxide",
  "ozone",
] as const;
export type OpenMeteoPollutant = (typeof OPEN_METEO_POLLUTANTS)[number];

/** Provider-supplied indices. Names are part of the contract, not decoration. */
export const OPEN_METEO_INDICES = ["us_aqi", "european_aqi"] as const;
export type OpenMeteoIndex = (typeof OPEN_METEO_INDICES)[number];

export const OPEN_METEO_INDEX_STANDARD: Record<
  OpenMeteoIndex,
  { short: string; full: string; authority: string; isCpcb: false }
> = {
  us_aqi: {
    short: "US AQI",
    full: "United States Air Quality Index",
    authority: "US Environmental Protection Agency breakpoints",
    isCpcb: false,
  },
  european_aqi: {
    short: "European AQI",
    full: "European Air Quality Index",
    authority: "European Environment Agency bands",
    isCpcb: false,
  },
};

/**
 * A strict-enough external contract.
 *
 * The objects mirror the provider's documented payload and *strip* unknown keys
 * instead of rejecting them: a provider may add a field without notice, and a
 * benign addition must not become an outage. Every field this application reads
 * is required and typed, and every pollutant may be `null` — the provider really
 * does return nulls for an unavailable grid cell, and a null is data, not a zero.
 */
const nullableNumber = z.number().finite().nullable();

export const openMeteoCurrentSchema = z
  .object({
    time: z.string().min(10),
    interval: z.number().int().positive(),
    pm2_5: nullableNumber,
    pm10: nullableNumber,
    carbon_monoxide: nullableNumber,
    nitrogen_dioxide: nullableNumber,
    sulphur_dioxide: nullableNumber,
    ozone: nullableNumber,
    us_aqi: nullableNumber,
    european_aqi: nullableNumber,
  })
  .strip();

export const openMeteoHourlySchema = z
  .object({
    time: z.array(z.string().min(10)).min(1).max(500),
    pm2_5: z.array(nullableNumber).min(1).max(500),
    pm10: z.array(nullableNumber).min(1).max(500),
    us_aqi: z.array(nullableNumber).min(1).max(500),
    european_aqi: z.array(nullableNumber).min(1).max(500),
  })
  .strip()
  .superRefine((hourly, ctx) => {
    for (const series of ["pm2_5", "pm10", "us_aqi", "european_aqi"] as const) {
      if (hourly[series].length !== hourly.time.length) {
        ctx.addIssue({
          code: "custom",
          path: [series],
          message: `hourly ${series} must have one entry per hourly time`,
        });
      }
    }
  });

export const openMeteoResponseSchema = z
  .object({
    latitude: z.number().finite().min(-90).max(90),
    longitude: z.number().finite().min(-180).max(180),
    timezone: z.string().min(3),
    timezone_abbreviation: z.string().min(1),
    utc_offset_seconds: z.number().int().min(-50_400).max(50_400),
    current_units: z.record(z.string(), z.string()),
    current: openMeteoCurrentSchema,
    hourly_units: z.record(z.string(), z.string()),
    hourly: openMeteoHourlySchema,
  })
  .strip();

export type OpenMeteoResponse = z.infer<typeof openMeteoResponseSchema>;

/** The provider's documented error shape, when it answers 400 with JSON. */
export const openMeteoErrorSchema = z
  .object({
    error: z.literal(true),
    reason: z.string().min(3).max(400),
  })
  .strip();
