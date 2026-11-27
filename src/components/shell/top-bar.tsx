"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, MapPin, Sparkles } from "lucide-react";
import { LanguageSwitcher } from "@/components/shell/language-switcher";
import { useLocale } from "@/components/providers/locale-provider";
import { copilotHref, scopeForPath } from "@/lib/navigation";
import { formatDate } from "@/lib/i18n";

/**
 * Context bar: coarse area, date, language, and the always-visible Copilot entry
 * (the only way into /copilot from a tab other than a card). No notifications
 * bell: the product has no notifications, and a dead control is a lie.
 */
export function TopBar({ area, now }: { area: string; now: string }) {
  const pathname = usePathname();
  const { t, locale } = useLocale();
  const scope = scopeForPath(pathname);

  return (
    <header
      data-testid="top-bar"
      className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 sm:gap-3 sm:px-6 xl:px-8"
    >
      <div className="flex min-w-0 items-center gap-1.5 text-[var(--text-secondary)]">
        <MapPin aria-hidden="true" className="size-4 shrink-0 text-[var(--forest-500)]" />
        <span className="truncate text-sm font-medium">{area}</span>
      </div>

      <span aria-hidden="true" className="hidden h-4 w-px bg-[var(--border-hairline)] sm:block" />

      <div className="hidden items-center gap-1.5 text-[var(--text-muted)] sm:flex">
        <CalendarDays aria-hidden="true" className="size-4" />
        <span className="t-caption">{formatDate(now, locale)}</span>
      </div>

      <div className="ml-auto flex items-center gap-2">
        <LanguageSwitcher />
        <Link
          href={copilotHref(scope)}
          data-testid="copilot-trigger"
          className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--border-ai)] bg-[var(--surface-ai)] px-2.5 text-[0.8125rem] font-medium text-[var(--teal-700)] transition-colors duration-[var(--motion-fast)] hover:bg-[var(--teal-100)]"
        >
          <Sparkles aria-hidden="true" className="size-4" strokeWidth={1.75} />
          <span className="sm:hidden">{t("nav.copilot")}</span>
          <span className="hidden sm:inline">{t("topbar.askCopilot")}</span>
        </Link>
      </div>
    </header>
  );
}
