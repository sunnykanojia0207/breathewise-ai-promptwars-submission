"use client";

import { useId, type ReactNode } from "react";
import { useLocale } from "@/components/providers/locale-provider";
import { cn } from "@/lib/cn";
import { AiBadge } from "@/features/ai/ai-badge";
import type { AiRuntimeStatus } from "@/features/ai/ai-status";

/**
 * The frame every AI-written or AI-replaced block sits in (DESIGN.md §13).
 *
 * `kind` is structural, not cosmetic: a generated block is an AI-tinted card with
 * an `AiBadge`, a fallback is a sunken card with the "not AI" badge and a different
 * heading. The two can never look the same, which is what stops a fallback from
 * being read as model output — and the reverse.
 *
 * The body region is `aria-live="polite"`, so an answer that replaces a loading
 * state is announced once, without interrupting the reader.
 */

export function AiSurface({
  kind,
  status,
  title,
  children,
  footer,
  as: Tag = "section",
  live = true,
  className,
}: {
  kind: "generated" | "fallback";
  status?: AiRuntimeStatus;
  title?: string;
  children: ReactNode;
  footer?: ReactNode;
  as?: "section" | "div" | "article";
  /**
   * `false` for an answer that is already on screen and being scrolled past: a
   * conversation renders one live region, on the newest turn, so a re-render of an
   * old turn cannot announce itself again.
   */
  live?: boolean;
  className?: string;
}) {
  const { t } = useLocale();
  const headingId = useId();
  const heading =
    title ?? (kind === "fallback" ? t("ai.surface.labelFallback") : t("ai.surface.label"));

  return (
    <Tag
      data-ai={kind}
      data-testid="ai-surface"
      aria-labelledby={headingId}
      className={cn(
        "space-y-3 rounded-[var(--radius-lg)] border p-5",
        kind === "generated"
          ? "border-[var(--border-ai)] bg-[var(--surface-ai)]"
          : "border-[var(--border-hairline)] bg-[var(--bg-sunken)]",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={headingId} className="t-label text-[var(--text-primary)]">
          {heading}
        </h3>
        <AiBadge
          kind={kind === "fallback" ? "fallback" : "generated"}
          {...(status ? { status } : {})}
        />
      </div>
      <div
        {...(live ? { "aria-live": "polite" as const } : {})}
        data-testid="ai-answer-region"
        className="space-y-2 text-sm leading-relaxed text-[var(--text-secondary)]"
      >
        {children}
      </div>
      {footer ? <div className="space-y-2">{footer}</div> : null}
    </Tag>
  );
}
