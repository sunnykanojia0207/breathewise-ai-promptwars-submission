"use client";

import { Check, Plus } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import { Button } from "@/components/ui/button";
import {
  COMMUNITY_SOURCES,
  type CommunityAction,
  type CommunityBrief,
} from "@/contracts/community";
import { TIER_KEY, SEASON_KEY } from "@/features/community/community-copy";
import { cn } from "@/lib/cn";
import type { MessageKey } from "@/lib/i18n";

const TIERS = ["household", "community"] as const;

/**
 * The curated action library — eight cited actions, every one of them guidance.
 *
 * The list is the product's own ordering (household first, then community), and it
 * never changes with the forecast: an action is not promoted because today's air is
 * poor, and choosing one is not presented as an improvement in the forecast.
 *
 * Selection is local state only. No POST, no storage, no account.
 */
export function CommunityActions({
  brief,
  selected,
  onToggle,
  trendAvailable,
}: {
  brief: CommunityBrief;
  selected: readonly string[];
  onToggle: (id: CommunityAction["id"]) => void;
  trendAvailable: boolean;
}) {
  const { t } = useLocale();
  const atMaximum = selected.length >= brief.selection.max;

  return (
    <section aria-labelledby="community-actions-heading" data-testid="community-actions">
      <div className="max-w-[68ch]">
        <h2 id="community-actions-heading" className="t-h2 text-[var(--text-primary)]">
          {t("community.actions.title")}
        </h2>
        <p className="t-sm mt-1.5 text-[var(--text-secondary)]">{t("community.actions.body")}</p>
        {trendAvailable ? null : (
          <p
            className="t-caption mt-2 max-w-[68ch] text-[var(--text-muted)]"
            data-testid="community-general-note"
          >
            {t("community.actions.generalNote")}
          </p>
        )}
      </div>

      <fieldset className="mt-5 min-w-0 border-0 p-0">
        <legend className="t-micro uppercase text-[var(--text-muted)]">
          {t("community.actions.groupLabel")}
        </legend>

        {TIERS.map((tier) => {
          const actions = brief.actions.filter((action) => action.tier === tier);
          return (
            <div key={tier} className="mt-3 first:mt-2">
              <h3 className="t-label text-[var(--text-secondary)]">{t(TIER_KEY[tier])}</h3>
              <ul className="mt-2 grid gap-2.5 sm:grid-cols-2">
                {actions.map((action) => {
                  const isSelected = selected.includes(action.id);
                  const disabled = !isSelected && atMaximum;
                  const source = COMMUNITY_SOURCES[action.sourceId];

                  return (
                    <li
                      key={action.id}
                      data-testid="community-action"
                      data-action-id={action.id}
                      data-selected={isSelected ? "true" : "false"}
                      data-tier={action.tier}
                      className={cn(
                        "flex flex-col gap-2.5 rounded-[var(--radius-md)] border p-4 transition-colors duration-[var(--motion-fast)]",
                        isSelected
                          ? "border-[var(--forest-300)] bg-[var(--bg-sunken)]"
                          : "border-[var(--border-hairline)] bg-[var(--bg-surface)]",
                      )}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <h4 className="t-h3 text-[var(--text-primary)]">
                          {t(action.titleKey as MessageKey)}
                        </h4>
                        <span className="t-micro shrink-0 rounded-[var(--radius-pill)] border border-[var(--border-hairline)] bg-[var(--bg-sunken)] px-2 py-1 text-[var(--text-secondary)]">
                          {t(SEASON_KEY[action.season])}
                        </span>
                      </div>

                      <p className="t-sm text-[var(--text-secondary)]">
                        {t(action.whyKey as MessageKey)}
                      </p>

                      <p className="t-caption text-[var(--text-muted)]">
                        {t("community.actions.source", {
                          source: `${source.publisher}`,
                        })}
                      </p>

                      <Button
                        type="button"
                        size="sm"
                        variant={isSelected ? "secondary" : "ghost"}
                        className="mt-auto self-start"
                        aria-pressed={isSelected}
                        aria-label={`${isSelected ? t("community.tray.removeLabel") : t("community.tray.addLabel")}: ${t(action.titleKey as MessageKey)}`}
                        disabled={disabled}
                        onClick={() => onToggle(action.id)}
                        data-testid="community-action-toggle"
                      >
                        {isSelected ? (
                          <Check aria-hidden="true" strokeWidth={2} />
                        ) : (
                          <Plus aria-hidden="true" strokeWidth={2} />
                        )}
                        {isSelected
                          ? t("community.tray.removeLabel")
                          : t("community.tray.addLabel")}
                      </Button>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </fieldset>

      <p className="t-caption mt-4 max-w-[68ch] text-[var(--text-muted)]">
        {t("community.actions.noEffect")}
      </p>
    </section>
  );
}
