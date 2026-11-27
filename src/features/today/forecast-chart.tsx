"use client";

import { useId } from "react";
import { ChevronDown } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { classifyConcentration } from "@/domain/air-quality";
import { buildChartGeometry, type ChartGeometry } from "@/domain/forecast";
import type { CurrentTodayView } from "@/domain/today";
import { formatTime, formatWithUnit, type MessageKey } from "@/lib/i18n";

/**
 * One chart, two surfaces.
 *
 * `/community` reuses this component rather than forking it: same geometry, same
 * accessible table, same band vocabulary. Only the heading, the horizon points and
 * the summary sentence differ, and the component is told which variant it is — it
 * never decides what the air is doing.
 */
export type ForecastChartVariant = "today" | "community";

const VARIANT = {
  today: {
    title: "today.forecast.title",
    subtitle: "today.forecast.subtitle",
    chartLabel: "today.forecast.chartLabel",
    pointLabel: "today.forecast.pointLabel",
    testId: "forecast-chart",
  },
  community: {
    title: "community.chart.title",
    subtitle: "community.chart.subtitle",
    chartLabel: "community.chart.label",
    pointLabel: "today.forecast.pointLabel",
    testId: "community-chart",
  },
} as const satisfies Record<
  ForecastChartVariant,
  {
    title: MessageKey;
    subtitle: MessageKey;
    chartLabel: MessageKey;
    pointLabel: MessageKey;
    testId: string;
  }
>;

const BAND_KEY: Record<CurrentTodayView["band"]["nameKey"], MessageKey> = {
  good: "band.good",
  satisfactory: "band.satisfactory",
  moderate: "band.moderate",
  poor: "band.poor",
  veryPoor: "band.veryPoor",
  severe: "band.severe",
};

/**
 * Two geometries, not one stretched one: an SVG that scales uniformly either
 * renders 6 px labels on a phone or 28 px labels on a desktop. Each size gets its
 * own viewBox, and only one is exposed to assistive technology at a time.
 */
const MOBILE = {
  width: 360,
  height: 200,
  padding: { top: 24, right: 24, bottom: 26, left: 12 },
} as const;
const DESKTOP = {
  width: 720,
  height: 240,
  padding: { top: 28, right: 28, bottom: 28, left: 16 },
} as const;

function ChartSvg({
  geometry,
  locale,
  pollutant,
  label,
  bandLabel,
  pointLabel,
}: {
  geometry: ChartGeometry;
  locale: "en" | "hi";
  pollutant: CurrentTodayView["pollutant"];
  label: string;
  bandLabel: (band: ReturnType<typeof classifyConcentration>) => string;
  pointLabel: (args: { time: string; value: number; band: string }) => string;
}) {
  const baselineY = geometry.height - geometry.padding.bottom;

  // Three ticks only: a phone cannot carry six time labels. The table has them all.
  const middleIndex = Math.floor((geometry.points.length - 1) / 2);
  const labelIndices = new Set([0, middleIndex, geometry.points.length - 1]);
  const fontSize = geometry.width > 500 ? 12 : 11.5;

  return (
    <svg
      viewBox={`0 0 ${geometry.width} ${geometry.height}`}
      className="h-auto w-full"
      role="img"
      aria-label={label}
    >
      <line
        x1={geometry.padding.left}
        x2={geometry.width - geometry.padding.right}
        y1={baselineY}
        y2={baselineY}
        stroke="var(--border-strong)"
        strokeWidth="1"
      />

      {/* Area at 8% (DESIGN.md §11.4). The domain follows the data, so the fill is
          a bounded band rather than a slab down to zero. */}
      <path d={geometry.areaPath} fill="var(--teal-600)" fillOpacity="0.08" stroke="none" />

      <path
        d={geometry.path}
        fill="none"
        stroke="var(--teal-600)"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength={1}
        className="motion-safe:animate-[bw-draw_400ms_var(--ease-out)_1]"
        style={{ strokeDasharray: 1 }}
      />

      {geometry.points.map((point) => {
        const band = classifyConcentration(pollutant, point.value);
        // A value label sits above its dot, except at a valley: there the label
        // would be crossed by the incoming stroke and read as a broken line.
        const previous = geometry.points[point.index - 1];
        const next = geometry.points[point.index + 1];
        const isValley =
          (!previous || point.value <= previous.value) && (!next || point.value <= next.value);
        const labelY = isValley ? point.y + 16 : point.y - 11;

        return (
          <g key={point.at}>
            <circle
              cx={point.x}
              cy={point.y}
              r="4"
              fill="var(--bg-surface)"
              stroke="var(--teal-600)"
              strokeWidth="1.75"
            />
            <text
              x={point.x}
              y={labelY}
              textAnchor="middle"
              fontSize={fontSize}
              fill="var(--text-secondary)"
              style={{
                fontVariantNumeric: "tabular-nums",
                paintOrder: "stroke",
                stroke: "var(--bg-surface)",
                strokeWidth: 2.5,
                strokeLinejoin: "round",
              }}
            >
              {point.value}
            </text>
            {labelIndices.has(point.index) ? (
              <text
                x={point.x}
                y={geometry.height - 8}
                textAnchor={
                  point.index === 0
                    ? "start"
                    : point.index === geometry.points.length - 1
                      ? "end"
                      : "middle"
                }
                fontSize={fontSize}
                fill="var(--text-muted)"
              >
                {formatTime(point.at, locale)}
              </text>
            ) : null}
            <title>
              {pointLabel({
                time: formatTime(point.at, locale),
                value: point.value,
                band: bandLabel(band),
              })}
            </title>
          </g>
        );
      })}
    </svg>
  );
}

