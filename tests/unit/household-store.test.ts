import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearAllLocalData,
  getHouseholdSnapshot,
  HOUSEHOLD_KEY,
  isStorageAvailable,
  notifyHouseholdChange,
  PROFILE_KEY,
  readHousehold,
  readProfile,
  saveHousehold,
  saveProfile,
  subscribeToHouseholdStore,
} from "@/lib/household-store";
import type { HouseholdDraft, ProfileDraft } from "@/contracts/household";

const HOUSEHOLD: HouseholdDraft = {
  kitchenExhaust: "sometimes",
  hasPurifier: false,
  indoorSources: ["incense"],
};
const PROFILE: ProfileDraft = { area: "mumbai", focus: "indoor", travel: "train" };

function seed(key: string, value: unknown) {
  window.localStorage.setItem(key, typeof value === "string" ? value : JSON.stringify(value));
  // The snapshot is cached; an external write has to be announced like a real one.
  notifyHouseholdChange();
}

describe("household storage", () => {
  beforeEach(() => {
    window.localStorage.clear();
    notifyHouseholdChange();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it("writes a versioned record with an ISO savedAt", () => {
    expect(saveHousehold(HOUSEHOLD).ok).toBe(true);
    const stored = JSON.parse(window.localStorage.getItem(HOUSEHOLD_KEY) ?? "{}");
    expect(stored.v).toBe(1);
    expect(Number.isNaN(Date.parse(stored.savedAt))).toBe(false);
    expect(readHousehold()).toMatchObject(HOUSEHOLD);
  });

  it("round-trips preferences under bw.v1.profile", () => {
    expect(saveProfile(PROFILE).ok).toBe(true);
    expect(readProfile()).toMatchObject(PROFILE);
    expect(JSON.parse(window.localStorage.getItem(PROFILE_KEY) ?? "{}").v).toBe(1);
  });

  it("discards corrupt JSON instead of throwing", () => {
    seed(HOUSEHOLD_KEY, "{not json");
    expect(readHousehold()).toBeNull();
    expect(window.localStorage.getItem(HOUSEHOLD_KEY)).toBeNull();
  });

  it("discards a record from another version and starts clean", () => {
    seed(HOUSEHOLD_KEY, { ...HOUSEHOLD, v: 2, savedAt: new Date().toISOString() });
    expect(readHousehold()).toBeNull();
    expect(window.localStorage.getItem(HOUSEHOLD_KEY)).toBeNull();
  });

  it("discards a record with an unknown field", () => {
    seed(HOUSEHOLD_KEY, {
      ...HOUSEHOLD,
      v: 1,
      savedAt: new Date().toISOString(),
      childName: "Aarav",
    });
    expect(readHousehold()).toBeNull();
  });

  it('discards "none" combined with a real source', () => {
    seed(HOUSEHOLD_KEY, {
      ...HOUSEHOLD,
      indoorSources: ["none", "incense"],
      v: 1,
      savedAt: new Date().toISOString(),
    });
    expect(readHousehold()).toBeNull();
  });

  it("clears every bw.v1 key and nothing else", () => {
    saveHousehold(HOUSEHOLD);
    saveProfile(PROFILE);
    window.localStorage.setItem("someone-else.key", "keep me");
    window.localStorage.setItem("bw.v1.plan.2026-11-20", "{}");

    const result = clearAllLocalData();

    expect(result.ok).toBe(true);
    expect(result.removed).toContain(HOUSEHOLD_KEY);
    expect(result.removed).toContain(PROFILE_KEY);
    expect(result.removed).toContain("bw.v1.plan.2026-11-20");
    expect(window.localStorage.getItem("someone-else.key")).toBe("keep me");
    expect(readHousehold()).toBeNull();
    expect(readProfile()).toBeNull();
  });

  it("reports a quota failure instead of throwing", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("quota", "QuotaExceededError");
    });
    expect(saveHousehold(HOUSEHOLD)).toEqual({ ok: false, reason: "quota" });
  });

  it("keeps working when localStorage itself throws (private mode)", () => {
    const descriptor = Object.getOwnPropertyDescriptor(window, "localStorage");
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() {
        throw new DOMException("denied", "SecurityError");
      },
    });

    expect(isStorageAvailable()).toBe(false);
    expect(readHousehold()).toBeNull();
    expect(saveHousehold(HOUSEHOLD)).toEqual({ ok: false, reason: "unavailable" });
    expect(clearAllLocalData()).toEqual({ removed: [], ok: false });

    if (descriptor) Object.defineProperty(window, "localStorage", descriptor);
  });

  it("caches the snapshot and replaces it only after a change", () => {
    saveHousehold(HOUSEHOLD);
    const first = getHouseholdSnapshot();
    expect(getHouseholdSnapshot()).toBe(first);

    saveHousehold({ ...HOUSEHOLD, hasPurifier: true });
    const second = getHouseholdSnapshot();
    expect(second).not.toBe(first);
    expect(second.household?.hasPurifier).toBe(true);
  });

  it("notifies subscribers on save and stops after unsubscribe", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeToHouseholdStore(listener);
    saveHousehold(HOUSEHOLD);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    saveHousehold({ ...HOUSEHOLD, kitchenExhaust: "no" });
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
