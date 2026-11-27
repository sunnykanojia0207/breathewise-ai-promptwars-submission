/**
 * Freshness policy (docs/TESTING.md §freshness, docs/UX_FLOWS.md F9).
 *
 * The documented policy is: under 2 h fresh, 2–6 h ageing, over 6 h stale. The
 * documents say nothing about when a sample stops being usable at all, so
 * ADR-025 proposes an explicit 24 h expiry and records the gap. The three
 * documented thresholds are NOT re-tuned here.
 *
 * Pure on purpose: no `Date.now()`, no React, no Next. Callers inject the
 * effective time, which is what makes the cache test in
 * `tests/unit/snapshot-service.test.ts` possible without waiting.
 */

export const FRESHNESS_POLICY = {
  /** < 2 h is fresh (docs/TESTING.md). */
  freshBelowMs: 2 * 60 * 60 * 1000,
  /** 2–6 h is ageing (docs/TESTING.md). */
  agingBelowMs: 6 * 60 * 60 * 1000,
  /** 6–24 h is stale (docs/TESTING.md; upper bound proposed in ADR-025). */
  staleBelowMs: 24 * 60 * 60 * 1000,
  /** A timestamp up to 5 min ahead is clock skew, not a broken observation. */
  futureToleranceMs: 5 * 60 * 1000,
  policyVersion: "2026-11-24.1",
} as const;

export type FreshnessState = "fresh" | "aging" | "stale" | "expired" | "unavailable";

/** `scenario` = the fixture declares its own clock; `real` = the wall clock. */
export type ClockBasis = "scenario" | "real" | "test";

/** Where the effective time came from, and what it was. Shared by services and views. */
export interface ClockInfo {
  basis: ClockBasis;
  /** ISO 8601 — the moment this snapshot describes. */
  effectiveAt: string;
  /** ISO 8601 — the scenario anchor, when the fixture declares one. */
  anchorAt: string | null;
  offsetMs: number;
  /** `true` when the effective time came from the fixture, not the wall clock. */
  simulated: boolean;
}

export type FreshnessUnavailableReason =
  "no_observation" | "provider_unavailable" | "invalid_timestamp" | "future_timestamp";

export type AgeUnit = "minutes" | "hours" | "days";

export interface AgeBucket {
  unit: AgeUnit;
  value: number;
}

export interface FreshnessAssessment {
  state: FreshnessState;
  /** Non-negative age at evaluation time; `null` when there is nothing to age. */
  ageMs: number | null;
  ageBucket: AgeBucket | null;
  observedAt: string | null;
  effectiveAt: string;
  basis: ClockBasis;
  policyVersion: string;
  reason: FreshnessUnavailableReason | null;
}

export interface AssessFreshnessInput {
  /** ISO timestamp from the provider, or `null` when it returned no observation. */
  observedAt: string | null;
  effectiveAt: Date;
  basis: ClockBasis;
  /** Set by the application when the provider itself failed. */
  providerUnavailable?: ProviderUnavailableDetails;
}

export interface ProviderUnavailableDetails {
  reason: FreshnessUnavailableReason;
}

/** Amount of time, expressed in one honest unit. */
export function toAgeBucket(ageMs: number): AgeBucket {
  const minutes = Math.floor(Math.max(ageMs, 0) / 60_000);
  if (minutes < 60) return { unit: "minutes", value: minutes };
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return { unit: "hours", value: hours };
  return { unit: "days", value: Math.floor(hours / 24) };
}

function unavailable(
  input: AssessFreshnessInput,
  reason: FreshnessUnavailableReason,
): FreshnessAssessment {
  const valid = !Number.isNaN(input.effectiveAt.getTime());
  return {
    state: "unavailable",
    ageMs: null,
    ageBucket: null,
    observedAt: input.observedAt,
    // An invalid effective time is reported as an empty string, never as epoch
    // zero: a made-up timestamp would be indistinguishable from a real one.
    effectiveAt: valid ? input.effectiveAt.toISOString() : "",
    basis: input.basis,
    policyVersion: FRESHNESS_POLICY.policyVersion,
    reason,
  };
}

/**
 * The whole policy, in one place.
 *
 * Age is `effectiveAt - observedAt`. Half-open intervals (`< freshBelow`,
 * `< agingBelow`, `< staleBelow`, else expired) so a value exactly on a
 * threshold belongs to the older state — "2 h old" reads as ageing, not fresh.
 */
export function assessFreshness(input: AssessFreshnessInput): FreshnessAssessment {
  const { observedAt, effectiveAt, basis } = input;

  if (Number.isNaN(effectiveAt.getTime())) return unavailable(input, "invalid_timestamp");
  if (input.providerUnavailable) return unavailable(input, input.providerUnavailable.reason);
  if (!observedAt) return unavailable(input, "no_observation");

  const observedMs = Date.parse(observedAt);
  if (Number.isNaN(observedMs)) return unavailable(input, "invalid_timestamp");

  const rawAge = effectiveAt.getTime() - observedMs;
  if (rawAge < -FRESHNESS_POLICY.futureToleranceMs) return unavailable(input, "future_timestamp");

  // Slight negative skew is treated as zero: the observation is from "now".
  const ageMs = Math.max(rawAge, 0);
  const state: FreshnessState =
    ageMs < FRESHNESS_POLICY.freshBelowMs
      ? "fresh"
      : ageMs < FRESHNESS_POLICY.agingBelowMs
        ? "aging"
        : ageMs < FRESHNESS_POLICY.staleBelowMs
          ? "stale"
          : "expired";

  return {
    state,
    ageMs,
    ageBucket: toAgeBucket(ageMs),
    observedAt,
    effectiveAt: effectiveAt.toISOString(),
    basis,
    policyVersion: FRESHNESS_POLICY.policyVersion,
    reason: null,
  };
}

/** A sample whose age still supports "this is what the air is doing now". */
export function isCurrentFreshness(state: FreshnessState): boolean {
  return state === "fresh" || state === "aging" || state === "stale";
}
