"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { statusOf, type PlanCheckState, type PlanStatusMap } from "@/domain/plan-ledger";
import type { PlanItemId } from "@/domain/plan";
import {
  getPlanLedgerSnapshot,
  getServerPlanLedgerSnapshot,
  pruneLedgers,
  setCheckState,
  subscribeToPlanLedger,
} from "@/lib/plan-ledger-store";
import type { SaveResult } from "@/lib/local-store";

/**
 * One hook for the whole plan's check-state (ADR-027).
 *
 * The snapshot is keyed by the effective plan time, so the day never drifts from
 * the moment the screen describes. Load-time pruning runs in an effect, not in the
 * snapshot getter: a read must not write.
 */
export function usePlanLedger(effectiveAt: string): {
  dateKey: string | null;
  storageAvailable: boolean;
  checkState: (itemId: PlanItemId) => PlanCheckState;
  setStatus: (itemId: PlanItemId, status: PlanCheckState) => SaveResult;
} {
  const snapshot = useSyncExternalStore(
    subscribeToPlanLedger,
    () => getPlanLedgerSnapshot(effectiveAt),
    getServerPlanLedgerSnapshot,
  );

  useEffect(() => {
    pruneLedgers(effectiveAt);
  }, [effectiveAt]);

  // Rapid double clicks coalesce: the same status written twice within this window
  // is one interaction, and the second write is skipped rather than persisted.
  const lastWrite = useRef<{ itemId: string; status: PlanCheckState; at: number } | null>(null);

  const statuses: PlanStatusMap = snapshot.statuses;

  const checkState = useCallback((itemId: PlanItemId) => statusOf(statuses, itemId), [statuses]);

  const setStatus = useCallback(
    (itemId: PlanItemId, status: PlanCheckState): SaveResult => {
      const current = statusOf(statuses, itemId);
      if (current === status) return { ok: true };
      const now = Date.now();
      const last = lastWrite.current;
      if (last && last.itemId === itemId && last.status === status && now - last.at < 250) {
        return { ok: true };
      }
      lastWrite.current = { itemId, status, at: now };
      return setCheckState({ effectiveAt, itemId, status });
    },
    [effectiveAt, statuses],
  );

  return {
    dateKey: snapshot.dateKey,
    storageAvailable: snapshot.storageAvailable,
    checkState,
    setStatus,
  };
}
