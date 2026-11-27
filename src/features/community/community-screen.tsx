"use client";

import { useState } from "react";
import { CloudOff, Info, Lock, ShieldAlert } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import { Illustration } from "@/components/art/illustration";
import { PageHeader } from "@/components/ds/page-header";
import { COMMUNITY_SOURCES, type CommunityBrief } from "@/contracts/community";
import type { CommunityMeta } from "@/contracts/community-view";
import { formatShareSummary } from "@/domain/community";
import type { TodayView } from "@/domain/today";
import { ABSENCE_KEY, LIMITATION_KEY } from "@/features/community/community-copy";
import { CommunityActions } from "@/features/community/community-actions";
import { CoverageCard } from "@/features/community/coverage-card";
import { SelectionTray } from "@/features/community/selection-tray";
import { ShareSummaryDialog } from "@/features/community/share-summary-dialog";
import { ForecastChart } from "@/features/today/forecast-chart";
import { formatDate, formatTime } from "@/lib/i18n";

/**
 * `/community` — a regional brief and a small action library.
 *
 * What this screen is not: a feed. There are no posts, comments, reactions, reports
 * or rankings, no location picker and no free-text input. The reader chooses actions
 * for their own copy of the brief and nothing leaves the browser until they copy or
 * share it.
 *
 * When the forecast is unavailable the screen still works: the coverage card states
 * the absence, the action library stays as general and seasonal guidance, and the
 * share text says that no forecast value is included.
 */
export function CommunityScreen({
  brief,
  meta,
  view,
}: {
  brief: CommunityBrief;
  meta: CommunityMeta;
  view: TodayView | null;
}) {
  const { t, locale } = useLocale();
  const [selected, setSelected] = useState<string[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);

  const demoLabel = t(
    meta.demoProvenance === "synthetic"
      ? "community.demoLabel.synthetic"
      : "community.demoLabel.recorded",
    {
      when: `${formatDate(meta.generatedAt, locale)}, ${formatTime(meta.generatedAt, locale)}`,
    },
  );

  const summary = formatShareSummary({
    brief,
    selectedIds: selected,
    attribution: t("community.attribution.block"),
    demoLabel,
    translate: t,
  });

  function toggle(id: string) {
    setSelected((current) => {
      if (current.includes(id)) return current.filter((value) => value !== id);
      if (current.length >= brief.selection.max) return current;
      return [...current, id];
    });
  }

  const trendAvailable = brief.trend.state === "present" && view?.currency === "current";

  return (
    <div className="space-y-7" data-testid="community-screen" data-trend={brief.trend.state}>
      <div className="flex items-start justify-between gap-4">
        <PageHeader title={t("page.community.title")} subtitle={t("page.community.subtitle")} />
        <Illustration name="community-clean-air" className="hidden w-[168px] shrink-0 md:block" />
      </div>

      <section
        aria-labelledby="community-notice-heading"
        data-testid="community-notice"
        className="flex items-start gap-3 rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-sunken)] p-4 sm:p-5"
      >
        <ShieldAlert
          aria-hidden="true"
          className="mt-0.5 size-5 shrink-0 text-[var(--clay-700)]"
          strokeWidth={1.75}
        />
        <div className="min-w-0">
          <h2 id="community-notice-heading" className="t-label text-[var(--text-primary)]">
            {t("community.notice.title")}
          </h2>
          <p className="t-sm mt-1 max-w-[68ch] text-[var(--text-primary)]">
            {t("community.notice")}
          </p>
        </div>
      </section>

      <CoverageCard brief={brief} meta={meta} />

      {trendAvailable && brief.trend.state === "present" && view ? (
        <ForecastChart view={view} variant="community" points={brief.trend.points} />
      ) : (
        <section
          aria-labelledby="community-trend-absent-heading"
          data-testid="community-trend-absent"
          className="flex flex-col items-start gap-2 rounded-[var(--radius-lg)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-5"
        >
          <h2
            id="community-trend-absent-heading"
            className="t-h3 flex items-center gap-2 text-[var(--text-primary)]"
          >
            <CloudOff
              aria-hidden="true"
              className="size-4 text-[var(--forest-600)]"
              strokeWidth={1.75}
            />
            {t("community.state.trendUnavailable.title")}
          </h2>
          <p className="t-sm max-w-[68ch] text-[var(--text-secondary)]">
            {t("community.state.trendUnavailable.body")}
          </p>
          {brief.trend.state === "absent" ? (
            <p
              className="t-caption text-[var(--text-muted)]"
              data-testid="community-absence-reason"
            >
              {t(ABSENCE_KEY[brief.trend.reason])}
            </p>
          ) : null}
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <CommunityActions
          brief={brief}
          selected={selected}
          onToggle={toggle}
          trendAvailable={Boolean(trendAvailable)}
        />
        <div className="lg:sticky lg:top-6">
          <SelectionTray
            brief={brief}
            selected={selected}
            onRemove={(id) => setSelected((current) => current.filter((value) => value !== id))}
            onReview={() => setDialogOpen(true)}
          />
        </div>
      </div>

      <section
        aria-labelledby="community-limitations-heading"
        data-testid="community-limitations"
        className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6"
      >
        <h2
          id="community-limitations-heading"
          className="t-h3 flex items-center gap-2 text-[var(--text-primary)]"
        >
          <Info aria-hidden="true" className="size-4 text-[var(--forest-600)]" strokeWidth={1.75} />
          {t("community.limitations.title")}
        </h2>
        <ul className="mt-3 space-y-1.5">
          {brief.limitationCodes.map((code) => (
            <li
              key={code}
              className="t-caption flex items-start gap-2 text-[var(--text-secondary)]"
            >
              <span
                aria-hidden="true"
                className="mt-1.5 size-1 shrink-0 rounded-full bg-[var(--forest-400)]"
              />
              {t(LIMITATION_KEY[code])}
            </li>
          ))}
        </ul>
      </section>

      <section
        aria-labelledby="community-attribution-heading"
        data-testid="community-attribution"
        className="space-y-3 border-t border-[var(--border-hairline)] pt-5"
      >
        <h2 id="community-attribution-heading" className="t-label text-[var(--text-primary)]">
          {t("community.attribution.title")}
        </h2>
        <p className="t-caption max-w-[68ch] whitespace-pre-line text-[var(--text-secondary)]">
          {t("community.attribution.block")}
        </p>
        <ul className="flex flex-wrap gap-x-4 gap-y-1">
          {Object.entries(COMMUNITY_SOURCES).map(([id, source]) => (
            <li key={id} className="t-caption">
              <a
                href={source.url}
                target="_blank"
                rel="noreferrer noopener"
                className="text-[var(--text-secondary)] underline decoration-[var(--border-strong)] underline-offset-2 hover:text-[var(--forest-700)] hover:decoration-[var(--forest-500)]"
              >
                {source.publisher}
              </a>
            </li>
          ))}
        </ul>
        {brief.licence ? (
          <p className="t-caption text-[var(--text-muted)]">
            {t("community.attribution.licence", { licence: brief.licence })}
          </p>
        ) : null}
        <p className="t-caption text-[var(--text-muted)]">{demoLabel}</p>
        <p className="t-caption flex items-center gap-1.5 text-[var(--text-muted)]">
          <Lock aria-hidden="true" className="size-3.5" strokeWidth={1.75} />
          {t("community.actions.noEffect")}
        </p>
      </section>

      <ShareSummaryDialog
        open={dialogOpen}
        summary={summary}
        title={t("community.summary.heading", { area: brief.area.label })}
        onClose={() => setDialogOpen(false)}
      />
    </div>
  );
}
