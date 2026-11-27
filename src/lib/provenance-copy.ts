import type { MessageKey } from "@/lib/i18n";
import type { DataMode } from "@/contracts/air-quality";

/**
 * How a sentence about the numbers should describe where they came from (R-82).
 *
 * The Today copy used to say "in this sample" unconditionally, which was true for the
 * synthetic fixture and false for the live model grid. The phrase is now interpolated
 * from the snapshot's own `dataMode`, so each of the four modes is described as what it
 * is and synthetic data never reads as live measurement.
 */
export function scopeKeyFor(mode: DataMode | undefined): MessageKey {
  switch (mode) {
    case "live":
      return "today.scope.live";
    case "cached":
      return "today.scope.cached";
    case "demo_fallback":
      return "today.scope.demoFallback";
    default:
      return "today.scope.demo";
  }
}
