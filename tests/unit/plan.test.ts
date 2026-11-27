import { describe, expect, it } from "vitest";
import {
  derivePlan,
  findCleanestWindow,
  findPeakWindow,
  isFlatCurve,
  type ForecastPoint,
} from "@/domain/plan";

const FORECAST: ForecastPoint[] = [
  { at: "2026-11-20T09:00:00.000Z", value: 58 },
  { at: "2026-11-20T12:00:00.000Z", value: 64 },
  { at: "2026-11-20T15:00:00.000Z", value: 71 },
  { at: "2026-11-20T18:00:00.000Z", value: 66 },
  { at: "2026-11-20T21:00:00.000Z", value: 54 },
  { at: "2026-11-21T00:00:00.000Z", value: 47 },
];

const FLAT: ForecastPoint[] = [
  { at: "2026-11-20T09:00:00.000Z", value: 60 },
  { at: "2026-11-20T12:00:00.000Z", value: 61 },
  { at: "2026-11-20T15:00:00.000Z", value: 62 },
];

describe("family plan rules", () => {
  it("derives one item per period, in order, from the fixture", () => {
    const plan = derivePlan({ forecast: FORECAST, unit: "µg/m³", isSynthetic: true });
    expect(plan.map((item) => item.period)).toEqual(["morning", "afternoon", "evening"]);
    expect(plan.map((item) => item.ruleId)).toEqual([
      "shift_outdoor_to_cleanest_window",
      "ventilate_before_peak",
      "hold_outdoor_time_during_peak",
    ]);
  });

  it("points every item at a real forecast value", () => {
    const plan = derivePlan({ forecast: FORECAST, unit: "µg/m³", isSynthetic: true });
    const values = new Set(FORECAST.map((point) => point.value));
    for (const item of plan) {
      expect(values.has(item.evidence.value)).toBe(true);
      expect(item.evidence.unit).toBe("µg/m³");
      expect(Date.parse(item.evidence.at)).toBeGreaterThan(0);
    }
  });

  it("moves the first item to the cleanest window and the peak items to the peak", () => {
    const plan = derivePlan({ forecast: FORECAST, unit: "µg/m³", isSynthetic: true });
    expect(plan[0]?.evidence.value).toBe(47);
    expect(plan[1]?.evidence.value).toBe(71);
    expect(plan[2]?.evidence.value).toBe(71);
  });

  it("is deterministic: same fixture in, same plan out", () => {
    const a = derivePlan({ forecast: FORECAST, unit: "µg/m³", isSynthetic: true });
    const b = derivePlan({ forecast: FORECAST, unit: "µg/m³", isSynthetic: true });
    expect(a).toEqual(b);
  });

  it("reports low confidence when the curve is flat, rather than overclaiming", () => {
    expect(isFlatCurve(FLAT)).toBe(true);
    expect(isFlatCurve(FORECAST)).toBe(false);
    expect(derivePlan({ forecast: FLAT, unit: "µg/m³", isSynthetic: true })[0]?.confidence).toBe(
      "low",
    );
  });

  it("carries the synthetic limitation into every item", () => {
    const plan = derivePlan({ forecast: FORECAST, unit: "µg/m³", isSynthetic: true });
    for (const item of plan) {
      expect(item.limitationCodes).toContain("sample_not_current");
      expect(item.limitationCodes).toContain("forecast_uncertainty");
    }
  });

  it("returns no plan when the forecast cannot support one", () => {
    expect(
      derivePlan({ forecast: FORECAST.slice(0, 2), unit: "µg/m³", isSynthetic: true }),
    ).toEqual([]);
    expect(derivePlan({ forecast: [], unit: "µg/m³", isSynthetic: true })).toEqual([]);
  });

  it("finds cleanest and peak windows without mutating the input", () => {
    const snapshot = JSON.stringify(FORECAST);
    expect(findCleanestWindow(FORECAST)?.value).toBe(47);
    expect(findPeakWindow(FORECAST)?.value).toBe(71);
    expect(JSON.stringify(FORECAST)).toBe(snapshot);
  });
});
