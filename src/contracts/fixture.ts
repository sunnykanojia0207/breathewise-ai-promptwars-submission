import { z } from "zod";
import {
  BAND_AVERAGING_LIMITATION,
  BAND_AVERAGING_LIMITATION_LIVE,
  CONCENTRATION_BAND_BASIS,
} from "@/contracts/air-quality";

/**
 * Fixture contract (docs/API.md §1, docs/ARCHITECTURE.md §5).
 *
 * A fixture is *data*, never copy. Every user-facing sentence is selected by a
 * rule id from the i18n dictionaries, so a fixture cannot smuggle prose into the
 * UI and a translator can see every string in one place.
 *
 * `basis` is required and cannot be `recorded` while O-4 forbids capture
 * (ADR-021). The loader rejects an unknown basis rather than guessing.
 */

export const FIXTURE_BASIS = ["synthetic", "recorded"] as const;
export type FixtureBasis = (typeof FIXTURE_BASIS)[number];

export const POLLUTANTS = ["pm2_5"] as const;
export type Pollutant = (typeof POLLUTANTS)[number];
export const UNITS = ["µg/m³"] as const;
export const INTERVALS = ["instant", "15 min mean", "1 h mean", "8 h mean", "24 h mean"] as const;
export const CONFIDENCE = ["high", "medium", "low"] as const;
export const KINDS = ["measured", "modelled", "estimated"] as const;

const isoDateTime = z
  .string()
  .refine((value) => !Number.isNaN(Date.parse(value)) && value.includes("T"), {
    message: "must be an ISO 8601 timestamp",
  });

/** Codes, not sentences: the UI maps each to a translatable limitation line. */
export const LIMITATION_CODES = [
  "regional_grid_not_station",
  "hourly_mean_hides_peaks",
  "forecast_uncertainty",
  "sample_not_current",
  /** CPCB breakpoints are 24-hour averages; this forecast is three-hourly. */
  BAND_AVERAGING_LIMITATION,
  /** The same mismatch, for the hourly model value the live provider returns. */
  BAND_AVERAGING_LIMITATION_LIVE,
] as const;
export type LimitationCode = (typeof LIMITATION_CODES)[number];

export const forecastPointSchema = z
  .object({
    at: isoDateTime,
    value: z.number().finite().min(0).max(1000),
  })
  .strict();

export const fixtureSchema = z
  .object({
    fixtureId: z.string().min(3),
    basis: z.enum(FIXTURE_BASIS),
    area: z
      .object({
        id: z.string().regex(/^[a-z][a-z0-9-]{1,30}$/),
        label: z.string().min(2).max(40),
        resolution: z.literal("regional model grid"),
      })
      .strict(),
    generatedAt: isoDateTime,
    observedAt: isoDateTime,
    retrievedAt: isoDateTime,
    pollutant: z.enum(POLLUTANTS),
    unit: z.enum(UNITS),
    kind: z.enum(KINDS),
    interval: z.enum(INTERVALS),
    confidence: z.enum(CONFIDENCE),
    concentration: z.number().finite().min(0).max(1000),
    /**
     * The fixture is a pollutant concentration, so its categories are that
     * pollutant's concentration rows. It is **not** a multi-pollutant NAQI index,
     * and a fixture claiming an index basis is rejected rather than reinterpreted.
     */
    bandBasis: z.literal(CONCENTRATION_BAND_BASIS),
    source: z
      .object({
        id: z.string().min(3),
        label: z.string().min(3).max(60),
        attributionUrl: z.string().url(),
        licence: z.string().min(3).max(120),
      })
      .strict(),
    forecast: z.array(forecastPointSchema).min(3).max(8),
    limitations: z.array(z.enum(LIMITATION_CODES)).min(1),
  })
  .strict()
  .superRefine((fixture, ctx) => {
    if (fixture.basis === "synthetic" && fixture.source.id.startsWith("open-meteo")) {
      ctx.addIssue({
        code: "custom",
        path: ["source", "id"],
        message: "a synthetic fixture must not carry a live provider id",
      });
    }

    const times = new Set<string>();
    fixture.forecast.forEach((point, index) => {
      if (times.has(point.at)) {
        ctx.addIssue({
          code: "custom",
          path: ["forecast", index, "at"],
          message: "duplicate forecast timestamp",
        });
      }
      times.add(point.at);
      if (Date.parse(point.at) < Date.parse(fixture.observedAt)) {
        ctx.addIssue({
          code: "custom",
          path: ["forecast", index, "at"],
          message: "a forecast point cannot precede the observation",
        });
      }
    });

    const sorted = [...fixture.forecast].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    if (sorted.some((point, index) => point.at !== fixture.forecast[index]?.at)) {
      ctx.addIssue({
        code: "custom",
        path: ["forecast"],
        message: "forecast must be chronological",
      });
    }
  });

export type Fixture = z.infer<typeof fixtureSchema>;

export const manifestEntrySchema = z
  .object({
    fixtureId: z.string().min(3),
    file: z.string().regex(/^[a-z0-9][a-z0-9.-]*\.json$/),
    basis: z.enum(FIXTURE_BASIS),
    createdAt: isoDateTime,
    sourceId: z.string().min(3),
    licence: z.string().min(3),
    attributionUrl: z.string().url(),
    note: z.string().min(10),
  })
  .strict();

export const manifestSchema = z
  .object({
    schemaVersion: z.literal(1),
    entries: z.array(manifestEntrySchema).min(1),
  })
  .strict();

export type FixtureManifest = z.infer<typeof manifestSchema>;
