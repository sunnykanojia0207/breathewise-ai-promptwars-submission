"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import {
  createTranslator,
  LOCALE_COOKIE,
  resolveLocale,
  type Locale,
  type Translate,
} from "@/lib/i18n";
// Side-effect import: configures Zod for a CSP without 'unsafe-eval' (src/lib/zod-csp.ts).
import "@/lib/zod-csp";

interface LocaleContextValue {
  locale: Locale;
  t: Translate;
  setLocale: (next: Locale) => void;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

/**
 * Locale state for client components. The cookie is the source of truth so the
 * server render and the client render agree; switching refreshes server output
 * (page titles, `<html lang>`) instead of maintaining two copies of the copy.
 */
export function LocaleProvider({
  initialLocale,
  children,
}: {
  initialLocale: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [locale, setLocaleState] = useState<Locale>(() => resolveLocale(initialLocale));

  const setLocale = useCallback(
    (next: Locale) => {
      setLocaleState(next);
      document.cookie = `${LOCALE_COOKIE}=${next};path=/;max-age=${60 * 60 * 24 * 365};samesite=lax`;
      document.documentElement.lang = next;
      router.refresh();
    },
    [router],
  );

  const value = useMemo<LocaleContextValue>(
    () => ({ locale, setLocale, t: createTranslator(locale) }),
    [locale, setLocale],
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale(): LocaleContextValue {
  const context = useContext(LocaleContext);
  if (!context) throw new Error("useLocale must be used inside <LocaleProvider>");
  return context;
}
