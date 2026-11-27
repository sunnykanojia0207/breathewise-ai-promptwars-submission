import { describe, expect, it } from "vitest";
import {
  BAND_AVERAGING_DISCLOSURE,
  CONCENTRATION_BAND_BASIS,
  FORECAST_AVERAGING,
  PM25_REFERENCE_AVERAGING,
} from "@/contracts/air-quality";
import { fixtureSchema } from "@/contracts/fixture";
import {
  METER_CEILING_UG_M3,
  PM25_BANDS,
  bandMeterPercent,
  bandSegments,
  classifyConcentration,
  meterIsCapped,
} from "@/domain/air-quality";
import rawFixture from "../../data/fixtures/mumbai-synthetic.json";

/**
 * CPCB **PM2.5 concentration categories** (µg/m³), not a NAQI index.
 *
 * Source: https://airquality.cpcb.gov.in/ccr_docs/About_AQI.pdf
 *   0–30 Good · 31–60 Satisfactory · 61–90 Moderate · 91–120 Poor ·
 *   121–250 Very Poor · above 250 Severe
 *
 * This file exists because the first Phase 3.2-a build classified µg/m³ values
 * with the 0–500 index cut-offs, which labelled 62 µg/m³ as "Satisfactory" when
 * the CPCB PM2.5 row makes it "Moderate".
 */

