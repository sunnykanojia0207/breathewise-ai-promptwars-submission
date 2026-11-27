"use client";

import { useLocale } from "@/components/providers/locale-provider";
import type { BandOrdinal } from "@/contracts/air-quality";
import { cn } from "@/lib/cn";

/**
 * The Air Ledger (DESIGN.md §11) — the one element only this product has.
 *
 * Six band segments at their true CPCB widths, with the current sample marked by a
 * 2 px rule. Height doubles in the severe bands so the rail itself says "worse"
 * before any label is read.
 */
const SEGMENT_WIDTH: Record<BandOrdinal, number> = {
  1: 50,
  2: 50,
  3: 100,
  4: 100,
  5: 100,
  6: 100,
};

export function AirLedger({
  ordinal,
  percent,
  capped = false,
  className,
}: {
  ordinal: BandOrdinal;
  percent: number;
  /** The marker is clipped at the display endpoint; the value itself is not. */
  capped?: boolean;
  className?: string;
}) {
  const { t } = useLocale();
  const climb = ordinal >= 5;

  return (
    <div
      className={cn("space-y-2", className)}
      data-testid="air-ledger"
      data-band={ordinal}
      data-meter-capped={capped ? "true" : "false"}
    >
      <div className="relative" style={{ height: climb ? 16 : 8 }}>
        <div
          className="flex h-full w-full overflow-hidden rounded-[2px]"
          data-testid="ledger-segments"
        >
          {([1, 2, 3, 4, 5, 6] as BandOrdinal[]).map((segment) => (
            <span
              key={segment}
              className="h-full first:rounded-l-[2px] last:rounded-r-[2px]"
              style={{
                width: `${SEGMENT_WIDTH[segment]}%`,
                backgroundColor: `var(--band-${segment}-bg)`,
                borderTop: `3px solid var(--band-${segment}-fg)`,
              }}
            />
          ))}
        </div>
        <span
          aria-hidden="true"
          data-testid="ledger-marker"
          className="absolute -top-1 -bottom-1 w-[3px] rounded-full bg-[var(--forest-900)] ring-2 ring-[var(--bg-surface)]"
          style={{ left: `calc(${Math.min(Math.max(percent, 0), 100)}% - 1.5px)` }}
        />
      </div>

      <p className="t-caption text-[var(--text-muted)]">{t("today.hero.ledgerCaption")}</p>
      <p className="t-caption text-[var(--text-muted)]" data-testid="band-averaging-disclosure">
        {t("band.averagingDisclosure")}
      </p>
      {capped ? (
        <p className="t-caption text-[var(--text-muted)]" data-testid="meter-capped-note">
          {t("today.hero.meterCapped")}
        </p>
      ) : null}
    </div>
  );
}
