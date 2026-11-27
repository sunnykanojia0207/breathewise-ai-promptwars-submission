"use client";

import { useMemo } from "react";
import { useHousehold } from "@/components/providers/household-provider";
import { toPlanHouseholdContext } from "@/domain/household";
import { derivePlan, type PlanItem } from "@/domain/plan";
import type { CurrentTodayView } from "@/domain/today";

/**
 * The one place the client re-derives a plan from a household answer.
 *
 * Inputs are the server's own forecast points and unit — no number is recomputed —
 * and the rule function is the pure domain function the server uses. When there is
 * no household answer (or storage has not been read yet) the server plan is used
 * unchanged, so the server render and the first client render agree.
 */
export function usePersonalisedPlan(view: CurrentTodayView): {
  plan: PlanItem[];
  personalised: boolean;
} {
  const { status, household, profile } = useHousehold();

  const context = useMemo(
    () => (status === "ready" ? toPlanHouseholdContext(household, profile) : null),
    [status, household, profile],
  );

  const plan = useMemo(() => {
    if (!context) return view.plan;
    return derivePlan({
      forecast: view.forecast.points,
      unit: view.forecast.unit,
      isSynthetic: view.demoProvenance === "synthetic",
      household: context,
    });
  }, [context, view.plan, view.forecast, view.demoProvenance]);

  return { plan, personalised: context !== null };
}
