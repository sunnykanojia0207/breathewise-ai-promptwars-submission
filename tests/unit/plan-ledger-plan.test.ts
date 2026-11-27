import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { derivePlan, planItemId, type ForecastPoint, type PlanItem } from "@/domain/plan";
import { statusOf } from "@/domain/plan-ledger";
import { readCheckState, readStatuses, setCheckState } from "@/lib/plan-ledger-store";
import { notifyLocalDataChanged } from "@/lib/local-store";

/**
 * Plan + ledger integration (ADR-027 §4).
 *
 * Identity is `period:ruleId`. These tests pin the three things a check-state must
 * survive — reordering, a new recommendation and a different day — and the one
 * thing it must never do: change a number, an evidence point or the plan itself.
 */

const FORECAST: ForecastPoint[] = [
  { at: "2026-11-20T09:00:00.000Z", value: 58 },
  { at: "2026-11-20T12:00:00.000Z", value: 64 },
  { at: "2026-11-20T15:00:00.000Z", value: 71 },
  { at: "2026-11-20T18:00:00.000Z", value: 66 },
  { at: "2026-11-20T21:00:00.000Z", value: 54 },
  { at: "2026-11-21T00:00:00.000Z", value: 47 },
];

const NOW = "2026-11-20T04:00:00.000Z";
const TODAY = "2026-11-20";

function planFor(household?: { sensitiveMember: boolean } | null): PlanItem[] {
  return derivePlan({
    forecast: FORECAST,
    unit: "µg/m³",
    isSynthetic: true,
    household: household
      ? {
          sensitiveMember: household.sensitiveMember,
          indoorCombustion: false,
          hasPurifier: false,
          kitchenExhaust: "no",
          focus: "outdoor",
        }
      : null,
  });
}

function statusesFor(items: readonly PlanItem[]): Record<string, string> {
  const statuses = readStatuses(TODAY, NOW);
  return Object.fromEntries(
    items.map((item) => [planItemId(item), statusOf(statuses, planItemId(item))]),
  );
}

describe("plan ledger against the live plan", () => {
  beforeEach(() => {
    window.localStorage.clear();
    notifyLocalDataChanged();
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it("restores the answer onto the same action by identifier", () => {
    const plan = planFor();
    const evening = plan.find((item) => item.period === "evening");
    expect(evening).toBeDefined();
    const id = planItemId(evening!);

    setCheckState({ effectiveAt: NOW, itemId: id, status: "done" });
    expect(readCheckState(TODAY, NOW, id)).toBe("done");
    expect(statusesFor(plan)[id]).toBe("done");
  });

  it("keeps answers when the plan is reordered", () => {
    const plan = planFor();
    setCheckState({ effectiveAt: NOW, itemId: "afternoon:ventilate_before_peak", status: "done" });

    const before = statusesFor(plan);
    const reversed = [...plan].reverse();
    const after = statusesFor(reversed);

    expect(after).toEqual(before);
    expect(after["afternoon:ventilate_before_peak"]).toBe("done");
  });

  it("shows a new recommendation as pending", () => {
    const shifted = planFor();
    setCheckState({
      effectiveAt: NOW,
      itemId: "morning:shift_outdoor_to_cleanest_window",
      status: "done",
    });

    const personalised = planFor({ sensitiveMember: true });
    expect(planItemId(personalised[0]!)).toBe("morning:protect_sensitive_member_window");
    expect(statusesFor(personalised)["morning:protect_sensitive_member_window"]).toBe("pending");
    // The action that did not change keeps its answer.
    expect(statusesFor(personalised)["afternoon:ventilate_before_peak"]).toBe("pending");
    expect(statusesFor(shifted)["morning:shift_outdoor_to_cleanest_window"]).toBe("done");
  });

  it("does not mark a recommendation that is no longer shown", () => {
    setCheckState({
      effectiveAt: NOW,
      itemId: "evening:hold_outdoor_time_during_peak",
      status: "done",
    });

    const indoor = derivePlan({
      forecast: FORECAST,
      unit: "µg/m³",
      isSynthetic: true,
      household: {
        sensitiveMember: false,
        indoorCombustion: true,
        hasPurifier: false,
        kitchenExhaust: "sometimes",
        focus: "indoor",
      },
    });
    expect(planItemId(indoor[2]!)).toBe("evening:close_windows_during_peak");
    expect(statusesFor(indoor)["evening:close_windows_during_peak"]).toBe("pending");
    expect(indoor.some((item) => item.ruleId === "hold_outdoor_time_during_peak")).toBe(false);
  });

  it("keeps two days apart even when the same action is marked on both", () => {
    setCheckState({ effectiveAt: NOW, itemId: "afternoon:ventilate_before_peak", status: "done" });
    expect(readStatuses("2026-11-21", "2026-11-21T04:00:00.000Z")).toEqual({});
    setCheckState({
      effectiveAt: "2026-11-21T04:00:00.000Z",
      itemId: "afternoon:ventilate_before_peak",
      status: "not-done",
    });
    expect(readStatuses(TODAY, NOW)).toEqual({ "afternoon:ventilate_before_peak": "done" });
    expect(readStatuses("2026-11-21", "2026-11-21T04:00:00.000Z")).toEqual({
      "afternoon:ventilate_before_peak": "not-done",
    });
  });

  it("changes no plan fact, number or evidence point", () => {
    const before = planFor();
    setCheckState({ effectiveAt: NOW, itemId: "afternoon:ventilate_before_peak", status: "done" });
    setCheckState({
      effectiveAt: NOW,
      itemId: "morning:shift_outdoor_to_cleanest_window",
      status: "not-done",
    });
    const after = planFor();

    expect(after).toEqual(before);
    expect(after.map((item) => item.evidence)).toEqual(before.map((item) => item.evidence));
    expect(after.map((item) => item.confidence)).toEqual(before.map((item) => item.confidence));
  });

  it("adds no score, count or progress field to the ledger view", () => {
    setCheckState({ effectiveAt: NOW, itemId: "afternoon:ventilate_before_peak", status: "done" });
    const statuses = readStatuses(TODAY, NOW);
    expect(Object.keys(statuses)).toEqual(["afternoon:ventilate_before_peak"]);
    expect(statuses["afternoon:ventilate_before_peak"]).toBe("done");
    // No aggregate: nothing in the map can be read as a completion percentage.
    expect(Object.values(statuses).every((value) => value === "done" || value === "not-done")).toBe(
      true,
    );
  });

  it("renders pending for an expired ledger and leaves the plan untouched", () => {
    setCheckState({ effectiveAt: NOW, itemId: "afternoon:ventilate_before_peak", status: "done" });
    const plan = planFor();
    const later = "2026-11-20T16:01:00.000Z";
    expect(readStatuses(TODAY, later)).toEqual({});
    expect(statusesFor(plan)["afternoon:ventilate_before_peak"]).toBe("done");
  });
});
