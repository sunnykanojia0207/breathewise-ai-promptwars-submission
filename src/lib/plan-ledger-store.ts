import {
  PLAN_ITEM_STATUSES,
  PLAN_LEDGER_TIME_ZONE,
  planLedgerEntrySchema,
  type PlanLedger,
  type PlanLedgerEntry,
} from "@/contracts/plan-ledger";
import {
  applyCheck,
  buildLedger,
  currentEntries,
  indiaDateKey,
  isLedgerKeyDate,
  isPlanItemStatus,
  statusesAt,
  statusOf,
  type PlanCheckState,
  type PlanStatusMap,
} from "@/domain/plan-ledger";
import type { PlanItemId } from "@/domain/plan";
import {
  DATA_PREFIX,
  discardLocalKey,
  isLocalStorageAvailable,
  listLocalKeys,
  notifyLocalDataChanged,
  readLocalRaw,
  subscribeToLocalDataChange,
  writeLocalJson,
  type SaveResult,
} from "@/lib/local-store";

/**
 * Browser-local plan check-state (docs/DATABASE.md §3, ADR-027).
 *
 * One record per plan day: `bw.v1.plan.<YYYY-MM-DD>` in Asia/Kolkata. Reading is
 * always scoped to the day the screen describes, so yesterday's check-ins can
 * never appear against today's plan — while still being kept until their own
 * 12 h window closes (the date key is not a deletion rule).
 *
 * The server never learns any of this: there is no endpoint, cookie, header or
 * request field for a check-in. Clearing storage is the only way it leaves.
 */

export const PLAN_LEDGER_PREFIX = `${DATA_PREFIX}plan.`;

export interface PlanLedgerSnapshot {
  /** `null` when the effective time is unusable, in which case nothing is applied. */
  dateKey: string | null;
  statuses: PlanStatusMap;
  storageAvailable: boolean;
}

export function planLedgerKey(dateKey: string): string {
  return `${PLAN_LEDGER_PREFIX}${dateKey}`;
}

/** Envelope check: version, date and zone must all agree with this build. */
interface LedgerEnvelope {
  v: number;
  date: string;
  timeZone: string;
  entries: unknown[];
}

function readEnvelope(dateKey: string): { entries: PlanLedgerEntry[]; valid: boolean } {
  const text = readLocalRaw(planLedgerKey(dateKey));
  if (text === null) return { entries: [], valid: true };

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    discardLocalKey(planLedgerKey(dateKey));
    return { entries: [], valid: false };
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    discardLocalKey(planLedgerKey(dateKey));
    return { entries: [], valid: false };
  }
  const envelope = raw as Partial<LedgerEnvelope>;
  const headerOk =
    envelope.v === 1 &&
    envelope.date === dateKey &&
    envelope.timeZone === PLAN_LEDGER_TIME_ZONE &&
    Array.isArray(envelope.entries);
  if (!headerOk) {
    discardLocalKey(planLedgerKey(dateKey));
    return { entries: [], valid: false };
  }
  // One broken entry loses that entry, not the day.
  const entries: PlanLedgerEntry[] = [];
  for (const candidate of envelope.entries as unknown[]) {
    const parsed = planLedgerEntrySchema.safeParse(candidate);
    if (parsed.success) entries.push(parsed.data);
  }
  return { entries, valid: true };
}

function writeLedger(dateKey: string, entries: readonly PlanLedgerEntry[]): SaveResult {
  const record: PlanLedger | null = buildLedger(dateKey, entries);
  if (!record) {
    discardLocalKey(planLedgerKey(dateKey));
    return { ok: true };
  }
  return writeLocalJson(planLedgerKey(dateKey), record);
}

/** Statuses for one day at one moment. Empty when the moment is unusable. */
export function readStatuses(dateKey: string, effectiveAt: string): PlanStatusMap {
  const nowMs = Date.parse(effectiveAt);
  if (Number.isNaN(nowMs) || !isLedgerKeyDate(dateKey)) return {};
  return statusesAt(readEnvelope(dateKey).entries, nowMs);
}

export function readCheckState(dateKey: string, effectiveAt: string, itemId: PlanItemId) {
  return statusOf(readStatuses(dateKey, effectiveAt), itemId);
}

/**
 * Mark, change or reset an action. `updatedAt` is the effective clock, never
 * `Date.now()`: the record must agree with the screen that produced it.
 */
