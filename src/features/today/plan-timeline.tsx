"use client";

import { Clock, Info } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import { scopeKeyFor } from "@/lib/provenance-copy";
import type { DataMode } from "@/contracts/air-quality";
import { Badge } from "@/components/ui/badge";
import type { LimitationCode } from "@/contracts/fixture";
import type { CurrentTodayView } from "@/domain/today";
import { classifyConcentration } from "@/domain/air-quality";
import type { HouseholdReason, PlanItem } from "@/domain/plan";
import { usePersonalisedPlan } from "@/features/household/use-personalised-plan";
import { usePlanLedger } from "@/features/plan/use-plan-ledger";
import { PlanCheckIn } from "@/features/plan/plan-check-in";
import { planItemId } from "@/domain/plan";
import { formatTime, formatWithUnit, type MessageKey } from "@/lib/i18n";

const BAND_KEY: Record<CurrentTodayView["band"]["nameKey"], MessageKey> = {
  good: "band.good",
  satisfactory: "band.satisfactory",
  moderate: "band.moderate",
  poor: "band.poor",
  veryPoor: "band.veryPoor",
  severe: "band.severe",
};

const PERIOD_KEY = {
  morning: "today.plan.period.morning",
  afternoon: "today.plan.period.afternoon",
  evening: "today.plan.period.evening",
} as const satisfies Record<PlanItem["period"], MessageKey>;

const REASON_KEY: Record<Exclude<HouseholdReason, null>, MessageKey> = {
  sensitive_member: "household.because.sensitive_member",
  indoor_combustion: "household.because.indoor_combustion",
  kitchen_exhaust: "household.because.kitchen_exhaust",
  purifier: "household.because.purifier",
};

const LIMITATION_KEY: Record<LimitationCode, MessageKey> = {
  regional_grid_not_station: "limitation.regional_grid_not_station",
  hourly_mean_hides_peaks: "limitation.hourly_mean_hides_peaks",
  forecast_uncertainty: "limitation.forecast_uncertainty",
  sample_not_current: "limitation.sample_not_current",
  cpcb_24h_reference_3h_forecast: "limitation.cpcb_24h_reference_3h_forecast",
  cpcb_24h_reference_hourly_model: "limitation.cpcb_24h_reference_hourly_model",
};

/**
 * Situation → Meaning → Choice → Consequence (docs/UX_FLOWS.md §4).
 *
 * Each tile carries its own evidence point and its own limitation, so a reader can
 * disagree with the action without discarding the whole plan.
 */
export function PlanTimeline({
  view,
  dataMode,
}: {
  view: CurrentTodayView;
  dataMode?: DataMode | undefined;
}) {
  const { t, locale } = useLocale();
  const { plan, personalised } = usePersonalisedPlan(view);
  const ledger = usePlanLedger(view.clock.effectiveAt);

  return (
    <section
      aria-labelledby="plan-heading"
      className="space-y-4"
      data-testid="plan-timeline"
      data-personalised={personalised ? "true" : "false"}
    >
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="plan-heading" className="t-h2 text-[var(--text-primary)]">
            {t("today.plan.title")}
          </h2>
          {personalised ? (
            <Badge tone="neutral" data-testid="plan-personalised-badge">
              {t("today.plan.forHousehold")}
            </Badge>
          ) : null}
        </div>
        <p className="t-sm max-w-[68ch] text-[var(--text-secondary)]">
          {personalised ? t("today.plan.subtitleHousehold") : t("today.plan.subtitle")}
        </p>
      </div>

      {plan.length === 0 ? (
        <div className="rounded-[var(--radius-lg)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-5">
          <p className="t-h3 text-[var(--text-primary)]">{t("today.plan.emptyTitle")}</p>
          <p className="t-sm mt-1 text-[var(--text-secondary)]">{t("today.plan.emptyBody")}</p>
        </div>
      ) : (
        <ol className="grid gap-3 lg:grid-cols-3">
          {plan.map((item) => {
            const band = classifyConcentration(view.pollutant, item.evidence.value);
            const actionKey = `today.plan.rule.${item.ruleId}.action` as MessageKey;
            const reasonKey = `today.plan.rule.${item.ruleId}.reason` as MessageKey;
            const scope = t(scopeKeyFor(dataMode));
            const time = formatTime(item.evidence.at, locale);
            const id = planItemId(item);

            return (
              <li
                key={id}
                className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--forest-100)] bg-[var(--forest-50)] p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="t-micro text-[var(--forest-700)]">
                    {t(PERIOD_KEY[item.period])}
                  </span>
                  <Badge tone={item.confidence === "medium" ? "measured" : "neutral"}>
                    {t(
                      item.confidence === "medium"
                        ? "today.plan.confidence.medium"
                        : "today.plan.confidence.low",
                    )}
                  </Badge>
                </div>

                <h3 className="t-h3 text-[var(--text-primary)] lg:min-h-[2.5em]">{t(actionKey)}</h3>
                <p className="t-sm text-[var(--text-secondary)]">
                  {t(reasonKey, {
                    time,
                    value: item.evidence.value,
                    scope,
                  })}
                </p>

                {item.householdReason ? (
                  <p
                    data-testid="plan-household-reason"
                    className="t-caption rounded-[var(--radius-sm)] border border-[var(--forest-100)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[var(--forest-700)]"
                  >
                    {t(REASON_KEY[item.householdReason])}
                  </p>
                ) : null}

                <div className="mt-auto space-y-2.5 border-t border-[var(--border-hairline)] pt-2.5">
                  <dl className="space-y-1.5">
                    <div className="flex items-start gap-2">
                      <dt className="t-caption shrink-0 text-[var(--text-muted)]">
                        {t("today.plan.label.evidence")}
                      </dt>
                      <dd className="t-caption text-[var(--text-secondary)]">
                        <Clock aria-hidden="true" className="mr-1 inline size-3 align-[-1px]" />
                        {time} · {formatWithUnit(item.evidence.value, item.evidence.unit, locale)} ·{" "}
                        {t(BAND_KEY[band.nameKey])}
                      </dd>
                    </div>
                    <div className="flex items-start gap-2">
                      <dt className="t-caption shrink-0 text-[var(--text-muted)]">
                        {t("today.plan.label.limit")}
                      </dt>
                      <dd className="t-caption text-[var(--text-muted)]">
                        <Info
                          aria-hidden="true"
                          className="mr-1 inline size-3 align-[-2px]"
                          strokeWidth={2}
                        />
                        {t(
                          LIMITATION_KEY[
                            item.limitationCodes[item.limitationCodes.length - 1] ??
                              "forecast_uncertainty"
                          ],
                        )}
                      </dd>
                    </div>
                  </dl>

                  <PlanCheckIn
                    itemId={id}
                    status={ledger.checkState(id)}
                    storageAvailable={ledger.storageAvailable}
                    onChange={(next) => ledger.setStatus(id, next)}
                  />
                </div>
              </li>
            );
          })}
        </ol>
      )}

      <p className="t-caption text-[var(--text-muted)]">{t("today.plan.confidenceNote")}</p>
      <p className="t-caption text-[var(--text-muted)]">{t("plan.check.note")}</p>
    </section>
  );
}
