/**
 * What-if presentation facts (Phase 3.9, ADR-038).
 *
 * One pure module, used twice on purpose:
 *
 *  - the **server** builds the `comparisonSummary` it returns, from the two
 *    comparisons it recomputed itself (OD-3.22);
 *  - the **card** builds the same summary from the two comparisons already on
 *    screen, so the two-state block renders before any request and after one with
 *    the same code path.
 *
 * Because both sides call this function, the summary on screen and the summary in the
 * response cannot drift in shape, wording or ordering. What it must never contain is
 * equally fixed: no combined score, no ranking, no winner, no percentage, no saving,
 * no emissions number (there is no verified factor, so emissions travel as a
 * categorical absence) and no exposure *dose*.
 *
 * Exposure is journey-level (the engine says so in `exposureScope`), so both states
 * describe the journey, never a mode.
 */

import { z } from "zod";
import {
  EMISSIONS_ABSENCE_REASON,
  EXPOSURE_ABSENCE_REASONS,
  JOURNEY_MODES,
  type JourneyCompareInput,
  type JourneyCompareOutput,
} from "@/contracts/journey";
import type { JourneyMeta } from "@/contracts/journey-view";
import { indiaDateTime } from "@/domain/journey";
import type { MessageKey } from "@/lib/i18n";

/** The four fields that can differ between two comparisons. Closed and ordered. */
export const WHAT_IF_CHANGED = ["departureAt", "modes", "fares", "minutes"] as const;
export type WhatIfChangedField = (typeof WHAT_IF_CHANGED)[number];

/** Duplicated from the journey contract because that module keeps it private. */
const BAND_NAME_KEYS = ["good", "satisfactory", "moderate", "poor", "veryPoor", "severe"] as const;

const localDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const localTimeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

const exposureSummarySchema = z.discriminatedUnion("state", [
  z
    .object({
      state: z.literal("present"),
      bandNameKey: z.enum(BAND_NAME_KEYS),
      bandOrdinal: z.number().int().min(1).max(6),
      /** The published PM2.5 point the journey was placed against, in µg/m³. */
      anchorValue: z.number().finite().min(0),
      anchorUnit: z.literal("µg/m³"),
      anchorLocalTime: localTimeSchema,
      minutesFromDeparture: z.number().finite().min(0),
    })
    .strict(),
  z.object({ state: z.literal("absent"), reason: z.enum(EXPOSURE_ABSENCE_REASONS) }).strict(),
]);

const costSummarySchema = z.discriminatedUnion("state", [
  z
    .object({
      mode: z.enum(JOURNEY_MODES),
      state: z.literal("provided"),
      amountInr: z.number().finite().min(0),
    })
    .strict(),
  z.object({ mode: z.enum(JOURNEY_MODES), state: z.literal("not-modelled") }).strict(),
]);

export const whatIfStateSummarySchema = z
  .object({
    departureLocalDate: localDateSchema,
    departureLocalTime: localTimeSchema,
    /** The reader's own duration; `null` — never `0` — when they stated none. */
    minutes: z.number().int().min(0).max(720).nullable(),
    exposure: exposureSummarySchema,
    /** Categorical, always unavailable in this phase, never a number and never `0`. */
    emissions: z
      .object({
        state: z.literal("unavailable"),
        reason: z.literal(EMISSIONS_ABSENCE_REASON),
      })
      .strict(),
    costs: z.array(costSummarySchema).max(4),
  })
  .strict();

export type WhatIfStateSummary = z.infer<typeof whatIfStateSummarySchema>;

export const whatIfComparisonSummarySchema = z
  .object({
    /** OD-3.25: a what-if exists only between two comparisons of the same distance. */
    sameDistance: z.boolean(),
    changed: z.array(z.enum(WHAT_IF_CHANGED)),
    previous: whatIfStateSummarySchema,
    current: whatIfStateSummarySchema,
    /** The one forecast both states were read from. */
    forecast: z
      .object({
        effectiveAt: z.string().min(20).max(32),
        interval: z.string().min(2).max(24),
        isDemo: z.boolean(),
        fixtureId: z.string().min(2).max(64),
      })
      .strict(),
  })
  .strict();

export type WhatIfComparisonSummary = z.infer<typeof whatIfComparisonSummarySchema>;

/** Sorted mode list, so `["bus","walk"]` and `["walk","bus"]` are one change. */
function modeKey(input: JourneyCompareInput): string {
  return [...input.modes].sort().join(",");
}

function fareKey(input: JourneyCompareInput): string {
  const fares = input.fares ?? {};
  return JOURNEY_MODES.filter((mode) => fares[mode] !== undefined)
    .map((mode) => `${mode}:${fares[mode]}`)
    .join(",");
}

/** Which of the four fields actually differ, in the contract's fixed order. */
export function whatIfChangedFields(
  previous: JourneyCompareInput,
  current: JourneyCompareInput,
): WhatIfChangedField[] {
  const changed: WhatIfChangedField[] = [];
  if (previous.departureAt !== current.departureAt) changed.push("departureAt");
  if (modeKey(previous) !== modeKey(current)) changed.push("modes");
  if (fareKey(previous) !== fareKey(current)) changed.push("fares");
  if ((previous.minutes ?? null) !== (current.minutes ?? null)) changed.push("minutes");
  return changed;
}

