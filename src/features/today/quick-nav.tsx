"use client";

import Link from "next/link";
import { ArrowUpRight, House, Route, Sparkles, Users } from "lucide-react";
import { Illustration } from "@/components/art/illustration";
import type { IllustrationName } from "@/components/art/catalog";
import { useLocale } from "@/components/providers/locale-provider";
import { Badge } from "@/components/ui/badge";
import { copilotHref } from "@/lib/navigation";
import type { MessageKey } from "@/lib/i18n";

const DESTINATIONS: readonly {
  href: string;
  icon: typeof House;
  art: IllustrationName;
  titleKey: MessageKey;
  bodyKey: MessageKey;
  available: boolean;
}[] = [
  {
    href: "/indoors",
    icon: House,
    art: "indoor-room",
    titleKey: "today.quick.indoors",
    bodyKey: "today.quick.indoorsBody",
    available: false,
  },
  {
    href: "/journeys",
    icon: Route,
    art: "metro-train-scene",
    titleKey: "today.quick.journeys",
    bodyKey: "today.quick.journeysBody",
    available: false,
  },
  {
    href: "/community",
    icon: Users,
    art: "community-buildings",
    titleKey: "today.quick.community",
    bodyKey: "today.quick.communityBody",
    available: false,
  },
  {
    href: copilotHref("today"),
    icon: Sparkles,
    art: "ai-mist",
    titleKey: "today.quick.copilot",
    bodyKey: "today.quick.copilotBody",
    available: true,
  },
];

/**
 * Functional entry points only. Three of these routes exist as honest placeholders,
 * so they say "Planned" instead of pretending to be finished (no dead buttons, no
 * fake feature content).
 */
export function QuickNav() {
  const { t } = useLocale();

  return (
    <section aria-labelledby="quick-nav-heading" data-testid="quick-nav" className="space-y-3">
      <h2 id="quick-nav-heading" className="t-h2 text-[var(--text-primary)]">
        {t("today.quick.title")}
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {DESTINATIONS.map((destination) => {
          const Icon = destination.icon;
          return (
            <li key={destination.href} className="h-full">
              <Link
                href={destination.href}
                className="group flex h-full flex-col overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] transition-colors duration-[var(--motion-fast)] hover:border-[var(--forest-300)]"
              >
                <span
                  aria-hidden="true"
                  className="relative block h-24 w-full overflow-hidden border-b border-[var(--border-hairline)] bg-[var(--forest-50)]"
                >
                  <Illustration
                    name={destination.art}
                    className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-[var(--motion-large)] group-hover:scale-[1.04]"
                  />
                  <span className="absolute top-2 right-2 z-10">
                    {destination.available ? (
                      <Badge tone="ai">{t("today.quick.available")}</Badge>
                    ) : (
                      <Badge tone="neutral">{t("today.quick.planned")}</Badge>
                    )}
                  </span>
                </span>

                <span className="flex flex-1 flex-col gap-1.5 p-4">
                  <span className="t-h3 flex items-center gap-1.5 text-[var(--text-primary)]">
                    <Icon
                      aria-hidden="true"
                      className="size-4 text-[var(--forest-600)]"
                      strokeWidth={1.75}
                    />
                    {t(destination.titleKey)}
                    <ArrowUpRight
                      aria-hidden="true"
                      className="size-3.5 text-[var(--text-muted)] transition-transform duration-[var(--motion-fast)] group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                    />
                  </span>
                  <span className="t-caption text-[var(--text-secondary)]">
                    {t(destination.bodyKey)}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="t-caption text-[var(--text-muted)]">{t("today.quick.plannedNote")}</p>
    </section>
  );
}
