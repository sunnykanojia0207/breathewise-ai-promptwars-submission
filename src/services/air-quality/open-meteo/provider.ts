import "server-only";
import type { LimitationCode } from "@/contracts/fixture";
import {
  OPEN_METEO_INDEX_STANDARD,
  OPEN_METEO_INDICES,
  OPEN_METEO_POLLUTANTS,
  OPEN_METEO_SOURCE,
  type OpenMeteoIndex,
  type OpenMeteoPollutant,
  type OpenMeteoResponse,
} from "@/contracts/open-meteo";
import { BAND_AVERAGING_LIMITATION_LIVE } from "@/contracts/air-quality";
import { resolveArea } from "@/services/air-quality/locations";
import { getOpenMeteoData, type OpenMeteoCache } from "@/services/air-quality/open-meteo/cache";
import type { OpenMeteoFetchFailure } from "@/services/air-quality/open-meteo/client";
import type {
  AirQualityProvider,
  PollutantReading,
  ProviderFailure,
  ProviderIndexReading,
  ProviderObservation,
  ProviderResult,
} from "@/services/air-quality/provider";

/**
 * The live Open-Meteo provider.
 *
 * It is an *adapter*, not a calculator: it maps a validated provider payload into
 * the observation shape the rest of the application already understands, and it
 * makes three honesty decisions explicit:
 *
 *   1. `kind: "modelled"` — Open-Meteo is a gridded model, never a station.
 *   2. `confidence: "medium"` — a model grid cell, not a measured value. This is
 *      a statement about the data's nature, not a computed accuracy score (this
 *      build has not measured provider accuracy against any station).
 *   3. Nulls stay null. A pollutant the provider could not supply is `null` and
 *      renders as "Not available"; it is never zero-filled or borrowed.
 *
 * Every value keeps the provider's own unit string and the retrieval time, and
 * the observation is always labelled with `OPEN_METEO_SOURCE.label`.
 */

/** How many hourly points the Today chart receives. */
export const OPEN_METEO_FORECAST_HOURS = 18;

export const OPEN_METEO_LIMITATION_CODES: readonly LimitationCode[] = [
  "regional_grid_not_station",
  "hourly_mean_hides_peaks",
  "forecast_uncertainty",
  BAND_AVERAGING_LIMITATION_LIVE,
];

/**
 * Converts an Open-Meteo local timestamp (`2026-11-27T18:30`, already in the
 * requested timezone, with no offset) into an unambiguous UTC instant.
 *
 * The provider's timezone offset is applied explicitly rather than trusting the
 * server's own zone, so the same payload read on a machine in any timezone yields
 * the same instant.
 */
export function localTimeToIso(local: string, utcOffsetSeconds: number): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(local);
  if (!match) return null;
  const [, year, month, day, hour, minute] = match;
  const utcMs =
    Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute), 0, 0) -
    utcOffsetSeconds * 1000;
  const date = new Date(utcMs);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function unitFor(units: Record<string, string>, field: string): string {
  return units[field] ?? "";
}

/**
 * The provider writes the micro sign as U+03BC ("μg/m³"); this application's unit
 * vocabulary uses U+00B5 ("µg/m³"). The strings are visually identical but not
 * equal, so the *display* form is normalised here while the provider's raw string
 * is preserved verbatim on every pollutant reading.
 *
 * Anything that is not a microgram-per-cubic-metre mass concentration is refused
 * rather than relabelled: showing a different unit under this unit would be a
 * fabricated value.
 */
export function normaliseMassUnit(unit: string): "µg/m³" | null {
  const normalised = unit.replace(/μ/g, "µ").replace(/\s+/g, "");
  return normalised === "µg/m³" ? "µg/m³" : null;
}

/** One reading per requested pollutant, preserving nulls and the provider's units. */
export function toPollutantReadings(payload: OpenMeteoResponse): PollutantReading[] {
  return OPEN_METEO_POLLUTANTS.map((code) => ({
    code,
    value: payload.current[code],
    unit: unitFor(payload.current_units, code),
    kind: "modelled" as const,
    interval: "1 h mean" as const,
  }));
}

/**
 * Provider indices, each labelled with its own standard and authority.
 *
 * `isCpcb` is a literal `false`: there is no code path in which a US or European
 * index can be shown as the Indian CPCB index (AGENTS.md §5).
 */
export function toProviderIndices(payload: OpenMeteoResponse): ProviderIndexReading[] {
  return OPEN_METEO_INDICES.map((code: OpenMeteoIndex) => {
    const standard = OPEN_METEO_INDEX_STANDARD[code];
    return {
      code,
      value: payload.current[code],
      unit: unitFor(payload.current_units, code),
      standard: standard.full,
      authority: standard.authority,
      isCpcb: false as const,
    };
  });
}

