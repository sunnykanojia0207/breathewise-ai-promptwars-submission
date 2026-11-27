"use client";

import { FlaskConical } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { TooltipHint } from "@/components/ui/tooltip";
import { useLocale } from "@/components/providers/locale-provider";
import type { DemoProvenance } from "@/domain/evidence";

/**
 * Stone, hatched, never amber (ADR-006). The two provenances are worded
 * differently on purpose (ADR-021): "sample data" is illustrative, a
 * "recorded" capture is real but old.
 */
export function DemoBadge({
  provenance,
  className,
}: {
  provenance: DemoProvenance;
  className?: string;
}) {
  const { t } = useLocale();
  const label = provenance === "synthetic" ? t("topbar.demoChip") : t("evidence.demo.recorded");
  const detail =
    provenance === "synthetic" ? t("evidence.demo.synthetic") : t("evidence.demo.recorded");

  return (
    <TooltipHint label={detail}>
      <Badge tone="demo" className={className}>
        <FlaskConical aria-hidden="true" strokeWidth={2} />
        {label}
      </Badge>
    </TooltipHint>
  );
}
