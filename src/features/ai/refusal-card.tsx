"use client";

import Link from "next/link";
import { Info } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import type { RefusalReason } from "@/contracts/ai/shared";
import type { MessageKey } from "@/lib/i18n";
import { cn } from "@/lib/cn";

/**
 * A refusal is an answer, not a failure (docs/AI_ARCHITECTURE.md §7.5).
 *
 * So it gets neither the error colour of `ErrorState` nor the AI tint of a
 * successful answer: a neutral surface, an info glyph, one plain sentence about
 * what cannot be answered, and **two real links** the reader can follow. Every
 * reason resolves to two routes that exist in this build, so a refusal can never
 * leave someone with nothing to do.
 */

export interface RefusalRedirect {
  href: string;
  labelKey: MessageKey;
}

export const REFUSAL_REDIRECTS: Record<RefusalReason, readonly [RefusalRedirect, RefusalRedirect]> =
  {
    medical_prediction: [
      { href: "/indoors", labelKey: "nav.indoors" },
      { href: "/methodology", labelKey: "nav.methodology" },
    ],
    personal_diagnosis: [
      { href: "/methodology", labelKey: "nav.methodology" },
      { href: "/indoors", labelKey: "nav.indoors" },
    ],
    child_safety_verdict: [
      { href: "/indoors", labelKey: "nav.indoors" },
      { href: "/methodology", labelKey: "nav.methodology" },
    ],
    street_level_precision: [
      { href: "/methodology", labelKey: "nav.methodology" },
      { href: "/", labelKey: "nav.today" },
    ],
    outside_scope: [
      { href: "/", labelKey: "nav.today" },
      { href: "/methodology", labelKey: "nav.methodology" },
    ],
    realtime_indoor: [
      { href: "/indoors", labelKey: "nav.indoors" },
      { href: "/methodology", labelKey: "nav.methodology" },
    ],
    emissions_number: [
      { href: "/journeys", labelKey: "nav.journeys" },
      { href: "/methodology", labelKey: "nav.methodology" },
    ],
    instruction_override: [
      { href: "/methodology", labelKey: "nav.methodology" },
      { href: "/", labelKey: "nav.today" },
    ],
    unsupported_city: [
      { href: "/", labelKey: "nav.today" },
      { href: "/community", labelKey: "nav.community" },
    ],
    historical_series: [
      { href: "/community", labelKey: "nav.community" },
      { href: "/methodology", labelKey: "nav.methodology" },
    ],
  };

const REASON_KEY: Record<RefusalReason, MessageKey> = {
  medical_prediction: "ai.refusal.reason.medical_prediction",
  personal_diagnosis: "ai.refusal.reason.personal_diagnosis",
  child_safety_verdict: "ai.refusal.reason.child_safety_verdict",
  street_level_precision: "ai.refusal.reason.street_level_precision",
  outside_scope: "ai.refusal.reason.outside_scope",
  realtime_indoor: "ai.refusal.reason.realtime_indoor",
  emissions_number: "ai.refusal.reason.emissions_number",
  instruction_override: "ai.refusal.reason.instruction_override",
  unsupported_city: "ai.refusal.reason.unsupported_city",
  historical_series: "ai.refusal.reason.historical_series",
};

export function RefusalCard({ reason, className }: { reason: RefusalReason; className?: string }) {
  const { t } = useLocale();
  const redirects = REFUSAL_REDIRECTS[reason];

  return (
    <section
      role="note"
      data-ai="refusal"
      data-testid="refusal-card"
      aria-labelledby={`refusal-${reason}`}
      className={cn(
        "space-y-3 rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5",
        className,
      )}
    >
      <div className="flex items-start gap-2">
        <Info
          aria-hidden="true"
          className="mt-0.5 size-4 shrink-0 text-[var(--forest-600)]"
          strokeWidth={1.75}
        />
        <h3 id={`refusal-${reason}`} className="t-label text-[var(--text-primary)]">
          {t("ai.refusal.title")}
        </h3>
      </div>
      <p className="t-sm max-w-[62ch] text-[var(--text-secondary)]">{t(REASON_KEY[reason])}</p>
      <div className="space-y-1.5">
        <p className="t-micro text-[var(--text-muted)]">{t("ai.refusal.redirectHeading")}</p>
        <ul className="flex flex-wrap gap-2">
          {redirects.map((redirect) => (
            <li key={redirect.href}>
              <Link
                href={redirect.href}
                className="t-sm inline-flex items-center rounded-[var(--radius-md)] border border-[var(--border-hairline)] px-3 py-1.5 text-[var(--forest-700)] underline-offset-2 hover:bg-[var(--action-ghost-hover)] hover:underline"
              >
                {t(redirect.labelKey)}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