describe("PM2.5 concentration categories", () => {
  it.each([
    [0, 1, "good"],
    [30, 1, "good"],
    [31, 2, "satisfactory"],
    [60, 2, "satisfactory"],
    [61, 3, "moderate"],
    [90, 3, "moderate"],
    [91, 4, "poor"],
    [120, 4, "poor"],
    [121, 5, "veryPoor"],
    [250, 5, "veryPoor"],
    [251, 6, "severe"],
    [1000, 6, "severe"],
  ])("classifies %i µg/m³ into band %i (%s)", (value, band, nameKey) => {
    const result = classifyConcentration("pm2_5", value);
    expect(result.ordinal).toBe(band);
    expect(result.nameKey).toBe(nameKey);
  });

  it("never classifies a concentration with the 0–500 NAQI index cut-offs", () => {
    // The three values that would change band under the old, wrong mapping.
    expect(classifyConcentration("pm2_5", 62).ordinal).toBe(3);
    expect(classifyConcentration("pm2_5", 71).ordinal).toBe(3);
    expect(classifyConcentration("pm2_5", 47).ordinal).toBe(2);
    // A 50 µg/m³ reading is Satisfactory, not "the first index band".
    expect(classifyConcentration("pm2_5", 50).nameKey).toBe("satisfactory");
    expect(classifyConcentration("pm2_5", 100).nameKey).toBe("poor");
  });

  it("gives the fractional rule one direction: above a bound is the next band", () => {
    expect(classifyConcentration("pm2_5", 30).ordinal).toBe(1);
    expect(classifyConcentration("pm2_5", 30.1).ordinal).toBe(2);
    expect(classifyConcentration("pm2_5", 60.5).ordinal).toBe(3);
    expect(classifyConcentration("pm2_5", 90.9).ordinal).toBe(4);
    expect(classifyConcentration("pm2_5", 120.4).ordinal).toBe(5);
    expect(classifyConcentration("pm2_5", 250).ordinal).toBe(5);
    expect(classifyConcentration("pm2_5", 250.5).ordinal).toBe(6);
  });

  it("returns a name key, never a display string", () => {
    expect(classifyConcentration("pm2_5", 45).nameKey).toBe("satisfactory");
    expect(classifyConcentration("pm2_5", 480).nameKey).toBe("severe");
  });

  it("rejects impossible input instead of silently clamping to Good", () => {
    expect(() => classifyConcentration("pm2_5", -1)).toThrow(RangeError);
    expect(() => classifyConcentration("pm2_5", Number.NaN)).toThrow(RangeError);
    expect(() => classifyConcentration("pm2_5", Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });

  it("refuses to invent categories for a pollutant with no cited row", () => {
    // The fixture vocabulary is pm2_5 today. Passing anything else must throw
    // rather than fall back to the PM2.5 table and claim another pollutant.
    expect(() => classifyConcentration("no2" as "pm2_5", 80)).toThrow(RangeError);
    expect(() => classifyConcentration("no2" as "pm2_5", 80)).toThrow(/no cited concentration/i);
  });

  it("has no gaps or overlaps between the published ranges", () => {
    for (let index = 0; index < PM25_BANDS.length - 1; index += 1) {
      const current = PM25_BANDS[index]!;
      const next = PM25_BANDS[index + 1]!;
      expect(current.to).not.toBeNull();
      expect(next.from).toBe((current.to ?? 0) + 1);
    }
    expect(PM25_BANDS[PM25_BANDS.length - 1]!.to).toBeNull();
  });

  it("states its basis, so no surface can call the result an AQI index", () => {
    expect(CONCENTRATION_BAND_BASIS).toBe("CPCB PM2.5 concentration category");
    expect(CONCENTRATION_BAND_BASIS.toLowerCase()).not.toContain("aqi");
    expect(CONCENTRATION_BAND_BASIS.toLowerCase()).not.toContain("index");
  });

  it("imports the basis label from the one contract constant", () => {
    // The fixture contract pins the same literal, so the two cannot drift.
    const fixture = fixtureSchema.parse(rawFixture);
    expect(fixture.bandBasis).toBe(CONCENTRATION_BAND_BASIS);
  });

  it("discloses that CPCB breakpoints are 24-hour averages on a 3-hourly forecast", () => {
    expect(PM25_REFERENCE_AVERAGING).toBe("24-hour");
    expect(FORECAST_AVERAGING).toBe("three-hourly");
    expect(BAND_AVERAGING_DISCLOSURE).toContain("Indicative PM2.5 reference band");
    expect(BAND_AVERAGING_DISCLOSURE).toContain("24-hour concentration breakpoints");
    expect(BAND_AVERAGING_DISCLOSURE).toContain("three-hourly regional forecast");
    expect(BAND_AVERAGING_DISCLOSURE).toContain("not an official CPCB AQI value");
    expect(BAND_AVERAGING_DISCLOSURE).toContain("or a 24-hour average");
  });
});

describe("band meter position", () => {
  it("places each value inside its own band, never in another one", () => {
    // Six equal sixths: band n starts at (n-1)/6 of the track.
    expect(bandMeterPercent("pm2_5", 0)).toBeCloseTo(0, 5);
    expect(bandMeterPercent("pm2_5", 30)).toBeCloseTo(16.67, 1);
    expect(bandMeterPercent("pm2_5", 31)).toBeCloseTo(16.67, 1);
    expect(bandMeterPercent("pm2_5", 62)).toBeGreaterThan(33.33);
    expect(bandMeterPercent("pm2_5", 62)).toBeLessThan(50);
    expect(bandMeterPercent("pm2_5", 250)).toBeLessThan(100);
    expect(bandMeterPercent("pm2_5", METER_CEILING_UG_M3)).toBe(100);
    expect(bandMeterPercent("pm2_5", 2000)).toBe(100);
  });

  it("is monotone, so a worse reading is never drawn further left", () => {
    const values = [0, 15, 30, 31, 45, 60, 61, 90, 91, 120, 121, 250, 251, 400];
    const percents = values.map((value) => bandMeterPercent("pm2_5", value));
    for (let index = 1; index < percents.length; index += 1) {
      expect(percents[index]!).toBeGreaterThanOrEqual(percents[index - 1]!);
    }
  });

  it("agrees with the band label drawn beside it", () => {
    for (const value of [0, 30.5, 61, 200, 250.5, 900]) {
      const band = classifyConcentration("pm2_5", value);
      const percent = bandMeterPercent("pm2_5", value);
      const lower = ((band.ordinal - 1) / 6) * 100;
      const upper = (band.ordinal / 6) * 100;
      expect(percent).toBeGreaterThanOrEqual(lower);
      expect(percent).toBeLessThanOrEqual(upper);
    }
  });

  it("keeps the exact value above the display ceiling and clips only the marker", () => {
    // 800 µg/m³ is Severe; the number itself is never clamped, only the marker.
    expect(classifyConcentration("pm2_5", 800).ordinal).toBe(6);
    expect(classifyConcentration("pm2_5", 5000).ordinal).toBe(6);
    expect(bandMeterPercent("pm2_5", 800)).toBe(100);
    expect(bandMeterPercent("pm2_5", METER_CEILING_UG_M3)).toBe(100);
    expect(meterIsCapped(800)).toBe(true);
    expect(meterIsCapped(METER_CEILING_UG_M3)).toBe(false);
    // 500 is a display endpoint, never a maximum concentration.
    expect(METER_CEILING_UG_M3).toBe(500);
  });

  it("refuses to position a marker for a pollutant with no cited row", () => {
    expect(() => bandMeterPercent("no2" as "pm2_5", 80)).toThrow(RangeError);
  });

  it("maps a band to filled meter segments", () => {
    expect(bandSegments(1)).toBe(1);
    expect(bandSegments(6)).toBe(6);
  });
});