function costsOf(output: JourneyCompareOutput) {
  return output.modes.map((row) =>
    row.cost.state === "provided"
      ? { mode: row.mode, state: "provided" as const, amountInr: row.cost.amountInr }
      : { mode: row.mode, state: "not-modelled" as const },
  );
}

function stateSummary(
  input: JourneyCompareInput,
  output: JourneyCompareOutput,
): WhatIfStateSummary {
  const local = output.exposure;
  const departure = indiaDateTime(input.departureAt);
  return {
    departureLocalDate: departure.date,
    departureLocalTime: departure.time,
    minutes: output.minutes,
    exposure:
      local.state === "present"
        ? {
            state: "present" as const,
            bandNameKey: local.bandNameKey,
            bandOrdinal: local.bandOrdinal,
            anchorValue: local.anchor.value,
            anchorUnit: local.anchor.unit,
            anchorLocalTime: local.anchor.localTime,
            minutesFromDeparture: local.anchor.minutesFromDeparture,
          }
        : { state: "absent" as const, reason: local.reason },
    emissions: { state: "unavailable" as const, reason: EMISSIONS_ABSENCE_REASON },
    costs: costsOf(output),
  };
}

export interface ComparisonPair {
  previous: { input: JourneyCompareInput; output: JourneyCompareOutput; meta: JourneyMeta };
  current: { input: JourneyCompareInput; output: JourneyCompareOutput; meta: JourneyMeta };
}

export function summarizeComparisonPair(pair: ComparisonPair): WhatIfComparisonSummary {
  const { previous, current } = pair;
  return {
    sameDistance: previous.input.distanceKm === current.input.distanceKm,
    changed: whatIfChangedFields(previous.input, current.input),
    previous: stateSummary(previous.input, previous.output),
    current: stateSummary(current.input, current.output),
    forecast: {
      effectiveAt: current.meta.clock.effectiveAt,
      interval: current.meta.forecast.interval,
      isDemo: current.meta.isDemo,
      fixtureId: current.meta.fixtureId,
    },
  };
}

/** `journey.<key>.<a|b>` — the evidence-id shape the guard's scope check expects. */
export function whatIfEvidenceId(side: "a" | "b", key: string): string {
  return `journey.${key}.${side}`;
}

export interface DeterministicWhatIfLine {
  key: MessageKey;
  params?: Readonly<Record<string, string>>;
  /** A second localized phrase for the same line (the absence reason). */
  reasonKey?: MessageKey;
}

/**
 * The deterministic floor. It is complete before any request and identical after a
 * failure, so "AI unavailable" never leaves the reader without an explanation.
 * It names no winner and states the emissions absence unconditionally.
 */
export function deterministicWhatIfExplanation(
  summary: WhatIfComparisonSummary,
): DeterministicWhatIfLine[] {
  const lines: DeterministicWhatIfLine[] = [
    {
      key: "journeys.whatIf.floor.pair",
      params: {
        previous: summary.previous.departureLocalTime,
        current: summary.current.departureLocalTime,
      },
    },
  ];

  const absent = [summary.previous.exposure, summary.current.exposure].find(
    (exposure) => exposure.state === "absent",
  );
  lines.push(
    absent && absent.state === "absent"
      ? {
          key: "journeys.whatIf.floor.exposureAbsent",
          reasonKey: `journeys.absence.${absent.reason}.title` as MessageKey,
        }
      : { key: "journeys.whatIf.floor.exposure" },
  );

  lines.push({ key: "journeys.whatIf.floor.emissions" });
  lines.push({ key: "journeys.whatIf.floor.cost" });
  return lines;
}

/**
 * The ids the bundle is built from, derived from the same summary the card renders.
 * Values are the server's business; the id list only decides which evidence chips can
 * appear, so it is safe — and necessary — to compute it in the browser before asking.
 */
export function whatIfBundleIds(summary: WhatIfComparisonSummary): string[] {
  const ids: string[] = [whatIfEvidenceId("a", "departure"), whatIfEvidenceId("b", "departure")];
  for (const side of ["a", "b"] as const) {
    const state = side === "a" ? summary.previous : summary.current;
    ids.push(
      whatIfEvidenceId(side, "exposure"),
      whatIfEvidenceId(side, "band"),
      whatIfEvidenceId(side, "emissions"),
    );
    if (state.minutes !== null) ids.push(whatIfEvidenceId(side, "minutes"));
    for (const cost of state.costs) {
      if (cost.state === "provided") ids.push(whatIfEvidenceId(side, `cost.${cost.mode}`));
    }
  }
  if (
    summary.previous.exposure.state === "present" &&
    summary.current.exposure.state === "present"
  ) {
    ids.push(whatIfEvidenceId("a", "exposure-delta"));
  }
  return ids;
}
