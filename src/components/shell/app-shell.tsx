"use client";

import { SidebarNav } from "@/components/shell/sidebar-nav";
import { MobileTabBar } from "@/components/shell/mobile-tab-bar";
import { TopBar } from "@/components/shell/top-bar";
import { useLocale } from "@/components/providers/locale-provider";

/**
 * Three compositions, not one shrunk (DESIGN.md §5):
 *   <1024  → single column + 4-tab bar
 *   1024+  → 76 px icon rail
 *   1280+  → 248 px sidebar
 */
export function AppShell({
  children,
  area,
  now,
}: {
  children: React.ReactNode;
  area: string;
  now: string;
}) {
  const { t } = useLocale();

  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)]" data-testid="app-shell">
      <a href="#main" className="skip-link">
        {t("a11y.skip")}
      </a>
      <SidebarNav />
      <div className="flex min-h-dvh flex-col pb-[calc(var(--tabbar-height)+env(safe-area-inset-bottom))] lg:pb-0 lg:pl-[var(--sidebar-tablet)] xl:pl-[var(--sidebar-desktop)]">
        <TopBar area={area} now={now} />
        <main id="main" className="flex-1 px-4 pt-6 pb-8 sm:px-6 lg:pb-12 xl:px-8">
          <div className="mx-auto w-full max-w-[var(--content-max)]">{children}</div>
        </main>
      </div>
      <MobileTabBar />
    </div>
  );
}
