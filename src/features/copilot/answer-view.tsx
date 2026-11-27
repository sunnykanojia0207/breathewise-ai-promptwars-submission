"use client";

import { useLocale } from "@/components/providers/locale-provider";
import type { AiRuntimeStatus } from "@/features/ai/ai-status";
import { AiSurface } from "@/features/ai/ai-surface";
import { AiUnavailable } from "@/features/ai/ai-unavailable";
import { EvidenceChips } from "@/features/ai/evidence-chips";
import { FallbackAnswer } from "@/features/ai/fallback-answer";
import { RefusalCard } from "@/features/ai/refusal-card";
import type { CopilotTurnResult } from "@/features/copilot/use-copilot";

/**
 * One assistant turn (Phase 3.7, OD-3.12).
 *
 * The component only ever receives a **validated** result — `readCopilotEnvelope`
 * has already decided which of the four shapes it is — so there is no branch here
 * that can render a partially-checked document. Model text is placed as text: the
 * contract has no field for markup, a URL or an entity, so nothing needs sanitising
 * and nothing can link out.
 *
 * Evidence chips are filtered twice before they appear: the server refuses an id
 * outside the bundle it built, and `readCopilotEnvelope` refuses an id outside the
 * selected scope. What is left is the ids that were genuinely supplied.
 */
export function AnswerView({
  result,
  status,
  live,
  onRetry,
}: {
  result: CopilotTurnResult;
  status?: AiRuntimeStatus;
  /** Only the newest turn announces itself. */
  live?: boolean;
  onRetry?: () => void;
}) {
  const { t } = useLocale();

  if (result.kind === "refusal") {
    return <RefusalCard reason={result.refusal.reason} />;
  }

  if (result.kind === "answer") {
    return (
      <AiSurface
        kind="generated"
        title={t("copilot.answer.heading")}
        {...(status ? { status } : {})}
        {...(live === undefined ? {} : { live })}
        footer={<EvidenceChips ids={result.evidenceIds} bundleIds={result.evidenceIds} />}
      >
        <p>{result.answer.directAnswer}</p>
        {result.answer.why.length > 0 ? (
          <ul className="space-y-1">
            {result.answer.why.map((item) => (
              <li key={item} className="flex gap-2">
                <span aria-hidden="true">·</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        ) : null}
        <p className="text-[var(--text-muted)]">{result.answer.limitation}</p>
      </AiSurface>
    );
  }

  if (result.kind === "fallback") {
    return (
      <div className="space-y-2">
        <FallbackAnswer
          fallback={result.fallback}
          bundleIds={result.evidenceIds}
          {...(status ? { status } : {})}
          {...(live === undefined ? {} : { live })}
        />
        {result.failureCode === "AI_DISABLED" ? null : (
          <AiUnavailable
            code={result.failureCode}
            {...(result.retryable && onRetry ? { onRetry } : {})}
          />
        )}
      </div>
    );
  }

  return (
    <AiUnavailable
      code={result.failureCode}
      {...(result.retryable && onRetry ? { onRetry } : {})}
    />
  );
}
