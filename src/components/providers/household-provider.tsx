"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { Household, HouseholdDraft, Profile, ProfileDraft } from "@/contracts/household";
import {
  clearAllLocalData,
  getHouseholdSnapshot,
  getServerHouseholdSnapshot,
  saveHousehold,
  saveProfile,
  subscribeToHouseholdStore,
  type SaveResult,
} from "@/lib/household-store";
import type { ClearResult } from "@/lib/local-store";

/**
 * Household state for client components (ADR-026).
 *
 * The answers live only in this browser: they are read through
 * `useSyncExternalStore`, never during the server render, so nothing about a
 * household can reach the server or the HTML. Personalised copy is derived on the
 * client from the same pure domain functions the server uses — the numbers still
 * come from the server.
 */
interface HouseholdContextValue {
  /** `loading` until hydration completes (SSR renders the household-default plan). */
  status: "loading" | "ready";
  household: Household | null;
  profile: Profile | null;
  storageAvailable: boolean;
  saveHouseholdAnswers: (draft: HouseholdDraft) => SaveResult;
  savePreferences: (draft: ProfileDraft) => SaveResult;
  clearAll: () => ClearResult;
}

const HouseholdContext = createContext<HouseholdContextValue | null>(null);

const noopSubscribe = () => () => {};
const hydratedOnClient = () => true;
const hydratedOnServer = () => false;

export function HouseholdProvider({ children }: { children: ReactNode }) {
  const snapshot = useSyncExternalStore(
    subscribeToHouseholdStore,
    getHouseholdSnapshot,
    getServerHouseholdSnapshot,
  );
  // The documented hydration flag: false on the server, true after mount, with no
  // setState inside an effect. It keeps the first client render identical to the
  // HTML, then reveals stored answers on the next frame.
  const hydrated = useSyncExternalStore(noopSubscribe, hydratedOnClient, hydratedOnServer);

  // A single honest marker for "the client is interactive now". It exists because a
  // click before hydration is silently lost, and tests deserve a deterministic
  // signal instead of a sleep (docs/TESTING.md §7).
  useEffect(() => {
    document.documentElement.dataset.hydrated = "true";
  }, []);

  const saveHouseholdAnswers = useCallback((draft: HouseholdDraft) => saveHousehold(draft), []);
  const savePreferences = useCallback((draft: ProfileDraft) => saveProfile(draft), []);

  const value = useMemo<HouseholdContextValue>(
    () => ({
      status: hydrated ? "ready" : "loading",
      household: snapshot.household,
      profile: snapshot.profile,
      storageAvailable: snapshot.storageAvailable,
      saveHouseholdAnswers,
      savePreferences,
      clearAll: clearAllLocalData,
    }),
    [hydrated, snapshot, saveHouseholdAnswers, savePreferences],
  );

  return <HouseholdContext.Provider value={value}>{children}</HouseholdContext.Provider>;
}

export function useHousehold(): HouseholdContextValue {
  const context = useContext(HouseholdContext);
  if (!context) throw new Error("useHousehold must be used inside <HouseholdProvider>");
  return context;
}
