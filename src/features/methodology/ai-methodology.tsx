"use client";

import { Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useLocale } from "@/components/providers/locale-provider";
import { AiDisclosure } from "@/features/ai/ai-disclosure";
import { useAiStatus } from "@/features/ai/ai-status";
import type { MessageKey } from "@/lib/i18n";

/**
 * Methodology §AI (Phase 3.5, F11).
 *
 * A trust page, not a legal page. Eight answers, in the reader's language: which
 * model is configured, what deterministic code decides, what a model may explain,
 * what it cannot do, how guards and fallback work, what is sent or excluded, how to
 * use the app without AI, and how to report a wrong answer.
 *
 * Two things it must never do, and does not: claim a model is configured when the
 * readiness probe says otherwise, and claim accuracy, safety or measured quality.
 * The model identifier is read from `/api/health/ready`; with `AI_ENABLED=false`
 * that value is `null` and the page says so.
 */

const SECTIONS = [
  { title: "methodology.ai.deterministicTitle", body: "methodology.ai.deterministicBody" },
  { title: "methodology.ai.modelMayTitle", body: "methodology.ai.modelMayBody" },
  { title: "methodology.ai.modelCannotTitle", body: "methodology.ai.modelCannotBody" },
  { title: "methodology.ai.guardsTitle", body: "methodology.ai.guardsBody" },
  { title: "methodology.ai.withoutAiTitle", body: "methodology.ai.withoutAiBody" },
  { title: "methodology.ai.reportTitle", body: "methodology.ai.reportBody" },
] as const satisfies readonly { title: MessageKey; body: MessageKey }[];

export function AiMethodology() {
  const { t } = useLocale();
  const status = useAiStatus();
  const configured = status.state === "ready" && status.configured;
  const model = status.state === "ready" ? status.model : null;

  return (
    <section
      id="ai"
      aria-labelledby="methodology-ai-title"
      data-testid="methodology-ai"
      className="scroll-mt-24 space-y-5"
    >
      <div className="space-y-1.5">
        <h2 id="methodology-ai-title" className="t-h2 text-[var(--text-primary)]">
          {t("methodology.ai.title")}
        </h2>
        <p className="t-sm max-w-[68ch] text-[var(--text-secondary)]">
          {t("methodology.ai.intro")}
        </p>
      </div>

      <div className="space-y-4 rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--surface-ai)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="t-label text-[var(--text-primary)]">{t("methodology.ai.modelTitle")}</h3>
          <Badge tone="ai" data-testid="methodology-ai-status">
            <Sparkles aria-hidden="true" strokeWidth={1.75} />
            {configured ? t("settings.ai.statusOn") : t("settings.ai.statusOff")}
          </Badge>
        </div>
        <p className="t-sm text-[var(--text-secondary)]" data-testid="methodology-ai-model">
          {configured && model
            ? t("methodology.ai.modelConfigured", { model })
            : t("methodology.ai.modelNotConfigured")}
        </p>
        <p className="t-caption text-[var(--text-muted)]">
          {configured ? t("methodology.ai.enabledNote") : t("methodology.ai.disabledNote")}
        </p>
      </div>

      <dl className="grid gap-4 sm:grid-cols-2">
        {SECTIONS.map((section) => (
          <div
            key={section.title}
            className="space-y-1 rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4"
          >
            <dt className="t-label text-[var(--text-primary)]">{t(section.title)}</dt>
            <dd className="t-sm max-w-[62ch] text-[var(--text-secondary)]">{t(section.body)}</dd>
          </div>
        ))}
      </dl>

      {/* The page owns the data-use statement here (its own verified panel below),
          so the shared disclosure omits its copy of it: one fact, one place. */}
      <AiDisclosure householdIncluded={false} showDataUse={false} />

      <div className="space-y-1 rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-4">
        <p className="t-label text-[var(--text-primary)]">{t("methodology.ai.dataUseTitle")}</p>
        <p className="t-sm max-w-[70ch] text-[var(--text-secondary)]">
          {t("methodology.ai.dataUseBody")}
        </p>
        <p className="t-caption text-[var(--text-muted)]">{t("methodology.ai.dataUseSource")}</p>
        <p className="t-caption text-[var(--text-muted)]">{t("methodology.ai.reportHint")}</p>
      </div>
    </section>
  );
}
