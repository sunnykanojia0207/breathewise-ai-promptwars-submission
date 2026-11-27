"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import { useHousehold } from "@/components/providers/household-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ds/empty-state";
import { deriveHouseholdSignals } from "@/domain/household";
import type { MessageKey } from "@/lib/i18n";

/**
 * What the plan is built from, before any recommendation (docs/UX_FLOWS.md).
 *
 * The chips restate the *shape* of the stored answers — never a condition, an age
 * or a name — so a reader can see why the order below is theirs. Editing goes to
 * the existing Settings form; this page does not re-ask the four questions.
 */
export function IndoorContext() {
  const { t } = useLocale();
  const { status, household, profile, clearAll } = useHousehold();
  const signals = deriveHouseholdSignals(household);

  const [confirmingClear, setConfirmingClear] = useState(false);
  const [cleared, setCleared] = useState<{ ok: boolean; count: number } | null>(null);

  function clear() {
    const result = clearAll();
    setConfirmingClear(false);
    setCleared({ ok: result.ok, count: result.removed.length });
  }

  const chipLabels: MessageKey[] = [];
  if (signals) {
    if (signals.sensitiveMember) chipLabels.push("household.summary.sensitive");
    if (signals.indoorCombustion) chipLabels.push("household.summary.combustion");
    if (signals.hasPurifier) chipLabels.push("household.summary.purifier");
    if (signals.kitchenExhaust !== "yes") chipLabels.push("household.summary.exhaust");
  }

  return (
    <section
      data-testid="indoors-context"
      data-state={status === "loading" ? "loading" : household ? "ready" : "empty"}
      aria-labelledby="indoors-context-heading"
      className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="indoors-context-heading" className="t-h3 text-[var(--text-primary)]">
              {t("indoors.context.title")}
            </h2>
            {household ? <Badge tone="neutral">{t("household.summary.badge")}</Badge> : null}
          </div>
          <p className="t-caption text-[var(--text-muted)]">{t("indoors.context.lead")}</p>
        </div>
        {household ? (
          <Link
            href="/settings#household"
            className="text-[0.8125rem] font-medium text-[var(--forest-700)] underline decoration-[var(--forest-200)] underline-offset-2 hover:decoration-[var(--forest-600)]"
          >
            {t("indoors.household.edit")}
          </Link>
        ) : null}
      </div>

      {status === "loading" ? (
        <div aria-hidden="true" className="mt-4 min-h-[72px]" />
      ) : !household ? (
        <div className="mt-4">
          <EmptyState
            title={t("indoors.context.emptyTitle")}
            body={t("indoors.context.emptyBody")}
            art="indoor-room"
            action={
              <Link
                href="/onboarding"
                className="mt-1 inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] bg-[var(--forest-600)] px-4 py-2 text-sm font-medium text-[var(--bg-surface)] transition-colors duration-[var(--motion-fast)] hover:bg-[var(--forest-700)]"
              >
                {t("indoors.context.emptyCta")}
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            }
          />
        </div>
      ) : (
        <ul className="mt-4 flex flex-wrap gap-2" data-testid="indoors-context-chips">
          {chipLabels.length > 0 ? (
            chipLabels.map((key) => (
              <li
                key={key}
                className="rounded-[var(--radius-pill)] border border-[var(--forest-100)] bg-[var(--forest-50)] px-2.5 py-1 text-[0.8125rem] text-[var(--forest-700)]"
              >
                {t(key)}
              </li>
            ))
          ) : (
            <li className="t-sm text-[var(--text-secondary)]">{t("household.summary.neutral")}</li>
          )}
        </ul>
      )}

      <p className="t-caption mt-3 text-[var(--text-muted)]">{t("indoors.context.privacy")}</p>

      {status === "ready" && (household || profile) ? (
        <div className="mt-4 flex flex-col gap-3 border-t border-[var(--border-hairline)] pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="t-label text-[var(--text-primary)]">{t("indoors.context.clearTitle")}</p>
            <p className="t-caption max-w-[62ch] text-[var(--text-muted)]">
              {t("indoors.context.clearBody")}
            </p>
          </div>
          {confirmingClear ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="danger" onClick={clear} data-testid="indoors-clear-confirm">
                {t("indoors.context.clearConfirm")}
              </Button>
              <Button variant="ghost" onClick={() => setConfirmingClear(false)}>
                {t("indoors.context.clearCancel")}
              </Button>
            </div>
          ) : (
            <Button
              variant="secondary"
              onClick={() => setConfirmingClear(true)}
              data-testid="indoors-clear"
            >
              {t("indoors.context.clearAction")}
            </Button>
          )}
        </div>
      ) : null}

      <p role="status" className="t-sm mt-3 min-h-[1.25rem] text-[var(--text-secondary)]">
        {cleared
          ? cleared.ok
            ? t("indoors.context.cleared", { count: cleared.count })
            : t("indoors.context.clearFailed")
          : null}
      </p>
    </section>
  );
}
