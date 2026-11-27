import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearAllLocalData } from "@/lib/household-store";
import { notifyLocalDataChanged } from "@/lib/local-store";
import {
  PLAN_LEDGER_PREFIX,
  getPlanLedgerSnapshot,
  planLedgerKey,
  pruneLedgers,
  readCheckState,
  readStatuses,
  setCheckState,
  subscribeToPlanLedger,
} from "@/lib/plan-ledger-store";

const NOW = "2026-11-20T04:00:00.000Z"; // 09:30 IST
const TODAY = "2026-11-20";
const HOUR = 60 * 60 * 1000;

function iso(offsetMs: number): string {
  return new Date(Date.parse(NOW) + offsetMs).toISOString();
}

function keyForToday(): string {
  return planLedgerKey(TODAY);
}

function stored() {
  const raw = window.localStorage.getItem(keyForToday());
  return raw === null ? null : JSON.parse(raw);
}

function seedRecord(value: unknown, dateKey = TODAY) {
  window.localStorage.setItem(
    planLedgerKey(dateKey),
    typeof value === "string" ? value : JSON.stringify(value),
  );
  notifyLocalDataChanged();
}

describe("plan ledger storage", () => {
  beforeEach(() => {
    window.localStorage.clear();
    notifyLocalDataChanged();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    notifyLocalDataChanged();
  });

  it("stores a versioned record under bw.v1.plan.<date>", () => {
    expect(
      setCheckState({ effectiveAt: NOW, itemId: "afternoon:ventilate_before_peak", status: "done" })
        .ok,
    ).toBe(true);
    expect(keyForToday()).toBe("bw.v1.plan.2026-11-20");
    expect(stored()).toMatchObject({ v: 1, date: TODAY, timeZone: "Asia/Kolkata" });
    expect(stored().entries).toEqual([
      { itemId: "afternoon:ventilate_before_peak", status: "done", updatedAt: NOW },
    ]);
  });

  it("restores done and not-done after a reload", () => {
    setCheckState({ effectiveAt: NOW, itemId: "afternoon:ventilate_before_peak", status: "done" });
    setCheckState({
      effectiveAt: NOW,
      itemId: "evening:hold_outdoor_time_during_peak",
      status: "not-done",
    });
    expect(readStatuses(TODAY, NOW)).toEqual({
      "afternoon:ventilate_before_peak": "done",
      "evening:hold_outdoor_time_during_peak": "not-done",
    });
  });

  it("changes an answer and refreshes the stamp", () => {
    setCheckState({
      effectiveAt: iso(-2 * HOUR),
      itemId: "afternoon:ventilate_before_peak",
      status: "done",
    });
    setCheckState({
      effectiveAt: NOW,
      itemId: "afternoon:ventilate_before_peak",
      status: "not-done",
    });
    expect(readCheckState(TODAY, NOW, "afternoon:ventilate_before_peak")).toBe("not-done");
    expect(stored().updatedAt).toBeUndefined();
    expect(stored().entries[0].updatedAt).toBe(NOW);
  });

  it("resets to pending and deletes the record when it empties", () => {
    setCheckState({ effectiveAt: NOW, itemId: "afternoon:ventilate_before_peak", status: "done" });
    setCheckState({
      effectiveAt: NOW,
      itemId: "afternoon:ventilate_before_peak",
      status: "pending",
    });
    expect(readCheckState(TODAY, NOW, "afternoon:ventilate_before_peak")).toBe("pending");
    expect(window.localStorage.getItem(keyForToday())).toBeNull();
  });

  it("removes a corrupt record instead of throwing", () => {
    seedRecord("{not json");
    expect(readStatuses(TODAY, NOW)).toEqual({});
    expect(window.localStorage.getItem(keyForToday())).toBeNull();
  });

  it("removes a record from another version or another day", () => {
    seedRecord({ v: 2, date: TODAY, timeZone: "Asia/Kolkata", entries: [] });
    expect(readStatuses(TODAY, NOW)).toEqual({});
    expect(window.localStorage.getItem(keyForToday())).toBeNull();

    seedRecord(
      {
        v: 1,
        date: "2026-11-19",
        timeZone: "Asia/Kolkata",
        entries: [{ itemId: "afternoon:ventilate_before_peak", status: "done", updatedAt: NOW }],
      },
      TODAY,
    );
    expect(readStatuses(TODAY, NOW)).toEqual({});
    expect(window.localStorage.getItem(keyForToday())).toBeNull();
  });

  it("drops one unknown identifier and keeps the rest of the day", () => {
    seedRecord({
      v: 1,
      date: TODAY,
      timeZone: "Asia/Kolkata",
      entries: [
        { itemId: "noon:do_something", status: "done", updatedAt: NOW },
        { itemId: "afternoon:ventilate_before_peak", status: "done", updatedAt: NOW },
      ],
    });
    expect(readStatuses(TODAY, NOW)).toEqual({ "afternoon:ventilate_before_peak": "done" });
  });

  it("expires a 12 hour old status on read but keeps the raw record", () => {
    // 18:30 IST, so a check-in 12 h + 1 min old is still the same India day.
    const evening = "2026-11-20T13:00:00.000Z";
    setCheckState({
      effectiveAt: "2026-11-20T00:59:00.000Z",
      itemId: "afternoon:ventilate_before_peak",
      status: "done",
    });
    expect(readStatuses(TODAY, evening)).toEqual({});
    expect(stored().entries).toHaveLength(1);
    // Ten minutes earlier the same record is still inside the window.
    expect(readStatuses(TODAY, "2026-11-20T12:58:00.000Z")).toEqual({
      "afternoon:ventilate_before_peak": "done",
    });
  });

  it("never applies another day's record", () => {
    seedRecord(
      {
        v: 1,
        date: "2026-11-19",
        timeZone: "Asia/Kolkata",
        entries: [{ itemId: "afternoon:ventilate_before_peak", status: "done", updatedAt: NOW }],
      },
      "2026-11-19",
    );
    expect(readStatuses(TODAY, NOW)).toEqual({});
    expect(window.localStorage.getItem("bw.v1.plan.2026-11-19")).not.toBeNull();
  });

  it("keeps a previous day's live entry, prunes expired entries and empty records", () => {
    window.localStorage.setItem("someone-else.key", "keep me");
    seedRecord(
      {
        v: 1,
        date: "2026-11-18",
        timeZone: "Asia/Kolkata",
        entries: [{ itemId: "afternoon:ventilate_before_peak", status: "done", updatedAt: NOW }],
      },
      "2026-11-18",
    );
    seedRecord({
      v: 1,
      date: TODAY,
      timeZone: "Asia/Kolkata",
      entries: [
        { itemId: "afternoon:ventilate_before_peak", status: "done", updatedAt: iso(-13 * HOUR) },
        { itemId: "evening:close_windows_during_peak", status: "done", updatedAt: NOW },
      ],
    });
    window.localStorage.setItem(PLAN_LEDGER_PREFIX + "not-a-date", "{}");

    const removed = pruneLedgers(NOW);

    // The date a record belongs to is not a deletion rule: only the 12 h window is.
    expect(removed).not.toContain("bw.v1.plan.2026-11-18");
    expect(window.localStorage.getItem("bw.v1.plan.2026-11-18")).not.toBeNull();
    expect(removed).toContain(PLAN_LEDGER_PREFIX + "not-a-date");
    expect(window.localStorage.getItem("someone-else.key")).toBe("keep me");
    expect(stored().entries).toEqual([
      { itemId: "evening:close_windows_during_peak", status: "done", updatedAt: NOW },
    ]);
  });

  it("prunes an empty record away", () => {
    seedRecord({ v: 1, date: TODAY, timeZone: "Asia/Kolkata", entries: [] });
    expect(pruneLedgers(NOW)).toContain(keyForToday());
    expect(window.localStorage.getItem(keyForToday())).toBeNull();
  });

  it("does nothing without a usable clock", () => {
    seedRecord({ v: 1, date: TODAY, timeZone: "Asia/Kolkata", entries: [] });
    expect(pruneLedgers("not a date")).toEqual([]);
    expect(readStatuses(TODAY, "not a date")).toEqual({});
    expect(
      setCheckState({
        effectiveAt: "not a date",
        itemId: "afternoon:ventilate_before_peak",
        status: "done",
      }),
    ).toEqual({ ok: false, reason: "unavailable" });
  });

  it("reports a quota failure instead of throwing", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("quota", "QuotaExceededError");
    });
    expect(
      setCheckState({
        effectiveAt: NOW,
        itemId: "afternoon:ventilate_before_peak",
        status: "done",
      }),
    ).toEqual({ ok: false, reason: "quota" });
  });

  it("keeps working when localStorage itself throws (private mode)", () => {
    const descriptor = Object.getOwnPropertyDescriptor(window, "localStorage");
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() {
        throw new DOMException("denied", "SecurityError");
      },
    });

    expect(readStatuses(TODAY, NOW)).toEqual({});
    expect(
      setCheckState({
        effectiveAt: NOW,
        itemId: "afternoon:ventilate_before_peak",
        status: "done",
      }),
    ).toEqual({ ok: false, reason: "unavailable" });
    expect(getPlanLedgerSnapshot(NOW).storageAvailable).toBe(false);

    if (descriptor) Object.defineProperty(window, "localStorage", descriptor);
  });

  it("caches the snapshot per effective time and invalidates on change", () => {
    const first = getPlanLedgerSnapshot(NOW);
    expect(getPlanLedgerSnapshot(NOW)).toBe(first);

    setCheckState({ effectiveAt: NOW, itemId: "afternoon:ventilate_before_peak", status: "done" });
    const second = getPlanLedgerSnapshot(NOW);
    expect(second).not.toBe(first);
    expect(second.statuses).toEqual({ "afternoon:ventilate_before_peak": "done" });
    expect(second.dateKey).toBe(TODAY);

    // A different instant is a different snapshot, so the day cannot drift.
    const later = getPlanLedgerSnapshot(iso(24 * HOUR));
    expect(later.dateKey).toBe("2026-11-21");
    expect(later.statuses).toEqual({});
  });

  it("notifies this tab on a write and stops after unsubscribe", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeToPlanLedger(listener);
    setCheckState({ effectiveAt: NOW, itemId: "afternoon:ventilate_before_peak", status: "done" });
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    setCheckState({
      effectiveAt: NOW,
      itemId: "afternoon:ventilate_before_peak",
      status: "not-done",
    });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("picks up another tab's write through the storage event", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeToPlanLedger(listener);

    window.localStorage.setItem(
      keyForToday(),
      JSON.stringify({
        v: 1,
        date: TODAY,
        timeZone: "Asia/Kolkata",
        entries: [{ itemId: "afternoon:ventilate_before_peak", status: "done", updatedAt: NOW }],
      }),
    );
    window.dispatchEvent(new StorageEvent("storage", { key: keyForToday() }));

    expect(listener).toHaveBeenCalled();
    expect(getPlanLedgerSnapshot(NOW).statuses).toEqual({
      "afternoon:ventilate_before_peak": "done",
    });
    unsubscribe();
  });

  it("ignores a foreign storage event", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeToPlanLedger(listener);
    window.dispatchEvent(new StorageEvent("storage", { key: "someone-else.key" }));
    expect(listener).not.toHaveBeenCalled();
    unsubscribe();
  });

  it("clears every plan record with the existing clear-data action", () => {
    setCheckState({ effectiveAt: NOW, itemId: "afternoon:ventilate_before_peak", status: "done" });
    seedRecord(
      {
        v: 1,
        date: "2026-11-19",
        timeZone: "Asia/Kolkata",
        entries: [
          { itemId: "morning:shift_outdoor_to_cleanest_window", status: "done", updatedAt: NOW },
        ],
      },
      "2026-11-19",
    );
    window.localStorage.setItem("bw.v1.household", "{}");
    window.localStorage.setItem("someone-else.key", "keep me");

    const result = clearAllLocalData();

    expect(result.ok).toBe(true);
    expect(result.removed).toContain(keyForToday());
    expect(result.removed).toContain("bw.v1.plan.2026-11-19");
    expect(result.removed).toContain("bw.v1.household");
    expect(window.localStorage.getItem("someone-else.key")).toBe("keep me");
    expect(readStatuses(TODAY, NOW)).toEqual({});
    expect(getPlanLedgerSnapshot(NOW).statuses).toEqual({});
  });

  it("round-trips a reset across a reload", () => {
    setCheckState({ effectiveAt: NOW, itemId: "afternoon:ventilate_before_peak", status: "done" });
    notifyLocalDataChanged();
    expect(getPlanLedgerSnapshot(NOW).statuses).toEqual({
      "afternoon:ventilate_before_peak": "done",
    });
    setCheckState({
      effectiveAt: NOW,
      itemId: "afternoon:ventilate_before_peak",
      status: "pending",
    });
    notifyLocalDataChanged();
    expect(getPlanLedgerSnapshot(NOW).statuses).toEqual({});
  });
});
