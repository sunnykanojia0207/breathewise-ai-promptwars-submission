import type { ForecastPoint } from "@/domain/plan";

/**
 * Chart geometry, pure and testable: the SVG path is a function of the data, not
 * of the component's mood. No chart library is installed (ADR-019), so the one
 * chart on Today is drawn from these coordinates.
 */

export interface ChartPoint extends ForecastPoint {
  x: number;
  y: number;
  index: number;
}

export interface ChartGeometry {
  points: ChartPoint[];
  path: string;
  areaPath: string;
  min: number;
  max: number;
  width: number;
  height: number;
  padding: { top: number; right: number; bottom: number; left: number };
}

export interface ChartOptions {
  width: number;
  height: number;
  padding?: { top: number; right: number; bottom: number; left: number };
}

const DEFAULT_PADDING = { top: 18, right: 12, bottom: 26, left: 30 } as const;

/**
 * Coordinates are rounded to 0.1 px so a re-render produces byte-identical markup
 * (no hydration drift from floating point).
 */
export function buildChartGeometry(
  points: readonly ForecastPoint[],
  options: ChartOptions,
): ChartGeometry {
  const padding = options.padding ?? DEFAULT_PADDING;
  const innerWidth = Math.max(options.width - padding.left - padding.right, 1);
  const innerHeight = Math.max(options.height - padding.top - padding.bottom, 1);

  const values = points.map((point) => point.value);
  const rawMin = values.length > 0 ? Math.min(...values) : 0;
  const rawMax = values.length > 0 ? Math.max(...values) : 1;
  // The domain follows the data, not zero: an 18-hour PM2.5 curve forced onto a
  // 0-based axis is a flat line pretending to be a chart. A flat series still gets
  // a band so it does not divide by zero.
  const span = Math.max(rawMax - rawMin, 1);
  const min = Math.max(rawMin - span * 0.25, 0);
  const max = rawMax + span * 0.25;

  const x = (index: number): number => {
    if (points.length <= 1) return padding.left + innerWidth / 2;
    return padding.left + (innerWidth * index) / (points.length - 1);
  };

  const y = (value: number): number =>
    padding.top + innerHeight - ((value - min) / (max - min)) * innerHeight;

  const chartPoints: ChartPoint[] = points.map((point, index) => ({
    ...point,
    index,
    x: round(x(index)),
    y: round(y(point.value)),
  }));

  const path = chartPoints
    .map((point, index) => `${index === 0 ? "M" : "L"}${point.x} ${point.y}`)
    .join(" ");

  const baseline = round(padding.top + innerHeight);
  const areaPath =
    chartPoints.length === 0
      ? ""
      : `${path} L${chartPoints[chartPoints.length - 1]?.x ?? 0} ${baseline} L${
          chartPoints[0]?.x ?? 0
        } ${baseline} Z`;

  return {
    points: chartPoints,
    path,
    areaPath,
    min: round(min),
    max: round(max),
    width: options.width,
    height: options.height,
    padding,
  };
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

export type TrendDirection = "rising" | "falling" | "flat";

/** Used by the briefing to describe the next hours without inventing a number. */
export function describeTrend(points: readonly ForecastPoint[]): TrendDirection {
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last || first.value === 0) return "flat";
  const change = (last.value - first.value) / first.value;
  if (change > 0.08) return "rising";
  if (change < -0.08) return "falling";
  return "flat";
}
