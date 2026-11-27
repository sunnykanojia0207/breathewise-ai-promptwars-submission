"use client";

import { useLocale } from "@/components/providers/locale-provider";
import { EVIDENCE_ID_PATTERN, type EvidenceScope } from "@/contracts/ai/shared";
import type { MessageKey } from "@/lib/i18n";
import { cn } from "@/lib/cn";

/**
 * Evidence chips (Phase 3.5).
 *
 * A chip exists only for an id that is **both** structurally valid and present in
 * the bundle this answer was allowed to use. An id the model invented, or one from
 * another workflow's scope, produces no chip at all — silently dropping it is the
 * point: the model cannot widen its own evidence by naming something.
 *
 * The visible text is the identifier, because the identifier is what a sceptical
 * reader (or a reviewer) can check against the bundle.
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

export function usableEvidenceIds(ids: readonly string[], bundleIds: readonly string[]): string[] {
  const allowed = new Set(bundleIds);
  return ids.filter((id) => EVIDENCE_ID_PATTERN.test(id) && allowed.has(id));
}

export function EvidenceChips({
  ids,
  bundleIds,
  className,
}: {
  ids: readonly string[];
  /** The evidence supplied with the request. Nothing outside it can be cited. */
  bundleIds: readonly string[];
  className?: string;
}) {
  const { t } = useLocale();
  const usable = usableEvidenceIds(ids, bundleIds);
  if (usable.length === 0) return null;

  return (
    <div data-testid="evidence-chips" className={cn("space-y-1.5", className)}>
      <p className="t-micro text-[var(--text-muted)]">{t("ai.chip.label")}</p>
      <ul className="flex flex-wrap gap-1.5">
        {usable.map((id) => {
          const scope = id.split(".")[0] as EvidenceScope;
          // Scope on its own line, identifier underneath: a rule id is longer than a
          // pill can hold at 360 px, and a label squeezed beside it wrapped to three
          // lines. The id keeps `break-all` so it can never push the card wider.
          return (
            <li
              key={id}
              data-evidence-id={id}
              className="max-w-full min-w-0 rounded-[var(--radius-sm)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1"
            >
              <span className="t-micro block text-[var(--text-muted)]">
                {t(SCOPE_LABEL[scope])}
              </span>
              <span className="block font-mono text-[0.625rem] leading-snug break-all text-[var(--text-secondary)]">
                {id}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="t-caption text-[var(--text-muted)]">{t("ai.chip.help")}</p>
    </div>
  );
}
