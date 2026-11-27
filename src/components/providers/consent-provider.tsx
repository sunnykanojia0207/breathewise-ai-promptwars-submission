"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { ConsentDraft } from "@/contracts/consent";
import {
  clearConsent,
  getConsentSnapshot,
  getServerConsentSnapshot,
  subscribeToConsentStore,
  updateConsent,
  type ConsentSnapshot,
} from "@/lib/consent-store";
import type { SaveResult } from "@/lib/local-store";

/**
 * Consent state for client components (ADR-030).
 *
 * Read through `useSyncExternalStore`, exactly like the household answers: the two
 * consent values exist only in this browser, are never read during a server render
 * and are never sent anywhere on their own. Phase 3.4 ships the store and the
 * status card; the two switches belong to the Copilot slice, and no request can be
 * made in this build because `AI_ENABLED` is false.
 */

export interface ConsentContextValue {
  status: "loading" | "ready";
  snapshot: ConsentSnapshot;
  setConsent: (patch: Partial<ConsentDraft>) => SaveResult;
  withdrawConsent: () => SaveResult;
}

const ConsentContext = createContext<ConsentContextValue | null>(null);

const noopSubscribe = () => () => {};
const hydratedOnClient = () => true;
const hydratedOnServer = () => false;

export function ConsentProvider({ children }: { children: ReactNode }) {
  const snapshot = useSyncExternalStore(
    subscribeToConsentStore,
    getConsentSnapshot,
    getServerConsentSnapshot,
  );
  const hydrated = useSyncExternalStore(noopSubscribe, hydratedOnClient, hydratedOnServer);

  const setConsent = useCallback((patch: Partial<ConsentDraft>) => updateConsent(patch), []);
  const withdrawConsent = useCallback(() => clearConsent(), []);

  const value = useMemo<ConsentContextValue>(
    () => ({ status: hydrated ? "ready" : "loading", snapshot, setConsent, withdrawConsent }),
    [hydrated, snapshot, setConsent, withdrawConsent],
  );

  return <ConsentContext.Provider value={value}>{children}</ConsentContext.Provider>;
}

export function useConsent(): ConsentContextValue {
  const context = useContext(ConsentContext);
  if (!context) throw new Error("useConsent must be used inside <ConsentProvider>");
  return context;
}
