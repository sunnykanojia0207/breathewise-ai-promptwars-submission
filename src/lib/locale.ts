import "server-only";
import { cookies } from "next/headers";
import { LOCALE_COOKIE, resolveLocale, type Locale } from "@/lib/i18n";

/** Server-side locale read. The cookie is the only source, so SSR and client agree. */
export async function getLocale(): Promise<Locale> {
  const store = await cookies();
  return resolveLocale(store.get(LOCALE_COOKIE)?.value);
}

/** Coarse area shown in the top bar. Never a coordinate (docs/SECURITY.md §4). */
export const DEFAULT_AREA_LABEL = "Mumbai";
