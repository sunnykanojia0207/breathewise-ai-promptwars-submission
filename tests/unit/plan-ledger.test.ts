import { describe, expect, it } from "vitest";
import type { PlanLedgerEntry } from "@/contracts/plan-ledger";
import {
  PLAN_LEDGER_FUTURE_TOLERANCE_MS,
  PLAN_LEDGER_TTL_MS,
  applyCheck,
  buildLedger,
  compareDateKeys,
  currentEntries,
  indiaDateKey,
  isEntryCurrent,
  isLedgerKeyDate,
  isPlanItemStatus,
  statusOf,
  statusesAt,
} from "@/domain/plan-ledger";

const NOW = "2026-11-20T04:00:00.000Z";

function at(offsetMs: number): string {
  return new Date(Date.parse(NOW) + offsetMs).toISOString();
}

const HOUR = 60 * 60 * 1000;

function entry(overrides: Partial<PlanLedgerEntry> = {}): PlanLedgerEntry {
  return {
    itemId: "afternoon:ventilate_before_peak",
    status: "done",
    updatedAt: NOW,
    ...overrides,
  };
}

describe("plan ledger dates in Asia/Kolkata", () => {
  it("rolls over at India-local midnight, not UTC midnight", () => {
    expect(indiaDateKey("2026-11-20T18:29:59.999Z")).toBe("2026-11-20"); // 23:59:59 IST
    expect(indiaDateKey("2026-11-20T18:30:00.000Z")).toBe("2026-11-21"); // 00:00 IST
    expect(indiaDateKey("2026-11-21T00:00:00.000Z")).toBe("2026-11-21"); // 05:30 IST
  });

  it("never slices a UTC ISO string for the date key", () => {
    const instant = "2026-11-20T20:00:00.000Z";
    expect(instant.slice(0, 10)).toBe("2026-11-20");
    expect(indiaDateKey(instant)).toBe("2026-11-21");
  });

  it("has no daylight saving shift", () => {
    expect(indiaDateKey("2026-01-15T18:30:00.000Z")).toBe("2026-01-16");
    expect(indiaDateKey("2026-07-15T18:30:00.000Z")).toBe("2026-07-16");
  });

  it("returns null for an unusable instant", () => {
    expect(indiaDateKey("not a date")).toBeNull();
    expect(indiaDateKey(new Date(Number.NaN))).toBeNull();
  });

  it("compares days as calendar strings", () => {
    expect(compareDateKeys("2026-11-20", "2026-11-21")).toBe(-1);
    expect(compareDateKeys("2026-11-21", "2026-11-20")).toBe(1);
    expect(compareDateKeys("2026-11-20", "2026-11-20")).toBe(0);
    expect(isLedgerKeyDate("2026-11-20")).toBe(true);
    expect(isLedgerKeyDate("2026-11-20-extra")).toBe(false);
  });
});

describe("plan ledger retention", () => {
  it("retains a check-in for just under 12 hours", () => {
    expect(
      isEntryCurrent(entry({ updatedAt: at(-(PLAN_LEDGER_TTL_MS - 1)) }), Date.parse(NOW)),
    ).toBe(true);
  });

  it("expires a check-in exactly at the 12 hour boundary", () => {
    expect(isEntryCurrent(entry({ updatedAt: at(-PLAN_LEDGER_TTL_MS) }), Date.parse(NOW))).toBe(
      false,
    );
    expect(
      isEntryCurrent(entry({ updatedAt: at(-PLAN_LEDGER_TTL_MS - HOUR) }), Date.parse(NOW)),
    ).toBe(false);
  });

  it("tolerates a small clock skew but not an unusable future stamp", () => {
    expect(
      isEntryCurrent(
        entry({ updatedAt: at(PLAN_LEDGER_FUTURE_TOLERANCE_MS - 1) }),
        Date.parse(NOW),
      ),
    ).toBe(true);
    expect(
      isEntryCurrent(
        entry({ updatedAt: at(PLAN_LEDGER_FUTURE_TOLERANCE_MS + 1) }),
        Date.parse(NOW),
      ),
    ).toBe(false);
    expect(isEntryCurrent(entry({ updatedAt: "not a date" }), Date.parse(NOW))).toBe(false);
  });

  it("does not extend a status by reading it", () => {
    const records = [entry({ updatedAt: at(-11 * HOUR) })];
    expect(statusesAt(records, Date.parse(NOW))).toMatchObject({
      "afternoon:ventilate_before_peak": "done",
    });
    // Reading again at 12 h + 1 min yields pending, and the stored stamp never moved.
    expect(statusesAt(records, Date.parse(NOW) + HOUR + 60_000)).toEqual({});
    expect(records[0]?.updatedAt).toBe(at(-11 * HOUR));
  });

  it("refreshes the window only when the reader updates the status", () => {
    const refreshed = applyCheck([entry({ updatedAt: at(-11 * HOUR) })], {
      itemId: "afternoon:ventilate_before_peak",
      status: "not-done",
      at: NOW,
    });
    expect(refreshed).toHaveLength(1);
    expect(refreshed[0]?.updatedAt).toBe(NOW);
    expect(refreshed[0]?.status).toBe("not-done");
  });

  it("removes one entry without touching its neighbours", () => {
    const entries = [
      entry({ itemId: "morning:shift_outdoor_to_cleanest_window" }),
      entry({ itemId: "afternoon:ventilate_before_peak" }),
    ];
    const next = applyCheck(entries, {
      itemId: "afternoon:ventilate_before_peak",
      status: "pending",
      at: NOW,
    });
    expect(next.map((item) => item.itemId)).toEqual(["morning:shift_outdoor_to_cleanest_window"]);
  });

  it("writes no record when nothing is left to say", () => {
    expect(buildLedger("2026-11-20", [])).toBeNull();
    expect(buildLedger("2026-11-20", [entry()])?.entries).toHaveLength(1);
  });

  it("drops duplicates and keeps the newest write", () => {
    const duplicates = [
      entry({ status: "done", updatedAt: at(-2 * HOUR) }),
      entry({ status: "not-done", updatedAt: at(-1 * HOUR) }),
    ];
    expect(statusesAt(duplicates, Date.parse(NOW))).toMatchObject({
      "afternoon:ventilate_before_peak": "not-done",
    });
    expect(currentEntries(duplicates, Date.parse(NOW))).toHaveLength(1);
  });

  it("treats an unknown identifier as unusable at the domain edge", () => {
    const bogus = [{ ...entry(), itemId: "noon:do_something" } as unknown as PlanLedgerEntry];
    expect(statusesAt(bogus, Date.parse(NOW))).toEqual({});
  });

  it("defaults to pending and validates statuses without coercing", () => {
    expect(statusOf({}, "afternoon:ventilate_before_peak")).toBe("pending");
    expect(
      statusOf({ "afternoon:ventilate_before_peak": "done" }, "afternoon:ventilate_before_peak"),
    ).toBe("done");
    expect(isPlanItemStatus("done")).toBe(true);
    expect(isPlanItemStatus("not-done")).toBe(true);
    expect(isPlanItemStatus("pending")).toBe(false);
  });
});
