"use client";

import { useEffect, useRef } from "react";
import { useLocale } from "@/components/providers/locale-provider";
import type { AiRuntimeStatus } from "@/features/ai/ai-status";
import { AnswerView } from "@/features/copilot/answer-view";
import type { CopilotTurn } from "@/features/copilot/use-copilot";

/**
 * The visible thread (Phase 3.7, OD-3.14).
 *
 * An ordered list of turns: the reader's question as a quiet right-aligned card, the
 * answer below it in the same frame every other AI surface uses. The turns exist in
 * this component's state and nowhere else — no storage, no server record — so a
 * reload really is an empty conversation, not a hidden one.
 *
 * Accessibility: exactly one live region is active, on the newest assistant turn, and
 * a new answer scrolls into view only when the reader is already near the bottom.
 * Nothing here steals focus: the composer keeps it.
 */
export function Conversation({
  turns,
  status,
  onRetry,
  pending,
  pendingLabel,
}: {
  turns: readonly CopilotTurn[];
  status?: AiRuntimeStatus;
  onRetry?: () => void;
  /** True while a request is in flight: a turn is about to be appended. */
  pending: boolean;
  pendingLabel: string;
}) {
  const { t } = useLocale();
  const end = useRef<HTMLDivElement | null>(null);
  const count = turns.length;

  useEffect(() => {
    if (count === 0) return;
    const node = end.current;
    if (!node || typeof node.scrollIntoView !== "function") return;
    node.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [count, pending]);

  const lastAnswerIndex = (() => {
    for (let index = turns.length - 1; index >= 0; index -= 1) {
      if (turns[index]?.role === "assistant") return index;
    }
    return -1;
  })();

  return (
    <div className="space-y-3">
      <ol data-testid="copilot-thread" className="space-y-4">
        {turns.map((turn, index) =>
          turn.role === "user" ? (
            <li key={turn.id} data-testid="copilot-turn-user" className="flex justify-end">
              <div className="max-w-[85%] rounded-[var(--radius-lg)] rounded-br-[var(--radius-sm)] border border-[var(--border-hairline)] bg-[var(--bg-sunken)] px-3.5 py-2">
                <p className="t-micro text-[var(--text-muted)]">{t("copilot.you")}</p>
                <p className="t-sm text-[var(--text-primary)] break-words">{turn.text}</p>
              </div>
            </li>
          ) : (
            <li key={turn.id} data-testid="copilot-turn-assistant" data-result={turn.result?.kind}>
              {turn.result ? (
                <AnswerView
                  result={turn.result}
                  {...(status ? { status } : {})}
                  live={index === lastAnswerIndex}
                  {...(onRetry ? { onRetry } : {})}
                />
              ) : null}
            </li>
          ),
        )}
        {pending ? (
          <li data-testid="copilot-turn-pending" role="status" className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="size-1.5 animate-pulse rounded-full bg-[var(--teal-600)] motion-reduce:animate-none"
            />
            <p className="t-caption text-[var(--text-muted)]">{pendingLabel}</p>
          </li>
        ) : null}
      </ol>
      <div ref={end} aria-hidden="true" className="h-px w-full" />
    </div>
  );
}
