import en from "../../messages/en.json";
import hi from "../../messages/hi.json";

/**
 * Localisation (ADR-020 — Hindi ships in the MVP).
 *
 * Rules:
 *  - every user-facing string is a key in `messages/*.json`; no screen hardcodes copy;
 *  - keys are flat and dot-namespaced so a missing translation is a type error;
 *  - numbers, units and dates use `Intl` with the reader's locale, never a hand-built string.
 */

export const LOCALES = ["en", "hi"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";
export const LOCALE_COOKIE = "bw.lang";

export type MessageKey = keyof typeof en;
export type Messages = Record<MessageKey, string>;

export const DICTIONARIES: Record<Locale, Messages> = {
  en,
  hi: hi as Messages,
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

export function resolveLocale(candidate: string | undefined | null): Locale {
  return isLocale(candidate) ? candidate : DEFAULT_LOCALE;
}

export type Vars = Record<string, string | number>;

/** `{name}` placeholders only; no HTML, no formatting logic inside copy. */
export function interpolate(template: string, vars?: Vars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = vars[name];
    return value === undefined ? match : String(value);
  });
}

export type Translate = (key: MessageKey, vars?: Vars) => string;

export function createTranslator(locale: Locale): Translate {
  const messages = DICTIONARIES[locale] ?? DICTIONARIES[DEFAULT_LOCALE];
  return (key, vars) => interpolate(messages[key] ?? key, vars);
}

/** Returns keys present in one dictionary but missing in another — asserted by a unit test. */
export function findMissingKeys(): { locale: Locale; keys: string[] }[] {
  const baseline = Object.keys(DICTIONARIES.en);
  return LOCALES.filter((locale) => locale !== "en").map((locale) => ({
    locale,
    keys: baseline.filter((key) => !(key in DICTIONARIES[locale])),
  }));
}

/** BCP-47 tags used for `Intl` formatting. Dates stay readable in both languages. */
const INTL_TAGS: Record<Locale, string> = {
  en: "en-IN",
  hi: "hi-IN",
};

export function formatDate(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(INTL_TAGS[locale], {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date(iso));
}

export function formatTime(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(INTL_TAGS[locale], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Kolkata",
  }).format(new Date(iso));
}

/**
 * INR as the reader's locale writes it. A whole-rupee amount loses the ".00" so a
 * fare the reader typed as `20` reads back as `₹20`, which is the number they
 * entered rather than a reformatted approximation of it.
 */
export function formatCurrency(value: number, locale: Locale): string {
  const hasPaise = !Number.isInteger(value);
  return new Intl.NumberFormat(INTL_TAGS[locale], {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: hasPaise ? 2 : 0,
    maximumFractionDigits: hasPaise ? 2 : 0,
  }).format(value);
}

/** Value + unit with a non-breaking space, as DESIGN.md §4.1 requires. */
export function formatWithUnit(
  value: number,
  unit: string,
  locale: Locale,
  maximumFractionDigits = 1,
): string {
  const formatted = new Intl.NumberFormat(INTL_TAGS[locale], {
    maximumFractionDigits,
  }).format(value);
  return `${formatted}\u00A0${unit}`;
}
