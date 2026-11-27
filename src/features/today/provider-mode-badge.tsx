"use client";

import { Badge } from "@/components/ui/badge";
import { useLocale } from "@/components/providers/locale-provider";
import type { DataMode } from "@/domain/evidence";
import type { MessageKey } from "@/lib/i18n";

/**
 * The chip that says how a value arrived: a live provider response, a cached
 * provider response, or demo data standing in for a failed provider.
 *
 * Demo *data* keeps its existing sample-data badge (`DemoBadge`); this chip is
 * about the transport, and `demo_fallback` needs its own caution wording so a
 * reader is never told a provider answered when it did not (AGENTS.md §5.7).
 */
const MODE_KEY: Record<Exclude<DataMode, "demo">, MessageKey> = {
  live: "live.mode.live",
  cached: "live.mode.cached",
  demo_fallback: "live.mode.demoFallback",
};

export function ProviderModeBadge({
  mode,
  className,
}: {
  mode: Exclude<DataMode, "demo">;
  className?: string;
}) {
  const { t } = useLocale();
  const tone = mode === "demo_fallback" ? "caution" : "modelled";
  return (
    <Badge tone={tone} className={className} data-testid="provider-mode" data-mode={mode}>
      {t(MODE_KEY[mode])}
    </Badge>
  );
}
