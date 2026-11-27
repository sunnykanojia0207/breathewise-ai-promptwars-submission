/**
 * Evidence is the only way a number reaches the UI (ADR-003).
 *
 * A component cannot render a bare number: it receives either a present value
 * with full provenance, or a typed absence it is forced to explain. "Missing"
 * and "no source" are different states and cannot be rendered as a dash.
 */

export type DataKind = "measured" | "modelled" | "estimated";

/**
 * Why a value is absent. Components must not invent their own explanation.
 *
 * Phase 2.2 added the four observation-age reasons: an expired sample, an
 * impossible future timestamp, an unparseable one, and a provider that returned
 * nothing at all are different facts and must not share one sentence.
 */
export type AbsenceReason =
  | "not_provided"
  | "no_verified_factor"
  | "insufficient_input"
  | "source_unavailable"
  | "observation_expired"
  | "observation_in_future"
  | "observation_invalid"
  | "no_observation";

/** `recorded` = captured provider response; `synthetic` = illustrative demo data (ADR-021). */
export type DemoProvenance = "recorded" | "synthetic";

/**
 * How a value came to be, for surfaces that must say so out loud.
 *
 *   `live`          — fetched from the provider for this request;
 *   `cached`        — fetched earlier, served from the bounded server cache;
 *   `demo`          — the synthetic fixture by configuration;
 *   `demo_fallback` — the synthetic fixture, because the live provider failed.
 *
 * `demo` and `demo_fallback` are both demo data and must be badged as such; they
 * are kept distinct because "this build shows samples" and "the provider is down"
 * are different facts for the reader.
 */
export type DataMode = "live" | "cached" | "demo" | "demo_fallback";

/** True for the two modes that must carry a sample-data badge. */
export function isDemoMode(mode: DataMode): boolean {
  return mode === "demo" || mode === "demo_fallback";
}

export type Confidence = "high" | "medium" | "low";

/** Windowing of the observation, e.g. `1 h mean`. Never inferred by the UI. */
export type EvidenceInterval = "instant" | "15 min mean" | "1 h mean" | "8 h mean" | "24 h mean";

import type { LimitationCode } from "@/contracts/fixture";

export interface EvidenceMeta {
  sourceId: string;
  sourceLabel: string;
  /** ISO 8601, when the source says the value applies. */
  observedAt: string;
  /** ISO 8601, when we fetched it. */
  retrievedAt: string;
  /** Human phrasing such as "regional model grid" or "city monitor". */
  resolution: string;
  interval: EvidenceInterval;
  confidence: Confidence;
  isDemo: boolean;
  demoProvenance: DemoProvenance | null;
  limitations: readonly string[];
  /**
   * Structured limitation codes (Phase 2.1 extension). `limitations` stays for
   * free text; codes exist so the UI can render the same sentence in any language
   * instead of shipping English strings inside a data object.
   */
  limitationCodes?: readonly LimitationCode[];
}

export interface PresentEvidence<T = number> extends EvidenceMeta {
  state: "present";
  kind: DataKind;
  value: T;
  unit: string;
  /**
   * Phase 3.1 (ADR-028): how a *computed* value was produced, e.g.
   * "CADR (m³/h) = room volume (m³) × ACH (air changes per hour)".
   *
   * Additive and optional: every existing `EvidenceValue` remains valid, and a
   * value carrying a formula is still a normal evidence object — `kind` decides
   * whether it is measured, modelled or estimated, never the presence of this
   * field. A formula is required whenever application code, not a provider,
   * produced the number, so the calculation is auditable in the UI.
   */
  formula?: string;
}

export interface AbsentEvidence extends EvidenceMeta {
  state: "absent";
  reason: AbsenceReason;
}

export type EvidenceValue<T = number> = PresentEvidence<T> | AbsentEvidence;

export function isPresent<T>(evidence: EvidenceValue<T>): evidence is PresentEvidence<T> {
  return evidence.state === "present";
}

export function isAbsent<T>(evidence: EvidenceValue<T>): evidence is AbsentEvidence {
  return evidence.state === "absent";
}

/** Composition helper: a count of present values, used by coverage summaries. */
export function countPresent(values: readonly EvidenceValue<unknown>[]): number {
  return values.filter(isPresent).length;
}

/** Guard for the hard rule in DESIGN.md §12: qualitative never renders as numeric. */
export function hasNumericValue<T>(evidence: EvidenceValue<T>): evidence is PresentEvidence<T> {
  return isPresent(evidence) && typeof evidence.value === "number";
}
