"use client";

import { useLocale } from "@/components/providers/locale-provider";
import type { BandOrdinal } from "@/contracts/air-quality";
import { cn } from "@/lib/cn";

/**
 * Six segments, N filled. The meter is the second signal after the number and the
 * band name, so the product never depends on colour alone (DESIGN.md §10).
 */
export function BandMeter({
  ordinal,
  className,
  size = "md",
}: {
  ordinal: BandOrdinal;
  className?: string;
  size?: "sm" | "md";
}) {
  const { t } = useLocale();
  return (
    <span
      className={cn("inline-flex items-center gap-1", className)}
      data-testid="band-meter"
      data-band={ordinal}
      aria-hidden="true"
    >
      {([1, 2, 3, 4, 5, 6] as BandOrdinal[]).map((segment) => (
        <span
          key={segment}
          className={cn(
            "rounded-[2px]",
            size === "sm" ? "h-1.5 w-3.5" : "h-2.5 w-5",
            segment <= ordinal ? "" : "bg-[var(--border-strong)]",
          )}
          style={segment <= ordinal ? { backgroundColor: `var(--band-${segment}-fg)` } : undefined}
        />
      ))}
      <span className="sr-only">{t("band.meterLabel")}</span>
    </span>
  );
}
