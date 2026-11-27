import "server-only";

import type { JourneyCompareInput, JourneyCompareOutput } from "@/contracts/journey";
import type { JourneyMeta } from "@/contracts/journey-view";
import type { WhatIfComparisonSummary } from "@/domain/what-if-briefing";
import { whatIfEvidenceId } from "@/domain/what-if-briefing";
import type { AiEvidenceItem } from "@/services/ai/context";

/**
 * The What-if bundle (Phase 3.9, ADR-038, OD-3.22).
 *
 * Built from the two comparisons the **server** recomputed, never from a payload a
 * browser sent. Four properties are deliberate and tested:
 *
 *  - **exposure is journey-level.** Both states describe the journey as a whole,
 *    because the engine says `exposureScope: "journey"`; no item can imply that one
 *    mode was cleaner than another.
 *  - **emissions are a categorical absence.** There is no numeric emissions item at
 *    all, so a model that writes an emissions figure fails `numeric_not_in_bundle`
 *    instead of being politely asked not to (AGENTS.md §5.2, §5.8).
 *  - **cost only exists where the reader typed a fare.** A mode without a fare has no
 *    cost item, so "not modelled" can never turn into a zero.
 *  - **both departures are citable.** A change of start hour is the most common
 *    what-if, so the two instants are in the bundle as text plus the anchor each one
 *    selected.
 *
 * `kind` is `measured` for values the reader typed (a fare, a duration) because the
 * closed set has no "provided" member and no item may be labelled as something the
 * application computed. The label states the origin.
 */

const RESOLUTION = "regional model grid";
const FARE_LABEL = "fare entered by the reader";
const MINUTES_LABEL = "journey duration entered by the reader";

export interface ComparisonPairEvidenceInput {
  previous: { input: JourneyCompareInput; output: JourneyCompareOutput; meta: JourneyMeta };
  current: { input: JourneyCompareInput; output: JourneyCompareOutput; meta: JourneyMeta };
  summary: WhatIfComparisonSummary;
}

function exposureItems(
  side: "a" | "b",
  output: JourneyCompareOutput,
  at: string,
  isDemo: boolean,
): AiEvidenceItem[] {
  const exposure = output.exposure;
  if (exposure.state === "absent") {
    return [
      {
        id: whatIfEvidenceId(side, "exposure"),
        scope: "journey",
        label: "exposure comparison not available",
        kind: "modelled",
        value: null,
        unit: null,
        at,
        isDemo,
        resolution: RESOLUTION,
        limitationCodes: [exposure.reason],
      },
      {
        id: whatIfEvidenceId(side, "band"),
        scope: "journey",
        label: "category not available",
        kind: "modelled",
        value: null,
        unit: null,
        at,
        isDemo,
        resolution: RESOLUTION,
        limitationCodes: [exposure.reason],
      },
    ];
  }

  return [
    {
      id: whatIfEvidenceId(side, "exposure"),
      scope: "journey",
      label: "PM2.5 concentration at the nearest forecast point",
      kind: "modelled",
      value: exposure.anchor.value,
      unit: exposure.anchor.unit,
      at,
      isDemo,
      resolution: RESOLUTION,
      limitationCodes: [...exposure.limitationCodes].slice(0, 6),
    },
    {
      id: whatIfEvidenceId(side, "band"),
      scope: "journey",
      label: exposure.bandNameKey,
      kind: "modelled",
      // A category name is not a reading; `0` here would be a concentration.
      value: null,
      unit: null,
      at,
      isDemo,
      resolution: RESOLUTION,
      limitationCodes: ["indicative_24h_reference"],
    },
  ];
}

function costItems(
  side: "a" | "b",
  output: JourneyCompareOutput,
  at: string,
  isDemo: boolean,
): AiEvidenceItem[] {
  return output.modes.flatMap((row) =>
    row.cost.state === "provided"
      ? [
          {
            id: whatIfEvidenceId(side, `cost.${row.mode}`),
            scope: "journey" as const,
            label: FARE_LABEL,
            kind: "measured" as const,
            value: row.cost.amountInr,
            unit: row.cost.currency,
            at,
            isDemo,
            resolution: null,
            limitationCodes: ["not-a-fare-estimate"],
          },
        ]
      : [],
  );
}

function minutesItem(
  side: "a" | "b",
  output: JourneyCompareOutput,
  at: string,
  isDemo: boolean,
): AiEvidenceItem[] {
  if (output.minutes === null) return [];
  return [
    {
      id: whatIfEvidenceId(side, "minutes"),
      scope: "journey",
      label: MINUTES_LABEL,
      kind: "measured",
      value: output.minutes,
      unit: null,
      at,
      isDemo,
      resolution: null,
      limitationCodes: ["not-a-route-measurement"],
    },
  ];
}

export function evidenceFromComparisonPair(input: ComparisonPairEvidenceInput): AiEvidenceItem[] {
  const { previous, current, summary } = input;
  const at = summary.forecast.effectiveAt;
  const isDemo = summary.forecast.isDemo;

  const evidence: AiEvidenceItem[] = [];

  // The two departures, in India-local time: the what-if a reader actually asks.
  evidence.push(
    {
      id: whatIfEvidenceId("a", "departure"),
      scope: "journey",
      label: `previous departure ${summary.previous.departureLocalTime} IST`,
      kind: "measured",
      value: null,
      unit: null,
      at,
      isDemo,
      resolution: null,
      limitationCodes: ["user-provided"],
    },
    {
      id: whatIfEvidenceId("b", "departure"),
      scope: "journey",
      label: `current departure ${summary.current.departureLocalTime} IST`,
      kind: "measured",
      value: null,
      unit: null,
      at,
      isDemo,
      resolution: null,
      limitationCodes: ["user-provided"],
    },
  );

  evidence.push(...exposureItems("a", previous.output, at, isDemo));
  evidence.push(...exposureItems("b", current.output, at, isDemo));
  evidence.push(...minutesItem("a", previous.output, at, isDemo));
  evidence.push(...minutesItem("b", current.output, at, isDemo));
  evidence.push(...costItems("a", previous.output, at, isDemo));
  evidence.push(...costItems("b", current.output, at, isDemo));

  // Emissions: one categorical fact per state. No value, no unit, no delta.
  for (const side of ["a", "b"] as const) {
    evidence.push({
      id: whatIfEvidenceId(side, "emissions"),
      scope: "journey",
      label: "emissions comparison not available",
      kind: "modelled",
      value: null,
      unit: null,
      at,
      isDemo,
      resolution: null,
      limitationCodes: ["no_emissions_factor"],
    });
  }

  // The one journey-level delta, only when both states have an anchor. A delta is
  // arithmetic on two published values, so it is safe to cite; it is not a dose.
  if (previous.output.exposure.state === "present" && current.output.exposure.state === "present") {
    evidence.push({
      id: whatIfEvidenceId("a", "exposure-delta"),
      scope: "journey",
      label: "change in the journey-level concentration",
      kind: "estimated",
      value: current.output.exposure.anchor.value - previous.output.exposure.anchor.value,
      unit: "µg/m³",
      at,
      isDemo,
      resolution: RESOLUTION,
      limitationCodes: ["difference-of-two-published-points"],
    });
  }

  return evidence;
}
