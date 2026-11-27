import type { MessageKey } from "@/lib/i18n";

/**
 * Navigation model (DESIGN.md §12, docs/INFORMATION_ARCHITECTURE.md §2).
 *
 * Hard constraints encoded here so a future change has to argue with a type:
 *  - exactly four primary destinations, and they are the mobile tab bar;
 *  - Copilot is never a primary destination: it is a pushed screen reached from
 *    the top-bar sparkles control, with a deep-linkable `scope` query.
 */
export type NavIconName =
  "today" | "indoors" | "journeys" | "community" | "copilot" | "methodology" | "settings";

export interface NavItem {
  href: string;
  labelKey: MessageKey;
  icon: NavIconName;
  /** Used by `/copilot?scope=` so the answer knows where the question came from. */
  scope: string;
}

export const PRIMARY_NAV: readonly NavItem[] = [
  { href: "/", labelKey: "nav.today", icon: "today", scope: "today" },
  { href: "/indoors", labelKey: "nav.indoors", icon: "indoors", scope: "indoors" },
  { href: "/journeys", labelKey: "nav.journeys", icon: "journeys", scope: "journeys" },
  { href: "/community", labelKey: "nav.community", icon: "community", scope: "community" },
] as const;

export const SECONDARY_NAV: readonly NavItem[] = [
  { href: "/methodology", labelKey: "nav.methodology", icon: "methodology", scope: "methodology" },
  { href: "/settings", labelKey: "nav.settings", icon: "settings", scope: "settings" },
] as const;

export const COPILOT_HREF = "/copilot";

export function copilotHref(scope: string): string {
  return `${COPILOT_HREF}?scope=${encodeURIComponent(scope)}`;
}

/** Longest-prefix match so `/journeys` stays active on a nested route. */
export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function scopeForPath(pathname: string): string {
  const match = [...PRIMARY_NAV, ...SECONDARY_NAV].find((item) =>
    isActivePath(pathname, item.href),
  );
  return match?.scope ?? "today";
}

/** `?scope=` is untrusted input: map it onto a known key or fall back to Today. */
export function scopeLabelKey(scope: string | undefined): MessageKey {
  const allowed = new Set<string>([...PRIMARY_NAV, ...SECONDARY_NAV].map((item) => item.scope));
  return allowed.has(scope ?? "") ? (`nav.${scope}` as MessageKey) : "nav.today";
}
