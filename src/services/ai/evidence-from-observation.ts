import "server-only";

import type { AiEvidenceItem } from "@/services/ai/context";
import type { ProviderObservation } from "@/services/air-quality/provider";
import type { DataMode } from "@/services/air-quality/snapshot";

/**
 * Companion-pollutant and provider-index evidence (Phase 3.3).
 *
 * The Today view carries one pollutant (PM2.5), the band and the forecast windows.
 * A useful recommendation also needs PM10, CO, NO2, SO2 and O3, and the provider's
 * own US and European indices — but only when a live provider actually supplied
 * them, and never re-labelled.
 *
 * Hard rules encoded here:
 *
 *  - a value that the provider did not return is **absent**, not `0` and not a
 *    placeholder. `PollutantReading.value` is `number | null` and nulls are dropped;
 *  - every index item keeps its own unit and standard in the label, and carries
 *    `provider_index_not_cpcb`, so a model can never present a US AQI or a European
 *    AQI as a CPCB AQI (AGENTS.md §5.1, §5.3);
 *  - `isDemo` follows the snapshot's `dataMode`, so live model data is not labelled
 *    as a recording and a fixture fallback is not labelled as live;
 *  - ids are stable and derived from the pollutant code, so the same fact keeps the
 *    same id across requests and the model cannot cite a near-duplicate.
 */

/** Provider code → short evidence slug. Closed: an unknown code is dropped. */
const POLLUTANT_SLUG: Record<string, { slug: string; label: string }> = {
  pm10: { slug: "pm10", label: "PM10" },
  carbon_monoxide: { slug: "co", label: "CO" },
  nitrogen_dioxide: { slug: "no2", label: "NO2" },
  sulphur_dioxide: { slug: "so2", label: "SO2" },
  ozone: { slug: "o3", label: "O3" },
};

/** Provider index code → id slug, unit and the standard it belongs to. */
const INDEX_SLUG: Record<string, { slug: string; label: string; note: string }> = {
  us_aqi: {
    slug: "us_aqi",
    label: "US AQI",
    note: "US EPA standard, not CPCB",
  },
  european_aqi: {
    slug: "european_aqi",
    label: "European AQI",
    note: "EEA standard, not CPCB",
  },
};

/** The app renders U+00B5; the provider sends U+03BC. One form in the bundle. */
function normaliseUnit(unit: string): string {
  return unit.replace(/\u03BC/g, "\u00B5").trim();
}

export interface ObservationEvidenceInput {
  observation: ProviderObservation | null | undefined;
  dataMode: DataMode | undefined;
  /** Forecast limitation codes, already computed by the snapshot. */
  limitationCodes: readonly string[];
  /** Fallback when the provider did not state a resolution. */
  fallbackResolution: string;
}

export function evidenceFromObservation(input: ObservationEvidenceInput): AiEvidenceItem[] {
  const observation = input.observation;
  if (!observation) return [];

  const isDemo = input.dataMode === "demo" || input.dataMode === "demo_fallback";
  const resolution = observation.location?.resolution ?? input.fallbackResolution;
  // The provider's own limitation codes win; the snapshot's are the fallback.
  const limitations = [...(observation.limitationCodes ?? []), ...input.limitationCodes]
    .filter((code, index, all) => all.indexOf(code) === index)
    .slice(0, 6);
  const at = observation.observedAt;
  const items: AiEvidenceItem[] = [];

  for (const reading of observation.pollutants ?? []) {
    const mapped = POLLUTANT_SLUG[reading.code];
    if (!mapped || reading.value === null) continue;
    items.push({
      id: `aq.${mapped.slug}`,
      scope: "aq",
      label: `${mapped.label} concentration`,
      kind: reading.kind,
      value: reading.value,
      unit: normaliseUnit(reading.unit),
      at,
      isDemo,
      resolution,
      limitationCodes: limitations,
    });
  }

  for (const index of observation.indices ?? []) {
    const mapped = INDEX_SLUG[index.code];
    if (!mapped || index.value === null) continue;
    items.push({
      id: `aq.${mapped.slug}`,
      scope: "aq",
      label: `${mapped.label} (${mapped.note})`,
      kind: "modelled",
      value: index.value,
      unit: index.unit,
      at,
      isDemo,
      resolution,
      // Always present: the standard separation is a fact about this item, not a
      // transient limitation that could be truncated away, so it leads the list.
      limitationCodes: ["provider_index_not_cpcb", ...limitations].slice(0, 6),
    });
  }

  return items;
}
