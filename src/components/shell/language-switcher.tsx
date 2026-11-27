"use client";

import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { Check } from "lucide-react";
import { Menu } from "@base-ui/react/menu";
import { useLocale } from "@/components/providers/locale-provider";
import { LOCALES, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/cn";

const LABEL: Record<Locale, "topbar.languageEnglish" | "topbar.languageHindi"> = {
  en: "topbar.languageEnglish",
  hi: "topbar.languageHindi",
};

/**
 * Base UI Menu with a radio group (ADR-004). Two languages ship in the MVP
 * (ADR-020); the flag glyphs are words, not flags.
 */
export function LanguageSwitcher({ className }: { className?: string }) {
  const { locale, t, setLocale } = useLocale();
  const pathname = usePathname();
  const router = useRouter();

  return (
    <Menu.Root>
      <Menu.Trigger
        className={cn(
          "t-sm inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 font-medium text-[var(--text-secondary)] transition-colors duration-[var(--motion-fast)] hover:border-[var(--forest-300)] hover:text-[var(--forest-700)]",
          className,
        )}
        aria-label={`${t(LABEL[locale])} — ${t("topbar.language")}`}
      >
        <span className="font-semibold" lang={locale}>
          {t(LABEL[locale])}
        </span>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner sideOffset={8} align="end" className="z-50">
          <Menu.Popup className="min-w-[11rem] rounded-[var(--radius-md)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1 shadow-[var(--shadow-overlay)]">
            <Menu.RadioGroup value={locale} onValueChange={(value) => setLocale(value as Locale)}>
              {LOCALES.map((code) => (
                <Menu.RadioItem
                  key={code}
                  value={code}
                  className="flex cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-sm)] px-2.5 py-2 text-sm text-[var(--text-secondary)] outline-none data-[highlighted]:bg-[var(--bg-sunken)] data-[highlighted]:text-[var(--text-primary)]"
                >
                  <span lang={code}>{t(LABEL[code])}</span>
                  <Menu.RadioItemIndicator>
                    <Check aria-hidden="true" className="size-4 text-[var(--forest-600)]" />
                  </Menu.RadioItemIndicator>
                </Menu.RadioItem>
              ))}
            </Menu.RadioGroup>
            <Menu.Separator className="my-1 h-px bg-[var(--border-hairline)]" />
            <Menu.Item
              className="cursor-pointer rounded-[var(--radius-sm)] px-2.5 py-2 text-sm text-[var(--text-muted)] outline-none data-[highlighted]:bg-[var(--bg-sunken)]"
              render={
                <Link href={`${pathname}?lang=1`} prefetch={false}>
                  {t("nav.settings")}
                </Link>
              }
              onClick={() => router.refresh()}
            />
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