export function ForecastChart({
  view,
  variant = "today",
  points = view.forecast.points,
}: {
  view: CurrentTodayView;
  variant?: ForecastChartVariant;
  /** A published subset (the community brief's 12-hour window). Never resampled. */
  points?: readonly { at: string; value: number }[];
}) {
  const { t, locale } = useLocale();
  const headingId = useId();
  const copy = VARIANT[variant];
  const first = points[0];
  const last = points[points.length - 1];

  if (!first || !last) return null;

  const stepHours =
    points.length > 1
      ? Math.round((Date.parse(last.at) - Date.parse(first.at)) / (points.length - 1) / 3_600_000)
      : 0;
  const shown = points.reduce(
    (acc, point) =>
      point.value > acc.high.value
        ? { ...acc, high: point }
        : point.value < acc.low.value
          ? { ...acc, low: point }
          : acc,
    { high: first, low: first },
  );

  const label = t(copy.chartLabel, {
    start: formatTime(first.at, locale),
    end: formatTime(last.at, locale),
    count: points.length,
    step: stepHours,
  });
  const bandLabel = (band: ReturnType<typeof classifyConcentration>) => t(BAND_KEY[band.nameKey]);
  const pointLabel = (args: { time: string; value: number; band: string }) =>
    t(copy.pointLabel, args);

  return (
    <Card data-testid={copy.testId} data-variant={variant}>
      <CardHeader>
        <div className="min-w-0 space-y-1">
          <h2 id={headingId} className="t-h2 text-[var(--text-primary)]">
            {t(copy.title)}
          </h2>
          <p className="t-sm text-[var(--text-secondary)]">
            {t(copy.subtitle, { count: points.length, step: stepHours })}
          </p>
        </div>
        <Badge tone="demo" className="shrink-0">
          {t("topbar.demoChip")}
        </Badge>
      </CardHeader>

      <CardBody className="space-y-4">
        <figure className="m-0" data-testid="forecast-figure">
          <div className="sm:hidden">
            <ChartSvg
              geometry={buildChartGeometry(points, MOBILE)}
              locale={locale}
              pollutant={view.pollutant}
              label={label}
              bandLabel={bandLabel}
              pointLabel={pointLabel}
            />
          </div>
          <div className="hidden sm:block">
            <ChartSvg
              geometry={buildChartGeometry(points, DESKTOP)}
              locale={locale}
              pollutant={view.pollutant}
              label={label}
              bandLabel={bandLabel}
              pointLabel={pointLabel}
            />
          </div>
        </figure>

        <p className="t-body text-[var(--text-primary)]">
          {variant === "today"
            ? t("today.forecast.summary", {
                peak: view.briefing.peak.value,
                peakTime: formatTime(view.briefing.peak.at, locale),
                cleanest: view.briefing.cleanest.value,
                cleanTime: formatTime(view.briefing.cleanest.at, locale),
              })
            : t("community.chart.summary", {
                high: shown.high.value,
                highTime: formatTime(shown.high.at, locale),
                low: shown.low.value,
                lowTime: formatTime(shown.low.at, locale),
              })}
        </p>

        <details className="group">
          <summary className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--border-hairline)] px-3 py-1.5 text-[0.8125rem] font-medium text-[var(--forest-700)] transition-colors hover:bg-[var(--action-ghost-hover)] [&::-webkit-details-marker]:hidden">
            <ChevronDown
              aria-hidden="true"
              className="size-3.5 transition-transform group-open:rotate-180"
            />
            {t("today.forecast.viewTable")}
          </summary>
          <div className="mt-3 overflow-x-auto rounded-[var(--radius-sm)] border border-[var(--border-hairline)]">
            <table className="w-full border-collapse text-left">
              <caption className="sr-only">{t("today.forecast.sampleNote")}</caption>
              <thead className="bg-[var(--bg-sunken)]">
                <tr className="t-micro text-[var(--text-muted)]">
                  <th scope="col" className="px-3 py-2 font-semibold">
                    {t("today.forecast.table.time")}
                  </th>
                  <th scope="col" className="px-3 py-2 font-semibold">
                    {t("today.forecast.table.value")}
                  </th>
                  <th scope="col" className="px-3 py-2 font-semibold">
                    {t("today.forecast.table.band")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {points.map((point) => {
                  const band = classifyConcentration(view.pollutant, point.value);
                  return (
                    <tr key={point.at} className="border-t border-[var(--border-hairline)]">
                      <td className="t-caption px-3 py-2 text-[var(--text-secondary)]">
                        {formatTime(point.at, locale)}
                      </td>
                      <td className="t-caption tnum px-3 py-2 text-[var(--text-primary)]">
                        {formatWithUnit(point.value, "µg/m³", locale)}
                      </td>
                      <td className="t-caption px-3 py-2 text-[var(--text-secondary)]">
                        {t(BAND_KEY[band.nameKey])}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </details>

        <p className="t-caption text-[var(--text-muted)]">
          {t("today.forecast.sampleNote")} {t("today.forecast.note")}
        </p>
      </CardBody>
    </Card>
  );
}
