"use client";

import { CircleDashed, Ruler, Sigma } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useLocale } from "@/components/providers/locale-provider";
import type { DataKind } from "@/domain/evidence";

const TONE = {
  measured: "measured",
  modelled: "modelled",
  estimated: "estimated",
} as const;

const LABEL = {
  measured: "evidence.kind.measured",
  modelled: "evidence.kind.modelled",
  estimated: "evidence.kind.estimated",
} as const;

const ICON = { measured: Ruler, modelled: Sigma, estimated: CircleDashed } as const;

/**
 * How a number came to exist. Rendered on every value, because a measured
 * reading and a modelled estimate are not interchangeable (ADR-017).
 */
export function BasisBadge({ kind, className }: { kind: DataKind; className?: string }) {
  const { t } = useLocale();
  const Icon = ICON[kind];
  return (
    <Badge tone={TONE[kind]} className={className}>
      <Icon aria-hidden="true" strokeWidth={2} />
      {t(LABEL[kind])}
    </Badge>
  );
}
