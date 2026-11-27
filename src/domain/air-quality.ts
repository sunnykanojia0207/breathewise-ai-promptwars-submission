/**
 * Pollutant-specific concentration categories (CPCB), in µg/m³.
 *
 * Source: CPCB, "About AQI" — https://airquality.cpcb.gov.in/ccr_docs/About_AQI.pdf
 * (PM2.5 concentration row, see docs/DATA_SOURCES_AND_LICENSING.md §4).
 *
 *   Good          0–30
 *   Satisfactory 31–60
 *   Moderate     61–90
 *   Poor         91–120
 *   Very Poor   121–250
 *   Severe       above 250
 *
 * **Averaging mismatch, disclosed rather than hidden.** These CPCB rows are
 * 24-hour average breakpoints; the regional forecast this product holds publishes
 * three-hourly points. The category is therefore an *indicative reference band*
 * (`CONCENTRATION_BAND_BASIS` + `BAND_AVERAGING_DISCLOSURE`), never an official
 * CPCB AQI value and never a 24-hour average. The published thresholds are used
 * exactly as published; only the claim around them is qualified.
 *
 * These are **per-pollutant concentration categories**. They are not the National
 * Air Quality Index: the NAQI combines sub-indices from several pollutants into a
 * single 0–500 number, which this product does not compute and does not show.
 *
 * Pure functions only: no clock, no network, no randomness, so every band shown in
 * the product is reproducible in a unit test.
 */

import { BAND_ORDINALS, type BandOrdinal } from "@/contracts/air-quality";
import type { Pollutant } from "@/contracts/fixture";

export type Band = BandOrdinal;

export interface BandDefinition {
  /** Category position 1–6. **Not** an AQI index value. */
  ordinal: BandOrdinal;
  /** Stable key for i18n. Never the display string. */
  nameKey: "good" | "satisfactory" | "moderate" | "poor" | "veryPoor" | "severe";
  /** Inclusive lower bound in µg/m³. */
  from: number;
  /** Inclusive upper bound in µg/m³, `null` for the open-ended final band. */
  to: number | null;
}

/** The only pollutant this project has concentration categories for. */
export type BandedPollutant = Extract<Pollutant, "pm2_5">;

export const PM25_BANDS: readonly BandDefinition[] = [
  { ordinal: 1, nameKey: "good", from: 0, to: 30 },
  { ordinal: 2, nameKey: "satisfactory", from: 31, to: 60 },
  { ordinal: 3, nameKey: "moderate", from: 61, to: 90 },
  { ordinal: 4, nameKey: "poor", from: 91, to: 120 },
  { ordinal: 5, nameKey: "veryPoor", from: 121, to: 250 },
  { ordinal: 6, nameKey: "severe", from: 251, to: null },
];

/** Publishing a category for a pollutant without a cited row would invent data. */
const BANDS_BY_POLLUTANT: Readonly<Partial<Record<Pollutant, readonly BandDefinition[]>>> = {
  pm2_5: PM25_BANDS,
};

/**
 * The published ranges are inclusive and integers. **A value above a published
 * upper bound belongs to the next band, even by a fraction**: 30 is Good, 30.5 is
 * Satisfactory, 250 is Very Poor, 250.5 is Severe. A concentration has no published
 * category between two rows, so a fraction must not be rounded to the safer-looking
 * one; it stays on the same monotone scale as the cited table.
 */
export function classifyConcentration(pollutant: Pollutant, value: number): BandDefinition {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`Concentration must be a finite non-negative number, received ${value}`);
  }
  const bands = BANDS_BY_POLLUTANT[pollutant];
  if (!bands) {
    throw new RangeError(
      `No cited concentration categories exist for ${pollutant}; refusing to invent a band`,
    );
  }
  const match = bands.find((band) => band.to === null || value <= band.to);
  // `match` always exists because the last band is open-ended.
  return match ?? bands[bands.length - 1]!;
}

/**
 * Display ceiling for the marker, in µg/m³. A **display-only** bound, not a health
 * threshold and not a maximum concentration: the Severe category continues above
 * it, the recorded value is always shown exactly, and only the marker position is
 * clipped at the end of the track.
 */
export const METER_CEILING_UG_M3 = 500;

/** True when the marker is clipped at the display endpoint (value > ceiling). */
export function meterIsCapped(value: number): boolean {
  return value > METER_CEILING_UG_M3;
}

/**
 * 0–100 position of a concentration on the six-band meter. Each band owns one sixth
 * of the track and the value is placed inside its band, so the marker's position
 * never contradicts the band label it is drawn with. Values above the display
 * ceiling are clipped to 100 here — and only here.
 */
export function bandMeterPercent(pollutant: Pollutant, value: number): number {
  const bands = BANDS_BY_POLLUTANT[pollutant];
  if (!bands) {
    throw new RangeError(
      `No cited concentration categories exist for ${pollutant}; refusing to position a marker`,
    );
  }
  const band = classifyConcentration(pollutant, value);
  const width = bands.length;
  const upper = band.to === null ? METER_CEILING_UG_M3 : band.to;
  const span = upper - band.from;
  const within = span <= 0 ? 0 : Math.min(1, Math.max(0, (value - band.from) / span));
  const percent = ((band.ordinal - 1 + within) / width) * 100;
  return Math.min(100, Math.max(0, percent));
}

/** `1`–`6` filled segments for the BandMeter — colour is never the only signal. */
export function bandSegments(ordinal: BandOrdinal): number {
  return ordinal;
}

/** The ordinal range, for UI code that must draw every segment in order. */
export const BAND_SEQUENCE = BAND_ORDINALS;
