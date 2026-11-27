"use client";

import { Share2, X } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import { Button } from "@/components/ui/button";
import type { CommunityBrief } from "@/contracts/community";
import { orderSelectedActions } from "@/domain/community";
import type { MessageKey } from "@/lib/i18n";

/**
 * The reader's own brief: what they have chosen, in library order, with one way to
 * review it.
 *
 * The count is the only live region on the screen, so a keyboard or screen-reader
 * user hears "1 of 3 actions selected" after every toggle. The tray never claims an
 * effect, never scores the selection, and stores nothing.
 */
export function SelectionTray({
  brief,
  selected,
  onRemove,
  onReview,
}: {
  brief: CommunityBrief;
  selected: readonly string[];
  onRemove: (id: string) => void;
  onReview: () => void;
}) {
  const { t } = useLocale();
  const ordered = orderSelectedActions(brief, selected);
  const chosen = ordered
    .map((id) => brief.actions.find((action) => action.id === id))
    .filter((action): action is NonNullable<typeof action> => Boolean(action));

  const guidance =
    chosen.length === 0
      ? t("community.tray.none")
      : chosen.length >= brief.selection.max
        ? t("community.tray.maxNote")
        : chosen.length < brief.selection.min
          ? t("community.tray.minNote")
          : null;

  return (
    <section
      aria-labelledby="community-tray-heading"
      data-testid="selection-tray"
      data-count={chosen.length}
      className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <h2 id="community-tray-heading" className="t-h3 text-[var(--text-primary)]">
          {t("community.tray.title")}
        </h2>
        <span className="t-micro shrink-0 rounded-[var(--radius-pill)] border border-[var(--border-hairline)] bg-[var(--bg-sunken)] px-2 py-1 tabular-nums text-[var(--text-secondary)]">
          {chosen.length}/{brief.selection.max}
        </span>
      </div>

      <p
        className="t-caption mt-1 text-[var(--text-secondary)]"
        aria-live="polite"
        aria-atomic="true"
        data-testid="selection-count"
      >
        {t("community.tray.count", { count: chosen.length, max: brief.selection.max })}
      </p>

      {chosen.length > 0 ? (
        <ul className="mt-3 space-y-1.5" data-testid="selection-list">
          {chosen.map((action) => (
            <li
              key={action.id}
              className="flex items-start justify-between gap-2 border-t border-[var(--border-hairline)] pt-1.5 first:border-t-0 first:pt-0"
            >
              <span className="t-caption text-[var(--text-primary)]">
                {t(action.titleKey as MessageKey)}
              </span>
              <button
                type="button"
                onClick={() => onRemove(action.id)}
                aria-label={`${t("community.tray.removeLabel")}: ${t(action.titleKey as MessageKey)}`}
                className="rounded-[var(--radius-sm)] p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--action-ghost-hover)] hover:text-[var(--forest-700)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--forest-600)]"
              >
                <X aria-hidden="true" className="size-3.5" strokeWidth={2} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {guidance ? (
        <p className="t-caption mt-3 text-[var(--text-muted)]" data-testid="selection-guidance">
          {guidance}
        </p>
      ) : null}

      <Button
        type="button"
        variant="primary"
        size="md"
        className="mt-4 w-full"
        onClick={onReview}
        data-testid="open-share"
      >
        <Share2 aria-hidden="true" strokeWidth={1.75} />
        {t("community.tray.review")}
      </Button>
    </section>
  );
}