export function setCheckState(input: {
  effectiveAt: string;
  itemId: PlanItemId;
  status: PlanCheckState;
}): SaveResult {
  const nowMs = Date.parse(input.effectiveAt);
  const dateKey = indiaDateKey(input.effectiveAt);
  if (Number.isNaN(nowMs) || !dateKey) return { ok: false, reason: "unavailable" };

  const { entries } = readEnvelope(dateKey);
  const alive = currentEntries(entries, nowMs);
  const next = applyCheck(alive, {
    itemId: input.itemId,
    status: input.status,
    at: input.effectiveAt,
  });
  const result = writeLedger(dateKey, next);
  if (result.ok) notifyLocalDataChanged();
  return result;
}

function sameEntry(left: PlanLedgerEntry, right: PlanLedgerEntry): boolean {
  return (
    left.itemId === right.itemId &&
    left.status === right.status &&
    left.updatedAt === right.updatedAt
  );
}

function sameEntries(left: readonly PlanLedgerEntry[], right: readonly PlanLedgerEntry[]): boolean {
  return (
    left.length === right.length && left.every((entry, index) => sameEntry(entry, right[index]!))
  );
}

/**
 * Load-time hygiene (ADR-027 §2): every `bw.v1.plan.*` record is judged by the
 * same 12 h window, whatever day it belongs to.
 *
 *  - an expired entry is deleted individually;
 *  - a record whose entries have all expired is deleted;
 *  - a record with a live entry is kept **even if its date is not today** — the
 *    day key is not a deletion rule, the 12 h window is;
 *  - malformed, unsupported or badly dated records are still removed, as the
 *    contract requires.
 *
 * Previous-day records are never applied to today's plan: reading is scoped to
 * the current India-local date by `readStatuses`, so keeping a record cannot leak
 * it. Keeping it also means the record disappears at midnight-plus-12h, not at
 * midnight. Never touches another prefix, so household answers survive.
 */
export function pruneLedgers(effectiveAt: string): string[] {
  const nowMs = Date.parse(effectiveAt);
  if (Number.isNaN(nowMs)) return [];

  const removed: string[] = [];
  for (const key of listLocalKeys()) {
    if (!key.startsWith(PLAN_LEDGER_PREFIX)) continue;
    const keyDate = key.slice(PLAN_LEDGER_PREFIX.length);
    if (!isLedgerKeyDate(keyDate)) {
      discardLocalKey(key);
      removed.push(key);
      continue;
    }
    const { entries, valid } = readEnvelope(keyDate);
    if (!valid) {
      removed.push(key);
      continue;
    }
    const alive = currentEntries(entries, nowMs);
    if (alive.length === 0) {
      discardLocalKey(key);
      removed.push(key);
      continue;
    }
    if (sameEntries(alive, entries)) continue;
    const result = writeLedger(keyDate, alive);
    if (!result.ok) removed.push(key);
  }
  if (removed.length > 0) notifyLocalDataChanged();
  return removed;
}

const SERVER_SNAPSHOT: PlanLedgerSnapshot = { dateKey: null, statuses: {}, storageAvailable: true };

let cached: { effectiveAt: string; snapshot: PlanLedgerSnapshot } | null = null;
const listeners = new Set<() => void>();

// Registered at module load so an external write (another tab, clear-data) and a
// write from this module both invalidate the cache, listened to or not.
subscribeToLocalDataChange(() => {
  cached = null;
  for (const listener of listeners) listener();
});

export function getPlanLedgerSnapshot(effectiveAt: string): PlanLedgerSnapshot {
  if (cached?.effectiveAt === effectiveAt) return cached.snapshot;
  const dateKey = indiaDateKey(effectiveAt);
  const snapshot: PlanLedgerSnapshot = {
    dateKey,
    statuses: dateKey ? readStatuses(dateKey, effectiveAt) : {},
    storageAvailable: isLocalStorageAvailable(),
  };
  cached = { effectiveAt, snapshot };
  return snapshot;
}

export function getServerPlanLedgerSnapshot(): PlanLedgerSnapshot {
  return SERVER_SNAPSHOT;
}

export function subscribeToPlanLedger(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Test-only helpers keep the pure contract honest without a DOM. */
export const planLedgerInternals = {
  readEnvelope,
  planItemStatuses: PLAN_ITEM_STATUSES,
  isPlanItemStatus,
};
