"use client";

import { Check, RotateCcw, X } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import { cn } from "@/lib/cn";
import type { PlanCheckState } from "@/domain/plan-ledger";

const CHIP =
  "inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] border px-3 py-1.5 t-caption transition-colors focus-visible:outline-none focus-visible:shadow-[var(--focus-ring)] disabled:opacity-50";

const IDLE =
  "border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--forest-300)] hover:text-[var(--text-primary)]";

const DONE_ON = "border-[var(--forest-700)] bg-[var(--forest-700)] text-[var(--text-inverse)]";
/** Neutral, not alarming: "not done" is an answer, not a failure. Same weight as Done. */
const NOT_DONE_ON = "border-[var(--ink-700)] bg-[var(--ink-700)] text-[var(--text-inverse)]";

/**
 * Check-in controls for one plan tile (docs/UX_FLOWS.md F2 step 5, ADR-027).
 *
 * A check-in is the reader's own report about their day — not a measurement and
 * not an outcome. Both answers are equally reachable, the current one is marked
 * with `aria-pressed` and an icon, and a reset returns the tile to pending.
 */
export function PlanCheckIn({
  itemId,
  status,
  storageAvailable,
  onChange,
}: {
  itemId: string;
  status: PlanCheckState;
  storageAvailable: boolean;
  onChange: (status: PlanCheckState) => void;
}) {
  const { t } = useLocale();
  const answered = status !== "pending";

  return (
    <div className="space-y-1.5" data-testid={`plan-check-${itemId}`} data-check-state={status}>
      <div
        role="group"
        aria-label={t("plan.check.group")}
        className="flex flex-wrap items-center gap-1.5"
      >
        <button
          type="button"
          aria-pressed={status === "done"}
          disabled={!storageAvailable}
          onClick={() => onChange(status === "done" ? "pending" : "done")}
          data-testid={`plan-check-${itemId}-done`}
          className={cn(CHIP, status === "done" ? DONE_ON : IDLE)}
        >
          <Check aria-hidden="true" className="size-3.5" strokeWidth={2.5} />
          {t("plan.check.done")}
        </button>
        <button
          type="button"
          aria-pressed={status === "not-done"}
          disabled={!storageAvailable}
          onClick={() => onChange(status === "not-done" ? "pending" : "not-done")}
          data-testid={`plan-check-${itemId}-not-done`}
          className={cn(CHIP, status === "not-done" ? NOT_DONE_ON : IDLE)}
        >
          <X aria-hidden="true" className="size-3.5" strokeWidth={2.5} />
          {t("plan.check.notDone")}
        </button>
        {answered ? (
          <button
            type="button"
            onClick={() => onChange("pending")}
            data-testid={`plan-check-${itemId}-reset`}
            className={cn(CHIP, IDLE)}
          >
            <RotateCcw aria-hidden="true" className="size-3" strokeWidth={2} />
            {t("plan.check.reset")}
          </button>
        ) : null}
      </div>

      <p
        role="status"
        aria-live="polite"
        data-testid={`plan-check-${itemId}-state`}
        className="t-caption min-h-[2.5rem] text-[var(--text-muted)]"
      >
        {!storageAvailable
          ? t("plan.check.unavailable")
          : status === "done"
            ? t("plan.check.state.done")
            : status === "not-done"
              ? t("plan.check.state.notDone")
              : t("plan.check.hint")}
      </p>
    </div>
  );
}
