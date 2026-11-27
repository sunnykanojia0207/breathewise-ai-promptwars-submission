import { describe, expect, it } from "vitest";
import {
  PLAN_ITEM_STATUSES,
  planDateSchema,
  planLedgerEntrySchema,
  planLedgerSchema,
  parsePlanLedger,
} from "@/contracts/plan-ledger";
import { PLAN_ITEM_IDS, isPlanItemId, planItemId } from "@/domain/plan";

const DAY = "2026-11-20";

function record(overrides: Record<string, unknown> = {}) {
  return {
    v: 1,
    date: DAY,
    timeZone: "Asia/Kolkata",
    entries: [
      {
        itemId: "afternoon:ventilate_before_peak",
        status: "done",
        updatedAt: "2026-11-20T04:10:00.000Z",
      },
    ],
    ...overrides,
  };
}

describe("plan ledger contract", () => {
  it("accepts a valid v1 record", () => {
    const parsed = parsePlanLedger(record());
    expect(parsed?.entries).toHaveLength(1);
    expect(parsed?.timeZone).toBe("Asia/Kolkata");
  });

  it("rejects a wrong version", () => {
    expect(parsePlanLedger(record({ v: 2 }))).toBeNull();
    expect(parsePlanLedger(record({ v: "1" }))).toBeNull();
  });

  it("rejects an unknown top-level field", () => {
    expect(parsePlanLedger(record({ household: { area: "mumbai" } }))).toBeNull();
    expect(parsePlanLedger(record({ note: "felt stuffy" }))).toBeNull();
  });

  it("rejects an unknown field inside an entry", () => {
    const withNote = record({
      entries: [
        {
          itemId: "afternoon:ventilate_before_peak",
          status: "done",
          updatedAt: "2026-11-20T04:10:00.000Z",
          note: "opened the balcony door",
        },
      ],
    });
    expect(parsePlanLedger(withNote)).toBeNull();
    expect(planLedgerEntrySchema.safeParse(withNote.entries[0]).success).toBe(false);
  });

  it("rejects a bad or impossible date", () => {
    expect(parsePlanLedger(record({ date: "20-11-2026" }))).toBeNull();
    expect(parsePlanLedger(record({ date: "2026-11-20T00:00:00Z" }))).toBeNull();
    expect(planDateSchema.safeParse("2026-02-30").success).toBe(false);
    expect(planDateSchema.safeParse("2026-13-01").success).toBe(false);
    expect(planDateSchema.safeParse("2026-02-28").success).toBe(true);
  });

  it("rejects a missing or foreign time zone", () => {
    expect(parsePlanLedger(record({ timeZone: undefined }))).toBeNull();
    expect(parsePlanLedger(record({ timeZone: "UTC" }))).toBeNull();
    expect(parsePlanLedger(record({ timeZone: "Asia/Kolkata " }))).toBeNull();
  });

  it("rejects a bad timestamp", () => {
    const bad = record({
      entries: [
        { itemId: "afternoon:ventilate_before_peak", status: "done", updatedAt: "yesterday" },
      ],
    });
    expect(parsePlanLedger(bad)).toBeNull();
  });

  it("rejects an unknown action identifier", () => {
    const unknown = record({
      entries: [
        { itemId: "noon:burn_incense", status: "done", updatedAt: "2026-11-20T04:10:00.000Z" },
      ],
    });
    expect(parsePlanLedger(unknown)).toBeNull();
    // Display strings, indexes and translated labels are not identities.
    expect(isPlanItemId("Morning: Move outdoor time")).toBe(false);
    expect(isPlanItemId("0")).toBe(false);
    expect(isPlanItemId("afternoon:ventilate_before_peak")).toBe(true);
  });

  it("rejects duplicate entries for one action", () => {
    const duplicate = record({
      entries: [
        {
          itemId: "afternoon:ventilate_before_peak",
          status: "done",
          updatedAt: "2026-11-20T04:10:00.000Z",
        },
        {
          itemId: "afternoon:ventilate_before_peak",
          status: "not-done",
          updatedAt: "2026-11-20T04:20:00.000Z",
        },
      ],
    });
    expect(parsePlanLedger(duplicate)).toBeNull();
  });

  it("rejects an invalid status", () => {
    for (const status of ["skipped", "DONE", "", "pending", true, 1]) {
      const bad = record({
        entries: [
          {
            itemId: "afternoon:ventilate_before_peak",
            status,
            updatedAt: "2026-11-20T04:10:00.000Z",
          },
        ],
      });
      expect(parsePlanLedger(bad)).toBeNull();
    }
    expect(PLAN_ITEM_STATUSES).toEqual(["done", "not-done"]);
  });

  it("rejects entries that are not an array or exceed the action space", () => {
    expect(parsePlanLedger(record({ entries: {} }))).toBeNull();
    const tooMany = record({
      entries: Array.from({ length: 13 }, (_, index) => ({
        itemId: "afternoon:ventilate_before_peak",
        status: "done",
        updatedAt: `2026-11-20T04:${String(index).padStart(2, "0")}:00.000Z`,
      })),
    });
    expect(parsePlanLedger(tooMany)).toBeNull();
  });

  it("derives identity from period and rule, not from order or copy", () => {
    const ids = PLAN_ITEM_IDS;
    expect(ids).toHaveLength(5);
    expect(planItemId({ period: "evening", ruleId: "close_windows_during_peak" })).toBe(
      "evening:close_windows_during_peak",
    );
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(isPlanItemId(id)).toBe(true);
  });

  it("stores the minimum restore information and nothing else", () => {
    const parsed = parsePlanLedger(record());
    expect(Object.keys(parsed ?? {}).sort()).toEqual(["date", "entries", "timeZone", "v"]);
    expect(Object.keys(parsed?.entries[0] ?? {}).sort()).toEqual(["itemId", "status", "updatedAt"]);
  });

  it("returns null for non-objects", () => {
    for (const raw of [null, undefined, 42, "ledger", [], true]) {
      expect(parsePlanLedger(raw)).toBeNull();
    }
  });

  it("keeps the schema identical to the documented key shape", () => {
    expect(planLedgerSchema.safeParse(record()).success).toBe(true);
  });
});
