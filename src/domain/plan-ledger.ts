import {
  PLAN_ITEM_STATUSES,
  PLAN_LEDGER_TIME_ZONE,
  type PlanItemStatus,
  type PlanLedger,
  type PlanLedgerEntry,
} from "@/contracts/plan-ledger";
import { isPlanItemId, type PlanItemId } from "@/domain/plan";

/**
 * The plan ledger's pure core (ADR-027): identity, India-local dates, the 12 h
 * retention rule and the record transitions. No React, no storage, no clock —
 * every function takes the moment it should use, so tests are deterministic.
 *
 * Two clocks exist on this screen (a scenario clock in the fixture build and the
 * real clock later). The ledger is written and judged with one clock only: the
 * effective time the screen describes. Mixing them would make a fresh check-in
 * look 12 h old on a demo date.
 */

/** An explicit check-in expires 12 h after it was written. */
export const PLAN_LEDGER_TTL_MS = 12 * 60 * 60 * 1000;

/**
 * A timestamp further in the future than this is treated as unusable rather than
 * kept forever: it means the writer's clock disagreed with the reader's.
 */
export const PLAN_LEDGER_FUTURE_TOLERANCE_MS = 5 * 60 * 1000;

export { PLAN_LEDGER_TIME_ZONE };
export type { PlanItemStatus };

export type PlanStatusMap = Partial<Record<PlanItemId, PlanItemStatus>>;
export type PlanCheckState = PlanItemStatus | "pending";

const DATE_PARTS = new Intl.DateTimeFormat("en-GB", {
  timeZone: PLAN_LEDGER_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * The calendar day in Asia/Kolkata for an instant. Built from `formatToParts`
 * rather than by slicing a UTC ISO string, so 18:30 UTC is the next day in India.
 */
export function indiaDateKey(at: string | Date): string | null {
  const ms = at instanceof Date ? at.getTime() : Date.parse(at);
  if (Number.isNaN(ms)) return null;
  const parts = DATE_PARTS.formatToParts(new Date(ms));
  const part = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((item) => item.type === type)?.value ?? "";
  const year = part("year");
  const month = part("month");
  const day = part("day");
  if (!year || !month || !day) return null;
  return `${year}-${month}-${day}`;
}

/** Days are compared as plain calendar strings: no Date parsing of a date-only value. */
export function compareDateKeys(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

export function isLedgerKeyDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

/**
 * A check-in is current when it is inside the 12 h window. `now` is the effective
 * clock, so a reload cannot extend a status and only a real update refreshes it.
 */
export function isEntryCurrent(entry: PlanLedgerEntry, nowMs: number): boolean {
  const writtenAt = Date.parse(entry.updatedAt);
  if (Number.isNaN(writtenAt)) return false;
  const age = nowMs - writtenAt;
  if (age >= PLAN_LEDGER_TTL_MS) return false;
  return age >= -PLAN_LEDGER_FUTURE_TOLERANCE_MS;
}

/** The entries still current at `nowMs`; duplicates keep the newest write. */
export function currentEntries(
  entries: readonly PlanLedgerEntry[],
  nowMs: number,
): PlanLedgerEntry[] {
  const byId = new Map<string, PlanLedgerEntry>();
  for (const entry of entries) {
    if (!isPlanItemId(entry.itemId) || !isEntryCurrent(entry, nowMs)) continue;
    const seen = byId.get(entry.itemId);
    if (!seen || Date.parse(entry.updatedAt) >= Date.parse(seen.updatedAt)) {
      byId.set(entry.itemId, entry);
    }
  }
  return [...byId.values()];
}

/** The statuses a plan tile may show now. Absence means `pending`. */
export function statusesAt(entries: readonly PlanLedgerEntry[], nowMs: number): PlanStatusMap {
  const statuses: PlanStatusMap = {};
  for (const entry of currentEntries(entries, nowMs)) {
    statuses[entry.itemId as PlanItemId] = entry.status;
  }
  return statuses;
}

export function statusOf(statuses: PlanStatusMap, itemId: PlanItemId): PlanCheckState {
  return statuses[itemId] ?? "pending";
}

/**
 * The next entry list after a reader marks, changes or resets an action. `pending`
 * removes the entry; an existing status is rewritten in place with a fresh stamp,
 * which is the only thing that extends the 12 h window.
 */
export function applyCheck(
  entries: readonly PlanLedgerEntry[],
  input: { itemId: PlanItemId; status: PlanCheckState; at: string },
): PlanLedgerEntry[] {
  const kept = entries.filter((entry) => entry.itemId !== input.itemId);
  if (input.status === "pending") return kept;
  return [...kept, { itemId: input.itemId, status: input.status, updatedAt: input.at }];
}

export function isPlanItemStatus(value: string): value is PlanItemStatus {
  return (PLAN_ITEM_STATUSES as readonly string[]).includes(value);
}

/** A record is only written when it says something. */
export function buildLedger(
  dateKey: string,
  entries: readonly PlanLedgerEntry[],
): PlanLedger | null {
  if (entries.length === 0) return null;
  return {
    v: 1,
    date: dateKey,
    timeZone: PLAN_LEDGER_TIME_ZONE,
    entries: [...entries],
  };
}
