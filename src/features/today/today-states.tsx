"use client";

import Link from "next/link";
import { BellOff } from "lucide-react";
import { AbsenceNote } from "@/components/ds/absence-note";
import { DemoBadge } from "@/components/ds/demo-badge";
import { useLocale } from "@/components/providers/locale-provider";
import type { AbsenceReason } from "@/domain/evidence";
import type { FreshnessAssessment } from "@/domain/freshness";
import { formatDate, formatTime } from "@/lib/i18n";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";

/** Skeleton geometry mirrors the real dashboard so CLS stays near zero (DESIGN.md §14). */
export function TodaySkeleton({ label }: { label: string }) {
  return (
    <div className="space-y-6" data-testid="today-skeleton" aria-busy="true" aria-live="polite">
      <p className="sr-only">{label}</p>

      <div className="rounded-[var(--radius-lg)] border border-[var(--forest-100)] bg-[var(--bg-surface)] p-5 sm:p-6 lg:p-8">
        <Skeleton className="h-3 w-28" />
        <Skeleton className="mt-4 h-12 w-40" />
        <Skeleton className="mt-4 h-5 w-52" />
        <Skeleton className="mt-3 h-4 w-full max-w-[46ch]" />
        <Skeleton className="mt-2 h-4 w-full max-w-[38ch]" />
        <Skeleton className="mt-6 h-2 w-full" />
        <Skeleton className="mt-6 h-4 w-full max-w-[52ch]" />
      </div>

      <div className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="mt-4 h-[180px] w-full" />
        <Skeleton className="mt-4 h-4 w-full max-w-[44ch]" />
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        {[0, 1, 2].map((index) => (
          <div
            key={index}
            className="rounded-[var(--radius-md)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4"
          >
            <Skeleton className="h-3 w-16" />
            <Skeleton className="mt-3 h-4 w-40" />
            <Skeleton className="mt-3 h-3 w-full" />
            <Skeleton className="mt-2 h-3 w-4/5" />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * No observation: an instrument strip with the reason and two honest exits.
 *
 * `reason` comes from the service snapshot, so the page and the API 503 carry the
 * same typed reason. Without one (no provider could be resolved at all) the copy
 * falls back to the generic sentence.
 */
export function TodayUnavailable({
  reason,
  providerLabel,
  freshness,
  provenance,
}: {
  reason?: AbsenceReason | undefined;
  providerLabel?: string | undefined;
  freshness?: FreshnessAssessment | undefined;
  /** Present only when the failure came from a demo provider: keeps the badge honest. */
  provenance?: "synthetic" | "recorded" | undefined;
} = {}) {
  const { t, locale } = useLocale();
  return (
    <div
      data-testid="today-unavailable"
      role="status"
      className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-5"
    >
      <p className="flex items-center gap-2">
        <BellOff aria-hidden="true" className="size-4 text-[var(--amber-600)]" />
        <span className="t-h3 text-[var(--text-primary)]">{t("today.unavailable.title")}</span>
      </p>
      {provenance ? <DemoBadge provenance={provenance} /> : null}
      <p className="t-sm max-w-[60ch] text-[var(--text-secondary)]">
        {reason ? t("today.unavailable.bodyProvider") : t("today.unavailable.body")}
      </p>
      {reason ? <AbsenceNote reason={reason} /> : null}
      {providerLabel || freshness ? (
        <p className="t-caption text-[var(--text-muted)]" data-testid="today-unavailable-meta">
          {providerLabel ? t("today.unavailable.provider", { provider: providerLabel }) : null}
          {providerLabel && freshness ? " · " : null}
          {freshness
            ? `${formatDate(freshness.effectiveAt, locale)}, ${formatTime(freshness.effectiveAt, locale)}`
            : null}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Link href="/methodology" className={buttonVariants({ variant: "secondary", size: "sm" })}>
          {t("nav.methodology")}
        </Link>
        <Link href="/settings" className={buttonVariants({ variant: "ghost", size: "sm" })}>
          {t("nav.settings")}
        </Link>
      </div>
    </div>
  );
}

/** Contract failure: a build problem, said plainly, with the evidence route offered. */
export function TodayError({ detail }: { detail?: string | undefined }) {
  const { t } = useLocale();
  return (
    <div
      data-testid="today-error"
      role="alert"
      className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
    >
      <p className="t-h3 text-[var(--text-primary)]">{t("today.error.title")}</p>
      <p className="t-sm max-w-[62ch] text-[var(--text-secondary)]">{t("today.error.body")}</p>
      {detail ? <p className="t-caption font-mono text-[var(--text-muted)]">{detail}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Link href="/methodology" className={buttonVariants({ variant: "secondary", size: "sm" })}>
          {t("nav.methodology")}
        </Link>
      </div>
    </div>
  );
}

export function TodaySectionShell({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={cn("space-y-6 sm:space-y-8", className)}>{children}</div>;
}
