"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Leaf } from "lucide-react";
import { Illustration } from "@/components/art/illustration";
import { NavIcon } from "@/components/ds/nav-icon";
import { useLocale } from "@/components/providers/locale-provider";
import { isActivePath, PRIMARY_NAV, SECONDARY_NAV, type NavItem } from "@/lib/navigation";
import { cn } from "@/lib/cn";

/**
 * Desktop 248 px sidebar; tablet 76 px icon rail (DESIGN.md §12).
 * Active item = darker fill + one hairline light-green outline.
 * No coloured left bar: the boards do not have one and it fights the hairline system.
 */
function NavLink({ item, compact }: { item: NavItem; compact: boolean }) {
  const pathname = usePathname();
  const { t } = useLocale();
  const active = isActivePath(pathname, item.href);
  const label = t(item.labelKey);

  return (
    <li>
      <Link
        href={item.href}
        aria-current={active ? "page" : undefined}
        aria-label={compact ? label : undefined}
        title={compact ? label : undefined}
        className={cn(
          "group flex items-center gap-3 rounded-[var(--radius-md)] text-sm font-medium transition-colors duration-[var(--motion-fast)]",
          compact ? "h-11 w-11 justify-center" : "h-10 px-3",
          active
            ? "bg-[var(--forest-800)] text-[var(--ivory-50)] ring-1 ring-inset ring-[var(--forest-300)]"
            : "text-[var(--forest-200)] hover:bg-[var(--forest-800)]/60 hover:text-[var(--ivory-50)]",
          "focus-visible:ring-2 focus-visible:ring-[var(--forest-300)] focus-visible:ring-offset-0",
        )}
      >
        <NavIcon
          name={item.icon}
          className={cn(
            "size-[1.15rem] shrink-0",
            active ? "text-[var(--forest-100)]" : "text-current",
          )}
        />
        <span className={cn(compact && "sr-only")}>{label}</span>
      </Link>
    </li>
  );
}

export function SidebarNav() {
  const { t } = useLocale();

  return (
    <aside
      data-testid="sidebar"
      className="fixed inset-y-0 left-0 z-40 hidden w-[var(--sidebar-tablet)] flex-col border-r border-[var(--forest-800)] bg-[var(--forest-900)] lg:flex xl:w-[var(--sidebar-desktop)]"
    >
      <div className="flex h-14 items-center gap-2.5 px-4 xl:px-5">
        <span className="grid size-8 shrink-0 place-items-center rounded-[var(--radius-sm)] bg-[var(--forest-700)] text-[var(--forest-100)]">
          <Leaf aria-hidden="true" className="size-[1.05rem]" strokeWidth={1.75} />
        </span>
        <span className="hidden min-w-0 flex-col xl:flex">
          <span className="truncate text-sm font-semibold text-[var(--ivory-50)]">
            {t("brand.name")}
          </span>
          <span className="line-clamp-2 text-[0.6875rem] leading-snug text-[var(--forest-300)]">
            {t("brand.tagline")}
          </span>
        </span>
      </div>

      <nav aria-label={t("nav.primary")} className="flex flex-1 flex-col gap-6 px-3 pt-4 xl:px-4">
        <ul className="flex flex-col gap-1">
          {PRIMARY_NAV.map((item) => (
            <NavLink key={item.href} item={item} compact={false} />
          ))}
        </ul>
        <div className="h-px bg-[var(--forest-800)]" />
        <ul className="flex flex-col gap-1">
          {SECONDARY_NAV.map((item) => (
            <NavLink key={item.href} item={item} compact={false} />
          ))}
        </ul>
      </nav>

      {/*
        Botanical foliage, cropped at the sidebar foot. Decorative only, and it sits
        behind a gradient so the disclaimer stays the last thing read, not the leaves.
      */}
      <div
        aria-hidden="true"
        className="pointer-events-none relative mt-auto hidden h-44 overflow-hidden xl:block"
      >
        <Illustration
          name="sidebar-botanical"
          className="absolute inset-x-0 bottom-0 w-full opacity-90"
        />
        <div className="absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-[var(--forest-900)] to-transparent" />
      </div>

      <p className="hidden px-5 pt-3 pb-5 text-xs leading-relaxed text-[var(--forest-200)] xl:block">
        {t("footer.disclaimer")}
      </p>
    </aside>
  );
}
