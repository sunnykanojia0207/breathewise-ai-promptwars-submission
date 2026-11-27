"use client";

import { ExternalLink } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import type { MessageKey } from "@/lib/i18n";

/**
 * Methodology §live data.
 *
 * The trust page has to answer the questions a sceptical reader asks about a live
 * provider: who produced this, where exactly, what it is not, how it is averaged,
 * how often it changes, what happens when it fails, and what a missing value
 * means. Each answer is a sentence of record, not a marketing line, and each one
 * matches a rule the code actually implements.
 */

const SECTIONS = [
  { title: "methodology.live.providerTitle", body: "methodology.live.providerBody" },
  { title: "methodology.live.modelTitle", body: "methodology.live.modelBody" },
  { title: "methodology.live.indicesTitle", body: "methodology.live.indicesBody" },
  { title: "methodology.live.averagingTitle", body: "methodology.live.averagingBody" },
  { title: "methodology.live.cadenceTitle", body: "methodology.live.cadenceBody" },
  { title: "methodology.live.failureTitle", body: "methodology.live.failureBody" },
  { title: "methodology.live.missingTitle", body: "methodology.live.missingBody" },
] as const satisfies readonly { title: MessageKey; body: MessageKey }[];

export function LiveDataMethodology() {
  const { t } = useLocale();

  return (
    <section
      id="live-data"
      aria-labelledby="methodology-live-title"
      data-testid="methodology-live"
      className="scroll-mt-24 space-y-5"
    >
      <header>
        <h2 id="methodology-live-title" className="t-h2 text-[var(--text-primary)]">
          {t("methodology.live.title")}
        </h2>
        <p className="t-body measure mt-2 text-[var(--text-secondary)]">
          {t("methodology.live.subtitle")}
        </p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2">
        {SECTIONS.map((section) => (
          <article
            key={section.title}
            className="rounded-[var(--radius-md)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4"
          >
            <h3 className="t-h3 text-[var(--text-primary)]">{t(section.title)}</h3>
            <p className="t-sm mt-1.5 text-[var(--text-secondary)]">{t(section.body)}</p>
          </article>
        ))}

        <article className="rounded-[var(--radius-md)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:col-span-2">
          <h3 className="t-h3 text-[var(--text-primary)]">
            {t("methodology.live.attributionTitle")}
          </h3>
          <p className="t-sm mt-1.5 text-[var(--text-secondary)]">
            {t("methodology.live.attributionBody")}
          </p>
          <p className="t-sm mt-3 flex flex-wrap items-center gap-3">
            <a
              className="inline-flex items-center gap-1 underline decoration-[var(--border-strong)] underline-offset-2 hover:text-[var(--text-primary)]"
              href="https://open-meteo.com/"
              target="_blank"
              rel="noreferrer noopener"
            >
              {t("live.attribution")}
              <ExternalLink aria-hidden="true" className="size-3" strokeWidth={2} />
            </a>
            <a
              className="underline decoration-[var(--border-strong)] underline-offset-2 hover:text-[var(--text-primary)]"
              href="https://open-meteo.com/en/terms"
              target="_blank"
              rel="noreferrer noopener"
            >
              {t("live.terms")}
            </a>
          </p>
        </article>
      </div>
    </section>
  );
}
