"use client";

import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/components/providers/locale-provider";
import type { AiFailureCode } from "@/contracts/errors";
import { cn } from "@/lib/cn";

/**
 * "AI could not answer" (Phase 3.5).
 *
 * Not an error page and not a dead end: it names the code that came back, promises
 * (truthfully) that the deterministic explanation is complete, and offers one retry
 * when a retry could help. It never suggests that consenting would have prevented
 * the failure, because in this build nothing would have.
 */

const RETRYABLE: readonly AiFailureCode[] = [
  "AI_TIMEOUT",
  "RATE_LIMITED",
  "PROVIDER_UNAVAILABLE",
  "AIR_QUALITY_UNAVAILABLE",
];

export function AiUnavailable({
  code,
  onRetry,
  className,
}: {
  code?: AiFailureCode;
  onRetry?: () => void;
  className?: string;
}) {
  const { t } = useLocale();
  const canRetry = onRetry !== undefined && (code === undefined || RETRYABLE.includes(code));

  return (
    <section
      role="status"
      data-ai="unavailable"
      data-testid="ai-unavailable"
      className={cn(
        "space-y-2 rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5",
        className,
      )}
    >
      <h3 className="t-label text-[var(--text-primary)]">{t("ai.unavailable.title")}</h3>
      <p className="t-sm max-w-[62ch] text-[var(--text-secondary)]">{t("ai.unavailable.body")}</p>
      {code ? (
        <p className="t-caption font-mono text-[var(--text-muted)]">
          {t("ai.unavailable.code", { code })}
        </p>
      ) : null}
      {canRetry ? (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          <RotateCcw aria-hidden="true" />
          {t("ai.unavailable.retry")}
        </Button>
      ) : null}
    </section>
  );
}
