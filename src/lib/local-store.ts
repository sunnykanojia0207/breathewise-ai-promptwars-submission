/**
 * Browser-local storage primitives shared by every `bw.v1.*` record (ADR-027).
 *
 * One storage, one event, one set of failure rules:
 *  - a read never throws (blocked storage → `null`);
 *  - a write returns a typed result instead of throwing into a render;
 *  - a change in this tab fires one custom event, a change in another tab arrives
 *    through the browser's own `storage` event, and both reach every subscriber.
 *
 * Nothing here touches the network.
 */

export const DATA_PREFIX = "bw.v1.";

export type SaveResult = { ok: true } | { ok: false; reason: "unavailable" | "quota" };

export interface ClearResult {
  removed: string[];
  /** `false` when storage was unavailable, so the UI must not claim success. */
  ok: boolean;
}

export function getLocalStorage(): Storage | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

/** The raw string, so a caller can tell "absent" from "unparseable". */
export function readLocalRaw(key: string): string | null {
  const store = getLocalStorage();
  if (!store) return null;
  try {
    return store.getItem(key);
  } catch {
    return null;
  }
}

export function readLocalJson(key: string): unknown {
  const raw = readLocalRaw(key);
  if (raw === null) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function discardLocalKey(key: string): void {
  const store = getLocalStorage();
  try {
    store?.removeItem(key);
  } catch {
    // A storage that cannot remove is a storage we already cannot trust.
  }
}

export function writeLocalJson(key: string, value: unknown): SaveResult {
  const store = getLocalStorage();
  if (!store) return { ok: false, reason: "unavailable" };
  try {
    store.setItem(key, JSON.stringify(value));
    return { ok: true };
  } catch {
    return { ok: false, reason: "quota" };
  }
}

export function isLocalStorageAvailable(): boolean {
  const store = getLocalStorage();
  if (!store) return false;
  try {
    const probe = `${DATA_PREFIX}probe`;
    store.setItem(probe, "1");
    store.removeItem(probe);
    return true;
  } catch {
    return false;
  }
}

/** Every `bw.v1.*` key currently in this browser, in storage order. */
export function listLocalKeys(): string[] {
  const store = getLocalStorage();
  if (!store) return [];
  const keys: string[] = [];
  try {
    for (let index = 0; index < store.length; index += 1) {
      const key = store.key(index);
      if (key && key.startsWith(DATA_PREFIX)) keys.push(key);
    }
  } catch {
    return keys;
  }
  return keys;
}

const listeners = new Set<() => void>();
let wired = false;

function emit(): void {
  for (const listener of listeners) listener();
}

function wireWindowEvents(): void {
  if (wired || typeof window === "undefined") return;
  wired = true;
  // Cross-tab only: other tabs fire `storage`. This tab notifies its own
  // subscribers directly, so one write is one notification, never two.
  window.addEventListener("storage", (event) => {
    if (event.key === null || event.key.startsWith(DATA_PREFIX)) emit();
  });
}

export function subscribeToLocalDataChange(listener: () => void): () => void {
  wireWindowEvents();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifyLocalDataChanged(): void {
  emit();
}