/** Hourly PM series from the provider, aligned to timestamps and trimmed to the window. */
export function toForecastSeries(
  payload: OpenMeteoResponse,
  field: "pm2_5" | "pm10" | "us_aqi" | "european_aqi",
  fromIso: string,
  limit: number,
): { at: string; value: number }[] {
  const points: { at: string; value: number }[] = [];
  const series = payload.hourly[field];
  const fromMs = Date.parse(fromIso);

  for (let index = 0; index < payload.hourly.time.length; index += 1) {
    const local = payload.hourly.time[index];
    const value = series[index];
    if (local === undefined || value === null || value === undefined) continue;
    const at = localTimeToIso(local, payload.utc_offset_seconds);
    if (!at) continue;
    if (Date.parse(at) < fromMs) continue;
    points.push({ at, value });
    if (points.length >= limit) break;
  }
  return points;
}

function failureFrom(failure: OpenMeteoFetchFailure): ProviderFailure {
  return {
    ok: false,
    reason: "provider_unavailable",
    detail: `Open-Meteo: ${failure.code} — ${failure.detail}`,
    retryable: failure.retryable,
  };
}

function areaBlock(areaId: string, label: string) {
  return {
    id: areaId,
    label,
    resolution: "regional model grid" as const,
  };
}

export interface OpenMeteoProviderOptions {
  cache?: OpenMeteoCache;
  timeoutMs?: number;
  nowMs?: () => number;
  fetchImpl?: typeof fetch;
}

export function createOpenMeteoProvider(
  options: OpenMeteoProviderOptions = {},
): AirQualityProvider {
  return {
    id: "open-meteo",
    label: "Open-Meteo model",
    dataBasis: "live",
    networkAccess: true,
    clockMode: "real",
    async fetchObservation({ area, now }): Promise<ProviderResult> {
      // Closed list, validated: the caller cannot choose coordinates.
      const location = resolveArea(area);
      if (!location) {
        return {
          ok: false,
          reason: "no_observation",
          detail: `No coordinates are configured for "${area}".`,
          retryable: false,
        };
      }

      const result = await getOpenMeteoData(location, {
        nowMs: options.nowMs?.() ?? now.getTime(),
        ...(options.cache ? { cache: options.cache } : {}),
        ...(options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
        ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
      });

      if (!result.ok) return failureFrom(result);
      const { payload } = result;

      const observedAt = localTimeToIso(payload.current.time, payload.utc_offset_seconds);
      if (!observedAt) {
        return {
          ok: false,
          reason: "no_observation",
          detail: "Open-Meteo returned a current timestamp this build cannot parse.",
          retryable: false,
        };
      }

      const pm25 = payload.current.pm2_5;
      if (pm25 === null) {
        // The primary metric is absent. That is a fact to report, not a number to
        // invent: the caller renders an absence rather than substituting PM10.
        return {
          ok: false,
          reason: "no_observation",
          detail: "Open-Meteo returned no current PM2.5 value for this grid cell.",
          retryable: true,
        };
      }

      const pm25Unit = normaliseMassUnit(unitFor(payload.current_units, "pm2_5"));
      if (!pm25Unit) {
        return {
          ok: false,
          reason: "no_observation",
          detail: "Open-Meteo returned a PM2.5 unit this build cannot label honestly.",
          retryable: false,
        };
      }

      const forecast = toForecastSeries(payload, "pm2_5", observedAt, OPEN_METEO_FORECAST_HOURS);

      const observation: ProviderObservation = {
        // A stable identity for evidence panels: area + provider + observation hour.
        fixtureId: `open-meteo:${location.id}:${observedAt}`,
        area: areaBlock(location.id, location.label),
        source: {
          id: OPEN_METEO_SOURCE.id,
          label: OPEN_METEO_SOURCE.label,
          attributionUrl: OPEN_METEO_SOURCE.attributionUrl,
          licence: OPEN_METEO_SOURCE.licence,
        },
        basis: "live",
        kind: "modelled",
        interval: "1 h mean",
        confidence: "medium",
        pollutant: "pm2_5",
        unit: pm25Unit,
        value: pm25,
        observedAt,
        retrievedAt: result.retrievedAt,
        // The model has no scenario clock: its own current hour is the "now".
        generatedAt: observedAt,
        forecast,
        limitationCodes: OPEN_METEO_LIMITATION_CODES,
        location: {
          areaId: location.id,
          latitude: payload.latitude,
          longitude: payload.longitude,
          timezone: payload.timezone,
          resolution: "model grid cell (city centre)",
        },
        pollutants: toPollutantReadings(payload),
        indices: toProviderIndices(payload),
        forecastByPollutant: {
          pm2_5: forecast,
          pm10: toForecastSeries(payload, "pm10", observedAt, OPEN_METEO_FORECAST_HOURS),
        },
        origin: result.origin,
        cacheAgeMs: result.cacheAgeMs,
      };

      return { ok: true, observation };
    },
  };
}

/** Exposed for tests that assert field-by-field provenance mapping. */
export type { OpenMeteoPollutant };
