import { describe, expect, it } from "vitest";
import { scopeKeyFor } from "@/lib/provenance-copy";
import { createTranslator } from "@/lib/i18n";
import en from "../../messages/en.json";
import hi from "../../messages/hi.json";

/**
 * R-82: the Today copy said "in this sample" for every data mode. It now names the
 * mode, and synthetic data must never read as a live measurement.
 */
describe("scope phrase per data mode", () => {
  it("maps each of the four modes to its own key", () => {
    expect(scopeKeyFor("live")).toBe("today.scope.live");
    expect(scopeKeyFor("cached")).toBe("today.scope.cached");
    expect(scopeKeyFor("demo")).toBe("today.scope.demo");
    expect(scopeKeyFor("demo_fallback")).toBe("today.scope.demoFallback");
  });

  it("falls back to the demo phrase when the mode is unknown", () => {
    expect(scopeKeyFor(undefined)).toBe("today.scope.demo");
  });

  it("never describes synthetic data as live", () => {
    for (const [locale, dict] of [
      ["en", en],
      ["hi", hi],
    ] as const) {
      const t = createTranslator(locale);
      const demo = t(scopeKeyFor("demo"));
      const fallback = t(scopeKeyFor("demo_fallback"));
      const live = t(scopeKeyFor("live"));
      expect(demo).not.toBe(live);
      expect(fallback).not.toBe(live);
      expect(scopeKeyFor("demo")).toBe("today.scope.demo");
      expect(dict["today.scope.live"]).toBeTruthy();
      expect(dict["today.scope.demo"]).toBeTruthy();
    }
  });

  it("keeps the fixture-era phrase out of the dictionary", () => {
    const templates = Object.values(en).filter((value) => typeof value === "string");
    expect(templates.some((value) => value.includes("in this sample"))).toBe(false);
  });

  it("interpolates the phrase into the summary and hero sentences", () => {
    const t = createTranslator("en");
    const summary = t("today.briefing.summary", {
      band: "Satisfactory",
      value: "51.7",
      peak: "70.5",
      peakTime: "13:00",
      cleanTime: "05:00",
      scope: t(scopeKeyFor("live")),
    });
    expect(summary).toContain("live regional model grid");
    expect(summary).not.toContain("{scope}");
  });
});
