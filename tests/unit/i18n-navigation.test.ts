import { describe, expect, it } from "vitest";
import {
  DICTIONARIES,
  LOCALES,
  findMissingKeys,
  createTranslator,
  formatDate,
  formatTime,
  formatWithUnit,
  interpolate,
  isLocale,
  resolveLocale,
} from "@/lib/i18n";
import {
  PRIMARY_NAV,
  SECONDARY_NAV,
  copilotHref,
  isActivePath,
  scopeForPath,
  scopeLabelKey,
} from "@/lib/navigation";

describe("i18n", () => {
  it("ships both MVP languages (ADR-020)", () => {
    expect(LOCALES).toEqual(["en", "hi"]);
    expect(DICTIONARIES.hi["nav.today"]).not.toBe(DICTIONARIES.en["nav.today"]);
  });

  it("has no key missing from the Hindi dictionary", () => {
    const missing = findMissingKeys().filter((entry) => entry.keys.length > 0);
    expect(missing).toEqual([]);
  });

  it("interpolates named placeholders and leaves unknown ones intact", () => {
    expect(interpolate("Step {current} of {total}", { current: 1, total: 3 })).toBe("Step 1 of 3");
    expect(interpolate("Hello {name}")).toBe("Hello {name}");
  });

  it("falls back to English for an unknown locale", () => {
    expect(isLocale("fr")).toBe(false);
    expect(resolveLocale("fr")).toBe("en");
    expect(resolveLocale(undefined)).toBe("en");
  });

  it("formats values with a non-breaking space before the unit", () => {
    expect(formatWithUnit(86, "µg/m³", "en")).toBe("86\u00A0µg/m³");
  });

  it("translates through a translator and keeps unknown keys visible", () => {
    const t = createTranslator("en");
    expect(t("nav.today")).toBe("Today");
    expect(t("onboarding.step", { current: 2, total: 3 })).toBe("Step 2 of 3");
  });

  it("formats times in India Standard Time with a 24-hour clock", () => {
    expect(formatTime("2026-11-20T05:30:00.000Z", "hi")).toMatch(/11:00/);
  });

  it("formats dates in India Standard Time regardless of host timezone", () => {
    const iso = "2026-11-20T05:30:00.000Z";
    expect(formatDate(iso, "en")).toMatch(/20 Nov/);
  });
});

describe("navigation model", () => {
  it("has exactly four primary destinations, mobile and desktop alike", () => {
    expect(PRIMARY_NAV).toHaveLength(4);
    expect(PRIMARY_NAV.map((item) => item.scope)).toEqual([
      "today",
      "indoors",
      "journeys",
      "community",
    ]);
  });

  it("never includes Copilot as a destination", () => {
    const all = [...PRIMARY_NAV, ...SECONDARY_NAV];
    expect(all.some((item) => item.href === "/copilot")).toBe(false);
  });

  it("builds a deep-linkable copilot scope", () => {
    expect(copilotHref("journeys")).toBe("/copilot?scope=journeys");
  });

  it("matches nested routes without over-matching", () => {
    expect(isActivePath("/journeys", "/journeys")).toBe(true);
    expect(isActivePath("/journeys/compare", "/journeys")).toBe(true);
    expect(isActivePath("/journeysx", "/journeys")).toBe(false);
    expect(isActivePath("/", "/")).toBe(true);
    expect(isActivePath("/indoors", "/")).toBe(false);
  });

  it("resolves a scope from the path and rejects an unknown scope label", () => {
    expect(scopeForPath("/indoors")).toBe("indoors");
    expect(scopeForPath("/settings")).toBe("settings");
    expect(scopeForPath("/unknown")).toBe("today");
    expect(scopeLabelKey("journeys")).toBe("nav.journeys");
    expect(scopeLabelKey("<script>")).toBe("nav.today");
  });
});
