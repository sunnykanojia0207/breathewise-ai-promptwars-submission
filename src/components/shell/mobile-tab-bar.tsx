"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NavIcon } from "@/components/ds/nav-icon";
import { useLocale } from "@/components/providers/locale-provider";
import { isActivePath, PRIMARY_NAV } from "@/lib/navigation";
import { cn } from "@/lib/cn";

/**
 * Exactly four tabs, below 1024 px (DESIGN.md §12). Copilot is not one of them:
 * it lives in the top bar. Labels are one word per language on purpose.
 */
export function MobileTabBar() {
  const pathname = usePathname();
  const { t } = useLocale();

  return (
    <nav
      data-testid="mobile-tab-bar"
      aria-label={t("nav.mobile")}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="grid grid-cols-4">
        {PRIMARY_NAV.map((item) => {
          const active = isActivePath(pathname, item.href);
          return (
            <li key={item.href} className="relative">
              {active ? (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-4 top-0 h-px bg-[var(--forest-100)]"
                />
              ) : null}
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-[var(--tabbar-height)] flex-col items-center justify-center gap-1 text-[0.6875rem] font-medium",
                  active ? "text-[var(--forest-700)]" : "text-[var(--text-muted)]",
                )}
              >
                <NavIcon name={item.icon} className="size-[1.3rem]" />
                {t(item.labelKey)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
