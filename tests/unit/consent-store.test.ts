import { beforeEach, describe, expect, it } from "vitest";
import {
  CONSENT_KEY,
  clearConsent,
  consentIsAllOff,
  getConsentSnapshot,
  readConsent,
  saveConsent,
  updateConsent,
} from "@/lib/consent-store";
import { clearAllLocalData, saveHousehold } from "@/lib/household-store";

/**
 * Consent storage (OD-3.5, ADR-030). Two independent values, a strict shape, and a
 * bad record discarded rather than repaired.
 */

beforeEach(() => {
  window.localStorage.clear();
});

describe("consent store", () => {
  it("starts with both answers off and no record", () => {
    const snapshot = getConsentSnapshot();
    expect(snapshot.consent).toBeNull();
    expect(snapshot.aiNarration).toBe(false);
    expect(snapshot.shareHouseholdContext).toBe(false);
    expect(consentIsAllOff(snapshot)).toBe(true);
  });

  it("writes the documented record shape", () => {
    expect(saveConsent({ aiNarration: true, shareHouseholdContext: false }).ok).toBe(true);
    const stored = JSON.parse(window.localStorage.getItem(CONSENT_KEY) ?? "{}");
    expect(Object.keys(stored).sort()).toEqual([
      "aiNarration",
      "savedAt",
      "shareHouseholdContext",
      "v",
    ]);
    expect(stored.v).toBe(1);
    expect(stored.aiNarration).toBe(true);
    expect(stored.shareHouseholdContext).toBe(false);
  });

  it("keeps the two answers independent", () => {
    saveConsent({ aiNarration: true, shareHouseholdContext: false });
    updateConsent({ shareHouseholdContext: true });
    expect(readConsent()).toMatchObject({ aiNarration: true, shareHouseholdContext: true });
    updateConsent({ aiNarration: false });
    expect(readConsent()).toMatchObject({ aiNarration: false, shareHouseholdContext: true });
  });

  it("discards an unknown version, a broken record and an injected field", () => {
    for (const value of [
      { v: 2, savedAt: new Date().toISOString(), aiNarration: true, shareHouseholdContext: true },
      {
        v: 1,
        savedAt: "2026-11-20T09:00:00.000Z",
        aiNarration: "yes",
        shareHouseholdContext: true,
      },
      {
        v: 1,
        savedAt: "2026-11-20T09:00:00.000Z",
        aiNarration: true,
        shareHouseholdContext: true,
        name: "Aarav",
      },
    ]) {
      window.localStorage.setItem(CONSENT_KEY, JSON.stringify(value));
      expect(readConsent()).toBeNull();
      expect(window.localStorage.getItem(CONSENT_KEY)).toBeNull();
    }
  });

  it("withdraws by deleting the record", () => {
    saveConsent({ aiNarration: true, shareHouseholdContext: true });
    expect(clearConsent().ok).toBe(true);
    expect(window.localStorage.getItem(CONSENT_KEY)).toBeNull();
    expect(consentIsAllOff(getConsentSnapshot())).toBe(true);
  });

  it("is removed by Clear my data, which touches only bw.v1.* keys", () => {
    saveConsent({ aiNarration: true, shareHouseholdContext: true });
    saveHousehold({
      sensitiveMember: "no",
      hasPurifier: true,
      kitchenExhaust: "yes",
      indoorSources: ["none"],
    });
    window.localStorage.setItem("other-app.key", "keep me");

    const result = clearAllLocalData();
    expect(result.ok).toBe(true);
    expect(result.removed).toEqual(expect.arrayContaining([CONSENT_KEY, "bw.v1.household"]));
    expect(window.localStorage.getItem("other-app.key")).toBe("keep me");
    expect(readConsent()).toBeNull();
  });
});
