import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearAllLocalData } from "@/lib/household-store";
import { notifyLocalDataChanged } from "@/lib/local-store";
import {
  getPlanLedgerSnapshot,
  planLedgerKey,
  pruneLedgers,
  readStatuses,
  setCheckState,
  subscribeToPlanLedger,
} from "@/lib/plan-ledger-store";

/**
 * Phase 2.4 retention correction (ADR-027 §2, regression for the fix).
 *
 * The bug: load-time pruning deleted every ledger whose date was not today, so a
 * check-in made at 20:00 vanished at midnight instead of expiring 12 h later at
 * 08:00. The rule is now the same for every record, whatever day it belongs to:
 * an entry lives exactly 12 h from its own `updatedAt`, and a record lives only
 * as long as it still holds such an entry.
 *
 * All instants are UTC here and described in Asia/Kolkata, because that is where
 * the mistake would show up: 20:00 IST is 14:30Z, and the next day starts at
 * 18:30Z — not at 00:00Z.
 */

// 2026-11-20 20:00 IST — the moment the reader marks the morning action done.
const MARKED_AT = "2026-11-20T14:30:00.000Z";
const MARKED_DAY_KEY = planLedgerKey("2026-11-20");

// 2026-11-21 07:00 IST — 11 h later, the next India-local day. Still inside the window.
const NEXT_DAY_0700 = "2026-11-21T01:30:00.000Z";
// 2026-11-21 08:00 IST — exactly 12 h later. The window has closed.
const NEXT_DAY_0800 = "2026-11-21T02:30:00.000Z";

const MORNING = "morning:shift_outdoor_to_cleanest_window";
const AFTERNOON = "afternoon:ventilate_before_peak";
const EVENING = "evening:hold_outdoor_time_during_peak";

function read(key: string): unknown {
  const raw = window.localStorage.getItem(key);
  return raw === null ? null : JSON.parse(raw);
}

function entriesAt(key: string): { itemId: string; status: string; updatedAt: string }[] {
  const record = read(key) as { entries?: { itemId: string; status: string; updatedAt: string }[] };
  return record?.entries ?? [];
}

