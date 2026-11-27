"use client";

import { Boxes, Coins, Info, Leaf } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import { Badge } from "@/components/ui/badge";
import { IndoorActionCard } from "@/features/indoors/indoor-action-card";
import type { IndoorPlan, IndoorTier } from "@/contracts/indoor";
import type { MessageKey } from "@/lib/i18n";

const TIER: Record<
  IndoorTier,
  { label: MessageKey; note: MessageKey; Icon: typeof Leaf; surface: string; ink: string }
> = {
  free: {
    label: "indoors.plan.tier.free",
    note: "indoors.plan.tierNote.free",
    Icon: Leaf,
    surface: "bg-[var(--forest-50)]",
    ink: "text-[var(--forest-700)]",
  },
  "low-cost": {
    label: "indoors.plan.tier.lowCost",
    note: "indoors.plan.tierNote.lowCost",
    Icon: Coins,
    surface: "bg-[var(--bg-sunken)]",
    ink: "text-[var(--text-secondary)]",
  },
  equipment: {
    label: "indoors.plan.tier.equipment",
    note: "indoors.plan.tierNote.equipment",
    Icon: Boxes,
    surface: "bg-[var(--teal-50)]",
    ink: "text-[var(--teal-700)]",
  },
};

/**
 * The three-tier plan, exactly as `buildIndoorPlan` returned it.
 *
 * There is no sorting, filtering or fallback here: group order and row order are
 * the engine's, and the rendered ids are pinned by a unit test against the domain
 * output. Personalisation is visible as a badge and as the order itself, never as
 * a score.
 */
export function IndoorPlanView({
  plan,
  personalised,
}: {
  plan: IndoorPlan;
  personalised: boolean;
}) {
  const { t } = useLocale();

  return (
    <section
      aria-labelledby="indoors-plan-heading"
      data-testid="indoor-plan"
      data-action-count={plan.actionCount}
      data-tiers={plan.groups.map((group) => group.tier).join(",")}
      className="space-y-5"
    >
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="indoors-plan-heading" className="t-h2 text-[var(--text-primary)]">
            {t("indoors.plan.title")}
          </h2>
          {personalised ? (
            <Badge tone="neutral" data-testid="indoors-personalised-badge">
              {t("indoors.plan.badge")}
            </Badge>
          ) : null}
        </div>
        <p className="t-sm max-w-[68ch] text-[var(--text-secondary)]">
          {personalised ? t("indoors.plan.subtitleHousehold") : t("indoors.plan.subtitle")}
        </p>
      </div>

      <div className="space-y-7">
        {plan.groups.map((group, groupIndex) => {
          const meta = TIER[group.tier];
          const offset = plan.groups
            .slice(0, groupIndex)
            .reduce((total, earlier) => total + earlier.actions.length, 0);
          const Icon = meta.Icon;
          return (
            <section
              key={group.tier}
              aria-labelledby={`indoors-tier-${group.tier}`}
              data-testid="indoor-tier"
              data-tier={group.tier}
              className="space-y-3"
            >
              <div className="flex items-center gap-3">
                <span
                  className={`inline-flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-pill)] ${meta.surface} ${meta.ink}`}
                >
                  <Icon aria-hidden="true" className="size-4" strokeWidth={1.75} />
                </span>
                <div className="min-w-0 flex-1">
                  <h3
                    id={`indoors-tier-${group.tier}`}
                    className="t-h3 flex flex-wrap items-baseline gap-x-2 text-[var(--text-primary)]"
                  >
                    {t(meta.label)}
                    <span className="t-caption font-normal text-[var(--text-muted)]">
                      {t(meta.note)}
                    </span>
                  </h3>
                </div>
                <span className="t-caption shrink-0 text-[var(--text-muted)]">
                  {group.actions.length === 1
                    ? t("indoors.plan.countOne")
                    : t("indoors.plan.count", { count: group.actions.length })}
                </span>
              </div>

              <ul className="grid items-stretch gap-3 lg:grid-cols-2">
                {group.actions.map((action, index) => (
                  <IndoorActionCard key={action.id} action={action} position={offset + index} />
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      <p className="t-caption flex items-start gap-2 rounded-[var(--radius-sm)] border border-[var(--border-hairline)] bg-[var(--bg-sunken)] px-3 py-2 text-[var(--text-muted)]">
        <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.75} />
        {t("indoors.plan.limit")}
      </p>
    </section>
  );
}
