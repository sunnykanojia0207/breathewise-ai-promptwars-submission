"use client";

import { Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useLocale } from "@/components/providers/locale-provider";
import { cn } from "@/lib/cn";
import { useAiStatus, type AiRuntimeStatus } from "@/features/ai/ai-status";

/**
 * The label that makes generated text impossible to mistake for computed text
 * (AGENTS.md §5.9, DESIGN.md §13).
 *
 * Two rules are enforced here rather than by convention:
 *
 *  - the model identifier comes from `/api/health/ready`, never a literal;
 *  - `kind="generated"` with no configured model renders the *not configured*
 *    state instead, because a generated label without a model would be a claim
 *    this build cannot support.
 */

export type AiBadgeKind = "generated" | "fallback" | "not-configured";

export function AiBadge({
  kind = "generated",
  status,
  className,
}: {
  kind?: AiBadgeKind;
  /** Injected for tests and for surfaces that already know the status. */
  status?: AiRuntimeStatus;
  className?: string;
}) {
  const { t } = useLocale();
  const probed = useAiStatus();
  const runtime = status ?? probed;

  // A generated answer can only be labelled as generated when a model is really
  // configured. Otherwise the truthful state is "not configured".
  const effective: AiBadgeKind =
    kind === "generated" && !(runtime.state === "ready" && runtime.configured)
      ? "not-configured"
      : kind;

  if (effective === "fallback") {
    return (
      <Badge tone="neutral" data-ai="fallback" data-testid="ai-badge" className={className}>
        {t("ai.badge.fallback")}
      </Badge>
    );
  }

  if (effective === "not-configured") {
    return (
      <Badge
        tone="neutral"
        data-ai="not-configured"
        data-testid="ai-badge"
        className={cn("normal-case", className)}
      >
        <Sparkles aria-hidden="true" strokeWidth={1.75} />
        {t("ai.badge.notConfigured")}
      </Badge>
    );
  }

  return (
    <Badge tone="ai" data-ai="generated" data-testid="ai-badge" className={className}>
      <Sparkles aria-hidden="true" strokeWidth={1.75} />
      {t("ai.badge.generated")}
      {runtime.model ? (
        <span className="font-mono text-[0.625rem] normal-case tracking-normal opacity-80">
          {runtime.model}
        </span>
      ) : null}
    </Badge>
  );
}
