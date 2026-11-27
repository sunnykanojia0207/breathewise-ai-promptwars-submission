"use client";

import { useMemo, useState } from "react";
import { Info } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import { useHousehold } from "@/components/providers/household-provider";
import { buildIndoorPlan } from "@/domain/indoor";
import type { IndoorHvac, IndoorInput, IndoorPlan } from "@/contracts/indoor";
import { IndoorNotice } from "@/features/indoors/indoor-notice";
import { IndoorContext } from "@/features/indoors/indoor-context";
import { IndoorCoach } from "@/features/indoors/indoor-coach";
import { IndoorHvacQuestion } from "@/features/indoors/indoor-hvac-question";
import { IndoorPlanView } from "@/features/indoors/indoor-plan";
import { PurifierSizing } from "@/features/indoors/purifier-sizing";
import { householdToIndoorInput } from "@/features/indoors/indoor-input";

type PlanState =
  { kind: "absent" } | { kind: "error" } | { kind: "ready"; plan: IndoorPlan; inputs: IndoorInput };

/**
 * Indoors — deterministic indoor guidance (Phase 3.1-b, ADR-028).
 *
 * Order follows the questions a reader asks: what this page can't do → what it is
 * built from → the one thing it needs to know → the steps → an optional calculator.
 *
 * The screen holds exactly one fact of its own, the HVAC eligibility answer, and it
 * holds it in React state for the length of the visit. It never writes a storage
 * key, never calls an API and never re-derives an action: `buildIndoorPlan` is the
 * only thing that decides which steps appear, in which order, with which
 * explanation.
 */
export function IndoorsScreen() {
  const { t } = useLocale();
  const { status, household } = useHousehold();
  const [hvac, setHvac] = useState<IndoorHvac | null>(null);

  const planState = useMemo<PlanState>(() => {
    if (!household) return { kind: "absent" };
    try {
      // The same object feeds the plan and the coach's request: the coach may only
      // send the inputs the screen already used, never the plan it derived.
      const inputs = householdToIndoorInput(household, hvac);
      return { kind: "ready", plan: buildIndoorPlan(inputs), inputs };
    } catch {
      // A stored record that fails validation must not become a guessed plan.
      return { kind: "error" };
    }
  }, [household, hvac]);

  return (
    <div
      className="space-y-6 sm:space-y-8"
      data-testid="indoors-screen"
      data-hvac={hvac ?? "unanswered"}
      data-plan={planState.kind}
    >
      <IndoorNotice />
      <IndoorContext />
      <IndoorHvacQuestion value={hvac} onChange={setHvac} />

      {status === "loading" ? (
        <div aria-hidden="true" className="min-h-[260px] rounded-[var(--radius-lg)]" />
      ) : planState.kind === "ready" ? (
        <>
          <IndoorPlanView plan={planState.plan} personalised />
          <IndoorCoach plan={planState.plan} inputs={planState.inputs} />
        </>
      ) : (
        <section
          aria-labelledby="indoors-plan-absent-heading"
          data-testid="indoor-plan-absent"
          data-error={planState.kind === "error" ? "true" : "false"}
          className="rounded-[var(--radius-lg)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 sm:p-6"
        >
          <h2
            id="indoors-plan-absent-heading"
            className="t-h3 flex items-center gap-2 text-[var(--text-primary)]"
          >
            <Info
              aria-hidden="true"
              className="size-4 text-[var(--forest-500)]"
              strokeWidth={1.75}
            />
            {planState.kind === "error"
              ? t("indoors.plan.errorTitle")
              : t("indoors.plan.absentTitle")}
          </h2>
          <p className="t-sm mt-1.5 max-w-[68ch] text-[var(--text-secondary)]">
            {planState.kind === "error"
              ? t("indoors.plan.errorBody")
              : t("indoors.plan.absentBody")}
          </p>
        </section>
      )}

      <PurifierSizing />
    </div>
  );
}