describe("plan ledger retention across the midnight boundary", () => {
  beforeEach(() => {
    window.localStorage.clear();
    notifyLocalDataChanged();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    notifyLocalDataChanged();
  });

  it("keeps a 20:00 IST check-in on the next day at 07:00 IST but does not apply it", () => {
    setCheckState({ effectiveAt: MARKED_AT, itemId: MORNING, status: "done" });
    expect(window.localStorage.getItem(MARKED_DAY_KEY)).not.toBeNull();

    const removed = pruneLedgers(NEXT_DAY_0700);

    // Retained: 11 h old, so the window is still open.
    expect(removed).toEqual([]);
    expect(entriesAt(MARKED_DAY_KEY)).toEqual([
      { itemId: MORNING, status: "done", updatedAt: MARKED_AT },
    ]);

    // Not applied to the new day's plan: reads are scoped to the current date.
    expect(readStatuses("2026-11-21", NEXT_DAY_0700)).toEqual({});
    expect(getPlanLedgerSnapshot(NEXT_DAY_0700)).toEqual({
      dateKey: "2026-11-21",
      statuses: {},
      storageAvailable: true,
    });
  });

  it("removes the entry once the 12 h boundary is reached at 08:00 IST", () => {
    setCheckState({ effectiveAt: MARKED_AT, itemId: MORNING, status: "done" });

    expect(pruneLedgers(NEXT_DAY_0700)).toEqual([]);
    const removed = pruneLedgers(NEXT_DAY_0800);

    expect(removed).toEqual([MARKED_DAY_KEY]);
    expect(window.localStorage.getItem(MARKED_DAY_KEY)).toBeNull();
  });

  it("starts a new day's action pending even while the old record is retained", () => {
    setCheckState({ effectiveAt: MARKED_AT, itemId: MORNING, status: "done" });
    pruneLedgers(NEXT_DAY_0700);

    // Same action identity, new day: nothing carries over.
    expect(readStatuses("2026-11-21", NEXT_DAY_0700)[MORNING]).toBeUndefined();
    expect(readStatuses("2026-11-21", NEXT_DAY_0700)).toEqual({});

    // Marking it on the new day writes a second record, leaving the old one intact.
    setCheckState({ effectiveAt: NEXT_DAY_0700, itemId: MORNING, status: "not-done" });
    expect(readStatuses("2026-11-21", NEXT_DAY_0700)).toEqual({ [MORNING]: "not-done" });
    expect(entriesAt(MARKED_DAY_KEY)).toEqual([
      { itemId: MORNING, status: "done", updatedAt: MARKED_AT },
    ]);
    expect(window.localStorage.getItem(planLedgerKey("2026-11-21"))).not.toBeNull();
  });

  it("never leaks a previous day's record into the new day's plan", () => {
    setCheckState({ effectiveAt: MARKED_AT, itemId: AFTERNOON, status: "done" });
    setCheckState({ effectiveAt: MARKED_AT, itemId: EVENING, status: "not-done" });
    pruneLedgers(NEXT_DAY_0700);

    const today = getPlanLedgerSnapshot(NEXT_DAY_0700);
    expect(today.dateKey).toBe("2026-11-21");
    expect(today.statuses).toEqual({});
    expect(Object.keys(today.statuses)).toEqual([]);
  });

  it("expires multiple entries in one previous-day record independently", () => {
    // Two answers in the evening, plus one later that same India day.
    setCheckState({ effectiveAt: MARKED_AT, itemId: MORNING, status: "done" });
    setCheckState({ effectiveAt: MARKED_AT, itemId: EVENING, status: "not-done" });

    // A later, still-valid entry added to the same day later that evening.
    const laterSameDay = "2026-11-20T16:00:00.000Z"; // 21:30 IST
    setCheckState({ effectiveAt: laterSameDay, itemId: AFTERNOON, status: "done" });

    // 06:00 IST next day: the first two are 10 h old, the third is 8.5 h old.
    const at0600 = "2026-11-21T00:30:00.000Z";
    expect(pruneLedgers(at0600)).toEqual([]);
    expect(entriesAt(MARKED_DAY_KEY)).toHaveLength(3);

    // 08:00 IST: the 20:00 entries are exactly 12 h old and go; the 21:30 entry stays.
    const removed = pruneLedgers(NEXT_DAY_0800);
    expect(removed).toEqual([]);
    expect(entriesAt(MARKED_DAY_KEY)).toEqual([
      { itemId: AFTERNOON, status: "done", updatedAt: laterSameDay },
    ]);

    // 09:30 IST: the last entry reaches 12 h and the record is deleted.
    expect(pruneLedgers("2026-11-21T04:00:00.000Z")).toEqual([MARKED_DAY_KEY]);
    expect(window.localStorage.getItem(MARKED_DAY_KEY)).toBeNull();
  });

  it("removes a malformed, unsupported or badly dated record", () => {
    window.localStorage.setItem(planLedgerKey("2026-11-19"), "{not json");
    window.localStorage.setItem(
      planLedgerKey("2026-11-18"),
      JSON.stringify({ v: 2, date: "2026-11-18", timeZone: "Asia/Kolkata", entries: [] }),
    );
    window.localStorage.setItem(
      planLedgerKey("2026-11-17"),
      JSON.stringify({
        v: 1,
        date: "2026-11-16",
        timeZone: "Asia/Kolkata",
        entries: [{ itemId: MORNING, status: "done", updatedAt: MARKED_AT }],
      }),
    );

    const removed = pruneLedgers(NEXT_DAY_0700);

    expect(removed).toContain(planLedgerKey("2026-11-19"));
    expect(removed).toContain(planLedgerKey("2026-11-18"));
    expect(removed).toContain(planLedgerKey("2026-11-17"));
    for (const date of ["2026-11-19", "2026-11-18", "2026-11-17"]) {
      expect(window.localStorage.getItem(planLedgerKey(date))).toBeNull();
    }
  });

  it("removes every plan key on clear-data and leaves unrelated keys alone", () => {
    setCheckState({ effectiveAt: MARKED_AT, itemId: MORNING, status: "done" });
    setCheckState({ effectiveAt: NEXT_DAY_0700, itemId: AFTERNOON, status: "done" });
    window.localStorage.setItem("bw.v1.household", "{}");
    window.localStorage.setItem("someone-else.key", "keep me");

    const result = clearAllLocalData();

    expect(result.ok).toBe(true);
    expect(result.removed).toContain(MARKED_DAY_KEY);
    expect(result.removed).toContain(planLedgerKey("2026-11-21"));
    expect(Object.keys(window.localStorage).filter((key) => key.startsWith("bw.v1.plan."))).toEqual(
      [],
    );
    expect(window.localStorage.getItem("someone-else.key")).toBe("keep me");
  });

  it("is deterministic under the scenario clock", () => {
    setCheckState({ effectiveAt: MARKED_AT, itemId: MORNING, status: "done" });

    const first = pruneLedgers(NEXT_DAY_0700);
    const second = pruneLedgers(NEXT_DAY_0700);
    expect(first).toEqual(second);
    expect(entriesAt(MARKED_DAY_KEY)).toHaveLength(1);

    // Pruning with the marking instant (a clock that has not moved) removes nothing.
    expect(pruneLedgers(MARKED_AT)).toEqual([]);
    expect(entriesAt(MARKED_DAY_KEY)).toHaveLength(1);

    // The same effective time always yields the same snapshot identity.
    expect(getPlanLedgerSnapshot(NEXT_DAY_0700)).toBe(getPlanLedgerSnapshot(NEXT_DAY_0700));
  });

  it("notifies subscribers when it only prunes entries, never when nothing changed", () => {
    setCheckState({ effectiveAt: MARKED_AT, itemId: MORNING, status: "done" });
    setCheckState({ effectiveAt: MARKED_AT, itemId: EVENING, status: "done" });

    const listener = vi.fn();
    const unsubscribe = subscribeToPlanLedger(listener);

    // Nothing to do at 11 h: no notification, no write.
    expect(pruneLedgers(NEXT_DAY_0700)).toEqual([]);
    expect(listener).not.toHaveBeenCalled();

    // At 08:00 both entries expire and the record is removed: one notification.
    expect(pruneLedgers(NEXT_DAY_0800)).toEqual([MARKED_DAY_KEY]);
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
  });
});
