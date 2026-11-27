"use client";

import { Clock } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";

/**
 * The rate-limit notice (Phase 3.7).
 *
 * A `429` is the one failure a reader can act on, so it gets a number instead of a
 * shrug: the seconds come from the response's own `Retry-After`, and the composer
 * stays disabled until they run out. Nothing here counts down on behalf of the
 * server — when the countdown reaches zero the reader may try again, and the next
 * request is the server's decision again.
 *
 * It is `role="status"` rather than an alert: a limit is information, not an error
 * that must interrupt what someone is typing.
 */
export function RateLimitNotice({ seconds }: { seconds: number }) {
  const { t } = useLocale();

  return (
    <div
      role="status"
      data-testid="copilot-rate-notice"
      data-seconds={seconds}
      className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-3"
    >
      <Clock
        aria-hidden="true"
        className="mt-0.5 size-4 shrink-0 text-[var(--forest-600)]"
        strokeWidth={1.75}
      />
      <div className="space-y-0.5">
        <p className="t-label text-[var(--text-primary)]">{t("copilot.rate.title")}</p>
        <p className="t-caption max-w-[54ch] text-[var(--text-secondary)]">
          {t("copilot.rate.body", { seconds })}
        </p>
      </div>
    </div>
  );
}
