"use client";

import { useLocale } from "@/components/providers/locale-provider";
import type { FallbackAnswer as FallbackAnswerData } from "@/domain/ai-fallback";
import { AiSurface } from "@/features/ai/ai-surface";
import { EvidenceChips } from "@/features/ai/evidence-chips";
import type { AiRuntimeStatus } from "@/features/ai/ai-status";

/**
 * Deterministic fallback block (Phase 3.5).
 *
 * The reader must be able to tell, without reading a footnote, that no model wrote
 * this. Three things do that at once: the heading says "BreatheWise explanation
 * (not AI)", the surface is sunken rather than AI-tinted, and `data-ai="fallback"`
 * is on the container. It is deliberately **not** an error state: the content is
 * complete, just not narrated.
 */

export function FallbackAnswer({
  fallback,
  bundleIds = [],
  status,
  live,
}: {
  fallback: FallbackAnswerData;
  bundleIds?: readonly string[];
  status?: AiRuntimeStatus;
  /** `false` for an older turn in a conversation: only the newest answer announces. */
  live?: boolean;
}) {
  const { t } = useLocale();

  return (
    <AiSurface
      kind="fallback"
      title={t("ai.fallback.heading")}
      {...(status ? { status } : {})}
      {...(live === undefined ? {} : { live })}
      footer={
        <EvidenceChips
          ids={fallback.evidenceIds}
          bundleIds={bundleIds.length ? bundleIds : fallback.evidenceIds}
        />
      }
    >
      <p>{fallback.reason}</p>
      <p>{fallback.body}</p>
      <p className="text-[var(--text-muted)]">{fallback.limitation}</p>
    </AiSurface>
  );
}
