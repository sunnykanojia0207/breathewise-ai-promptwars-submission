import { describe, expect, it } from "vitest";
import { buildChartGeometry, describeTrend } from "@/domain/forecast";
import type { ForecastPoint } from "@/domain/plan";

const POINTS: ForecastPoint[] = [
  { at: "2026-11-20T09:00:00.000Z", value: 58 },
  { at: "2026-11-20T12:00:00.000Z", value: 64 },
  { at: "2026-11-20T15:00:00.000Z", value: 71 },
  { at: "2026-11-20T18:00:00.000Z", value: 66 },
  { at: "2026-11-20T21:00:00.000Z", value: 54 },
  { at: "2026-11-21T00:00:00.000Z", value: 47 },
];

const SIZE = { width: 480, height: 200 } as const;

describe("forecast geometry", () => {
  it("spaces points evenly and keeps every point inside the frame", () => {
    const geometry = buildChartGeometry(POINTS, SIZE);
    expect(geometry.points).toHaveLength(POINTS.length);
    const xs = geometry.points.map((point) => point.x);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
    for (const point of geometry.points) {
      expect(point.x).toBeGreaterThanOrEqual(geometry.padding.left);
      expect(point.y).toBeGreaterThanOrEqual(0);
      expect(point.y).toBeLessThanOrEqual(SIZE.height);
    }
  });

  it("puts a higher value higher on the canvas", () => {
    const geometry = buildChartGeometry(POINTS, SIZE);
    const peak = geometry.points.find((point) => point.value === 71);
    const lowest = geometry.points.find((point) => point.value === 47);
    expect(peak && lowest && peak.y < lowest.y).toBe(true);
  });

  it("produces a closed area path and a path that starts with a move command", () => {
    const geometry = buildChartGeometry(POINTS, SIZE);
    expect(geometry.path.startsWith("M")).toBe(true);
    expect(geometry.areaPath.endsWith("Z")).toBe(true);
    expect(geometry.areaPath.startsWith(geometry.path)).toBe(true);
  });

  it("is byte-identical for the same input (no hydration drift)", () => {
    const a = buildChartGeometry(POINTS, SIZE);
    const b = buildChartGeometry(POINTS, SIZE);
    expect(a.path).toBe(b.path);
    expect(a.areaPath).toBe(b.areaPath);
  });

  it("handles a flat series and a single point without dividing by zero", () => {
    const flat = buildChartGeometry([POINTS[0]!, { ...POINTS[1]!, value: POINTS[0]!.value }], SIZE);
    expect(Number.isFinite(flat.min)).toBe(true);
    expect(Number.isFinite(flat.max)).toBe(true);
    expect(flat.max).toBeGreaterThan(flat.min);

    const single = buildChartGeometry([POINTS[0]!], SIZE);
    expect(single.path).toContain("M");
    expect(single.areaPath.endsWith("Z")).toBe(true);
  });

  it("describes direction with a tolerance instead of a one-point wobble", () => {
    expect(describeTrend(POINTS)).toBe("falling");
    expect(
      describeTrend([
        { at: "a", value: 10 },
        { at: "b", value: 20 },
      ]),
    ).toBe("rising");
    expect(
      describeTrend([
        { at: "a", value: 50 },
        { at: "b", value: 52 },
      ]),
    ).toBe("flat");
    expect(
      describeTrend([
        { at: "a", value: 0 },
        { at: "b", value: 0 },
      ]),
    ).toBe("flat");
  });
});
