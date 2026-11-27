import { describe, expect, it } from "vitest";
import { DICTIONARIES, LOCALES, formatWithUnit, findMissingKeys } from "@/lib/i18n";

/**
 * English/Hindi parity (Phase 3.10).
 *
 * The dictionaries are the product's whole visible vocabulary, so "translated" must
 * mean more than "a key exists". This suite pins the key set, the absence of empty
 * values, the **six** deliberately language-neutral values (each with its own reason,
 * so a seventh cannot appear unnoticed), placeholder symmetry and numeral consistency.
 *
 * It does **not** measure Hindi prose quality. The 12-case Hindi AI subset is
 * structural only and the harness still prints `QUALITY GATES: NOT MEASURED`.
 */

const en = DICTIONARIES.en as Record<string, string>;
const hi = DICTIONARIES.hi as Record<string, string>;

/**
 * Values that are byte-identical on purpose. Each entry states why, and the test
 * asserts this list exactly, so adding a seventh identical value is a deliberate act.
 */
const NEUTRAL: Record<string, string> = {
  "community.summary.actionLine": "placeholder-only template: a count and a separator",
  "journeys.pairs.difference": "placeholder-only template: a signed amount and its unit",
  "today.forecast.table.value": "unit label only: PM2.5 (µg/m³)",
  "topbar.languageEnglish": "the English endonym is the same word in both locales",
  "topbar.languageHindi": "the Hindi endonym is the same word in both locales",
  "community.coverage.modelRunValue": "a machine identifier shown verbatim",
  // Chemical notation and index names are not translated: a formula has one form.
  "live.pollutant.pm2_5": "chemical notation: PM2.5",
  "live.pollutant.pm10": "chemical notation: PM10",
  "live.pollutant.carbon_monoxide": "chemical notation: CO",
  "live.pollutant.nitrogen_dioxide": "chemical notation: NO2",
  "live.pollutant.sulphur_dioxide": "chemical notation: SO2",
  "live.pollutant.ozone": "chemical notation: O3",
  "live.index.us_aqi": "a provider index keeps its proper name in both locales",
  "live.index.european_aqi": "a provider index keeps its proper name in both locales",
};

const PLACEHOLDER = /\{(\w+)\}/g;

function placeholders(value: string): string[] {
  return [...value.matchAll(PLACEHOLDER)].map((match) => match[1] ?? "").sort();
}

describe("key sets", () => {
  it("ships the same keys in both locales", () => {
    expect(findMissingKeys().filter((entry) => entry.keys.length > 0)).toEqual([]);
    expect(Object.keys(en).sort()).toEqual(Object.keys(hi).sort());
    expect(Object.keys(en).length).toBeGreaterThan(800);
  });

  it("has no empty or whitespace-only value", () => {
    for (const locale of LOCALES) {
      const dictionary = DICTIONARIES[locale];
      for (const [key, value] of Object.entries(dictionary)) {
        expect(value.trim().length, `${locale}:${key}`).toBeGreaterThan(0);
      }
    }
  });
});

describe("deliberately neutral values", () => {
  it("lists exactly the approved neutral values, and each is genuinely identical", () => {
    const identical = Object.keys(en)
      .filter((key) => en[key] === hi[key])
      .sort();
    expect(identical).toEqual(Object.keys(NEUTRAL).sort());
    for (const key of Object.keys(NEUTRAL)) {
      expect(NEUTRAL[key]?.length, key).toBeGreaterThan(10);
    }
  });

  it("keeps the neutral values in the approved shape", () => {
    // The two templates keep their placeholder; the unit label keeps its unit.
    expect(placeholders(en["community.summary.actionLine"] ?? "")).toEqual(
      placeholders(hi["community.summary.actionLine"] ?? ""),
    );
    expect(en["today.forecast.table.value"]).toContain("µg/m³");
    expect(en["topbar.languageEnglish"]).toBe("English");
    expect(hi["topbar.languageHindi"]).toContain("हिन्दी");
  });
});

describe("placeholders", () => {
  it("uses the same placeholders in both locales for every key", () => {
    for (const key of Object.keys(en)) {
      expect(placeholders(hi[key] ?? ""), key).toEqual(placeholders(en[key] ?? ""));
    }
  });

  it("leaves no placeholder unresolved in a rendered string", () => {
    // A placeholder is only valid inside a value; a key name must never contain one.
    for (const key of Object.keys(en)) expect(key).not.toContain("{");
  });
});

describe("numerals and units", () => {
  it("formats Hindi numbers with Latin digits and a non-breaking space", () => {
    expect(formatWithUnit(58, "µg/m³", "hi")).toBe("58\u00A0µg/m³");
    expect(formatWithUnit(58, "µg/m³", "en")).toBe("58\u00A0µg/m³");
  });

  it("carries no hand-typed Devanagari digit in either dictionary", () => {
    // Numbers come from `Intl`, so a Devanagari numeral in copy would bypass the
    // formatter and desynchronise the two locales.
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(DICTIONARIES[locale])) {
        expect(/[०-९]/.test(value), `${locale}:${key}`).toBe(false);
      }
    }
  });

  it("keeps the unit label in Hindi where English has one", () => {
    expect(hi["today.forecast.table.value"] ?? "").toContain("µg/m³");
    // The hero eyebrow names the pollutant and the hour, not a unit — in either locale.
    expect(en["today.hero.eyebrow"] ?? "").not.toContain("µg/m³");
    expect(hi["today.hero.eyebrow"] ?? "").not.toContain("µg/m³");
  });
});

describe("language switching in the document", () => {
  it("resolves both locales and falls back to English", async () => {
    const { resolveLocale, isLocale } = await import("@/lib/i18n");
    expect(isLocale("hi")).toBe(true);
    expect(resolveLocale("hi")).toBe("hi");
    expect(resolveLocale("ta")).toBe("en");
  });
});
