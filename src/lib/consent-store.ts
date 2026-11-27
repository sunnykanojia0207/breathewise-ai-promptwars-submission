import {
  CONSENT_KEY,
  CONSENT_VERSION,
  parseConsent,
  type Consent,
  type ConsentDraft,
} from "@/contracts/consent";
import {
  discardLocalKey,
  getLocalStorage,
  isLocalStorageAvailable,
  notifyLocalDataChanged,
  readLocalJson,
  subscribeToLocalDataChange,
  writeLocalJson,
  type SaveResult,
} from "@/lib/local-store";

/**
 * Browser storage for the two AI consent answers (Phase 3.4, ADR-030).
 *
 * Same rules as the household store (docs/DATABASE.md §2): validate with Zod,
 * discard an unknown shape instead of repairing it, never throw into a render, and
 * never send the record to a server. `bw.v1.consent` is inside the `bw.v1.*`
 * namespace, so "Clear my data" removes it without a second code path.
 */

export { CONSENT_KEY, type Consent, type ConsentDraft };

export interface ConsentSnapshot {
  consent: Consent | null;
  aiNarration: boolean;
  shareHouseholdContext: boolean;
  storageAvailable: boolean;
}

const SERVER_SNAPSHOT: ConsentSnapshot = {
  consent: null,
  aiNarration: false,
  shareHouseholdContext: false,
  storageAvailable: true,
};

let cached: ConsentSnapshot | null = null;
const listeners = new Set<() => void>();

subscribeToLocalDataChange(() => {
  cached = null;
  for (const listener of listeners) listener();
});

function toSnapshot(consent: Consent | null): ConsentSnapshot {
  return {
    consent,
    aiNarration: consent?.aiNarration ?? false,
    shareHouseholdContext: consent?.shareHouseholdContext ?? false,
    storageAvailable: isLocalStorageAvailable(),
  };
}

export function readConsent(): Consent | null {
  const parsed = parseConsent(readLocalJson(CONSENT_KEY));
  if (!parsed) discardLocalKey(CONSENT_KEY);
  return parsed;
}

export function getConsentSnapshot(): ConsentSnapshot {
  if (!cached) cached = toSnapshot(readConsent());
  return cached;
}

export function getServerConsentSnapshot(): ConsentSnapshot {
  return SERVER_SNAPSHOT;
}

export function subscribeToConsentStore(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function saveConsent(draft: ConsentDraft): SaveResult {
  const value: Consent = {
    v: CONSENT_VERSION,
    savedAt: new Date().toISOString(),
    aiNarration: draft.aiNarration,
    shareHouseholdContext: draft.shareHouseholdContext,
  };
  const result = writeLocalJson(CONSENT_KEY, value);
  if (result.ok) notifyLocalDataChanged();
  return result;
}

/**
 * Updates one answer and keeps the other exactly as stored. Turning narration off
 * does **not** silently turn sharing on or off — the two values stay independent.
 */
export function updateConsent(patch: Partial<ConsentDraft>): SaveResult {
  const current = readConsent();
  return saveConsent({
    aiNarration: patch.aiNarration ?? current?.aiNarration ?? false,
    shareHouseholdContext: patch.shareHouseholdContext ?? current?.shareHouseholdContext ?? false,
  });
}

/** Withdraw — deletes the record so "no answer yet" and "answered no" both read false. */
export function clearConsent(): SaveResult {
  const store = getLocalStorage();
  if (!store) return { ok: false, reason: "unavailable" };
  try {
    store.removeItem(CONSENT_KEY);
    notifyLocalDataChanged();
    return { ok: true };
  } catch {
    return { ok: false, reason: "quota" };
  }
}

/** No consent, no keys: used by the disabled settings section and by tests. */
export function consentIsAllOff(snapshot: ConsentSnapshot): boolean {
  return !snapshot.aiNarration && !snapshot.shareHouseholdContext;
}
