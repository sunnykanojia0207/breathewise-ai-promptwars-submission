import {
  parseHousehold,
  parseProfile,
  type Household,
  type HouseholdDraft,
  type Profile,
  type ProfileDraft,
} from "@/contracts/household";
import {
  DATA_PREFIX,
  discardLocalKey,
  getLocalStorage,
  isLocalStorageAvailable,
  listLocalKeys,
  notifyLocalDataChanged,
  readLocalJson,
  subscribeToLocalDataChange,
  writeLocalJson,
  type ClearResult,
  type SaveResult,
} from "@/lib/local-store";

/**
 * Browser storage for household answers (docs/DATABASE.md §2, ADR-026).
 *
 * Read rules: validate with Zod; an unknown shape, a different version or broken
 * JSON is discarded (the key is removed) and the product starts clean. Never crash,
 * never half-read.
 *
 * Write rules: add `v: 1` and `savedAt`, catch quota/permission errors and report
 * them, never throw into a render.
 *
 * Storage primitives and the change event live in `src/lib/local-store.ts`, shared
 * with the plan ledger (ADR-027). Nothing here is sent to a server.
 */

export const HOUSEHOLD_KEY = "bw.v1.household";
export const PROFILE_KEY = "bw.v1.profile";
export { DATA_PREFIX, type SaveResult, type ClearResult };

export interface HouseholdSnapshot {
  household: Household | null;
  profile: Profile | null;
  storageAvailable: boolean;
}

const SERVER_SNAPSHOT: HouseholdSnapshot = {
  household: null,
  profile: null,
  storageAvailable: true,
};

let cached: HouseholdSnapshot | null = null;
const listeners = new Set<() => void>();

// Registered at module load, not on first subscribe: a write must invalidate the
// cache even when no component is listening yet (tests and cold starts).
subscribeToLocalDataChange(() => {
  cached = null;
  for (const listener of listeners) listener();
});

/** `useSyncExternalStore` source: one cached object, replaced only when data moves. */
export function getHouseholdSnapshot(): HouseholdSnapshot {
  if (!cached) {
    cached = {
      household: readHousehold(),
      profile: readProfile(),
      storageAvailable: isStorageAvailable(),
    };
  }
  return cached;
}

export function getServerHouseholdSnapshot(): HouseholdSnapshot {
  return SERVER_SNAPSHOT;
}

export function subscribeToHouseholdStore(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function isStorageAvailable(): boolean {
  return isLocalStorageAvailable();
}

export function readHousehold(): Household | null {
  const parsed = parseHousehold(readLocalJson(HOUSEHOLD_KEY));
  if (!parsed) discardLocalKey(HOUSEHOLD_KEY);
  return parsed;
}

export function readProfile(): Profile | null {
  const parsed = parseProfile(readLocalJson(PROFILE_KEY));
  if (!parsed) discardLocalKey(PROFILE_KEY);
  return parsed;
}

function stamp(): string {
  return new Date().toISOString();
}

export function saveHousehold(draft: HouseholdDraft): SaveResult {
  const value: Household = { v: 1, savedAt: stamp(), ...draft };
  const result = writeLocalJson(HOUSEHOLD_KEY, value);
  if (result.ok) notifyHouseholdChange();
  return result;
}

export function saveProfile(draft: ProfileDraft): SaveResult {
  const value: Profile = { v: 1, savedAt: stamp(), ...draft };
  const result = writeLocalJson(PROFILE_KEY, value);
  if (result.ok) notifyHouseholdChange();
  return result;
}

/**
 * Settings → "Clear my data". Removes every `bw.v1.*` key, including every plan
 * ledger record, and reports whether the browser actually allowed it.
 */
export function clearAllLocalData(): ClearResult {
  const store = getLocalStorage();
  if (!store) return { removed: [], ok: false };

  const removed: string[] = [];
  let ok = true;
  try {
    for (const key of listLocalKeys()) {
      store.removeItem(key);
      removed.push(key);
    }
  } catch {
    ok = false;
  }
  notifyHouseholdChange();
  return { removed, ok };
}

/**
 * Invalidates every cached snapshot and tells this tab's subscribers. The window
 * event is informational; the browser's own `storage` event covers other tabs.
 */
export function notifyHouseholdChange(): void {
  notifyLocalDataChanged();
}
