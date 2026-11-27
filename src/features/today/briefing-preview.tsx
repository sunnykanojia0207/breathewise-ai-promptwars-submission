"use client";

import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import { Illustration } from "@/components/art/illustration";
import { AiBriefing } from "@/features/ai/ai-briefing";
import type { DataMode } from "@/contracts/air-quality";
import { copilotHref } from "@/lib/navigation";
import type { CurrentTodayView } from "@/domain/today";

/**
 * Today's briefing slot (Phase 3.6).
 *
 * The card is the frame: a title, the four-part briefing body, and the ways out.
 * The body itself is `AiBriefing`, which renders the deterministic briefing on the
 * server and replaces it only if a validated AI answer arrives — so the first paint
 * never waits for a model, and with `AI_ENABLED=false` it never asks for one.
 *
 * `factsId` is computed by the server page from the same view and passed down. The
 * briefing route recomputes it and rejects a mismatch with `400`, which is what
 * stops a request built for another day or area from being narrated.
 */
export function BriefingPreview({
  view,
  dataMode,
  factsId,
}: {
  view: CurrentTodayView;
  dataMode?: DataMode | undefined;
  factsId: string;
}) {
  const { t } = useLocale();

  return (
    <section
      aria-labelledby="briefing-heading"
      data-testid="briefing-preview"
      className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-raised)] sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="briefing-heading" className="t-h2 text-[var(--text-primary)]">
          {t("today.briefing.title")}
        </h2>
        <p className="t-caption text-[var(--text-muted)]" data-testid="briefing-sample-note">
          {t("evidence.demo.synthetic")}
        </p>
      </div>

      <div className="mt-3">
        <AiBriefing view={view} dataMode={dataMode} factsId={factsId} />
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
        <p className="t-caption min-w-0 text-pretty text-[var(--text-muted)]">
          {t("today.briefing.usedEvidence", { count: view.forecast.points.length })}
        </p>
        <Illustration
          name="family-walking"
          className="hidden w-[176px] shrink-0 sm:block lg:w-[196px]"
        />
      </div>

      <p className="t-caption mt-4 border-t border-[var(--border-hairline)] pt-4 text-[var(--text-muted)]">
        {t("today.briefing.note")}
      </p>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <p className="t-caption max-w-[62ch] text-[var(--text-muted)]">
          {t("today.briefing.methodologyNote")}
        </p>
        <Link
          href={copilotHref("today")}
          className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--border-ai)] bg-[var(--surface-ai)] px-3 text-[0.8125rem] font-medium text-[var(--teal-700)] transition-colors duration-[var(--motion-fast)] hover:bg-[var(--teal-100)]"
        >
          <Sparkles aria-hidden="true" className="size-4" strokeWidth={1.75} />
          {t("nav.copilot")}
          <ArrowRight aria-hidden="true" className="size-3.5" />
        </Link>
      </div>
    </section>
  );
}
