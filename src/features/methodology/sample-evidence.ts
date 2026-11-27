import type { EvidenceValue } from "@/domain/evidence";

/**
 * Component samples for `/methodology` (Phase 1 only).
 *
 * These are NOT readings. They are synthetic values with `isDemo: true` and
 * `demoProvenance: "synthetic"` so every render path is forced to show the demo
 * label (ADR-021). Nothing here is fetched, and no provider is contacted.
 */
const observedAt = "2026-11-20T05:30:00.000Z";
const retrievedAt = "2026-11-20T05:34:00.000Z";

const common = {
  sourceId: "sample-provider",
  sourceLabel: "Open-Meteo (sample)",
  observedAt,
  retrievedAt,
  resolution: "regional model grid",
  interval: "1 h mean" as const,
  isDemo: true,
  demoProvenance: "synthetic" as const,
  limitations: [
    "A regional grid value is not a street-level measurement.",
    "Hourly means hide short peaks inside the hour.",
  ],
};

export const SAMPLE_PRESENT: EvidenceValue<number> = {
  ...common,
  state: "present",
  kind: "modelled",
  value: 62,
  unit: "µg/m³",
  confidence: "medium",
};

export const SAMPLE_ABSENT_SOURCE: EvidenceValue<number> = {
  ...common,
  state: "absent",
  reason: "source_unavailable",
  confidence: "low",
};

export const SAMPLE_ABSENT_MODEL: EvidenceValue<number> = {
  ...common,
  sourceId: "household-input",
  sourceLabel: "Your household profile",
  resolution: "household",
  interval: "instant",
  state: "absent",
  reason: "no_verified_factor",
  confidence: "low",
};
