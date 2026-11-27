"use client";

import { RotateCcw, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/components/providers/locale-provider";
import { cn } from "@/lib/cn";

/**
 * Errors say what happened, that nothing was changed, and the one thing to do
 * next. No stack traces, no red fills (DESIGN.md §16).
 */
export function ErrorState({
  title,
  body,
  onRetry,
  className,
}: {
  title?: string;
  body?: string;
  onRetry?: () => void;
  className?: string;
}) {
  const { t } = useLocale();
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-start gap-3 rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6",
        className,
      )}
    >
      <TriangleAlert
        aria-hidden="true"
        className="size-5 text-[var(--amber-600)]"
        strokeWidth={1.75}
      />
      <p className="t-h3 text-[var(--text-primary)]">{title ?? t("state.errorTitle")}</p>
      <p className="t-sm max-w-[60ch] text-[var(--text-secondary)]">
        {body ?? t("state.errorBody")}
      </p>
      {onRetry ? (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          <RotateCcw aria-hidden="true" />
          {t("state.retry")}
        </Button>
      ) : null}
    </div>
  );
}
