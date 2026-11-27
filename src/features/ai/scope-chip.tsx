"use client";

import { useLocale } from "@/components/providers/locale-provider";
import type { EvidenceScope } from "@/contracts/ai/shared";
import type { MessageKey } from "@/lib/i18n";
import { cn } from "@/lib/cn";

/**
 * What the workflow can actually see right now (Phase 3.5).
 *
 * The chip is built from the scopes that were really supplied, not from the
 * workflow's maximum, and it states the household answer separately in both
 * directions. Claiming household context while it is off would be a privacy
 * statement that is simply untrue.
 */

const SCOPE_LABEL: Record<EvidenceScope, MessageKey> = {
  aq: "ai.scope.aq",
  band: "ai.scope.band",
  rule: "ai.scope.rule",
  indoor: "ai.scope.indoor",
  journey: "ai.scope.journey",
  community: "ai.scope.community",
  cov: "ai.scope.cov",
};

export function ScopeChip({
  scopes,
  householdIncluded = false,
  className,
}: {
  scopes: readonly EvidenceScope[];
  householdIncluded?: boolean;
  className?: string;
}) {
  const { t } = useLocale();
  const unique = [...new Set(scopes)];

  return (
    <div
      data-testid="scope-chip"
      data-household={householdIncluded ? "included" : "excluded"}
      className={cn("space-y-1", className)}
    >
      <p className="inline-flex flex-wrap items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--border-hairline)] bg-[var(--bg-sunken)] px-2.5 py-1">
        <span className="t-micro text-[var(--text-muted)]">{t("ai.scope.label")}</span>
        <span className="t-caption text-[var(--text-secondary)]">
          {unique.length === 0
            ? t("ai.scope.none")
            : t("ai.scope.summary", {
                scopes: unique.map((scope) => t(SCOPE_LABEL[scope])).join(", "),
              })}
        </span>
      </p>
      <p className="t-caption text-[var(--text-muted)]">
        {householdIncluded ? t("ai.scope.householdOn") : t("ai.scope.householdOff")}
      </p>
    </div>
  );
}
