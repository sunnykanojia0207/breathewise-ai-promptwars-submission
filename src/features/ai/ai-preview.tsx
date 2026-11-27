"use client";

import { useLocale } from "@/components/providers/locale-provider";
import { ScopeChip } from "@/features/ai/scope-chip";

/**
 * A fixed example of an explanation's shape (Phase 3.7, OD-3.15).
 *
 * Until 3.6 this panel POSTed to `/api/ai/copilot`. That made a settings page the
 * first place a reader could spend the conversation's rate budget, and it put a
 * request behind a switch whose only job is to record a preference — which is
 * exactly the "a preference is not an activation" line this project holds itself to
 * (AGENTS §6, R-58). So the request is gone: this is static text, rendered from a
 * message key, with no `fetch`, no model client and no rate guard involved.
 *
 * What is left is the honest part: the label says **Example — not generated
 * output**, the wording is the app's own, and the scope chip describes what a real
 * request would be allowed to see. Nothing here claims to be produced by a model,
 * because in this build no model is configured.
 */
export function AiPreview() {
  const { t } = useLocale();

  return (
    <div data-testid="ai-preview" data-request="none" className="space-y-3">
      <div className="space-y-1">
        <h3 className="t-label text-[var(--text-primary)]">{t("ai.preview.title")}</h3>
        <p className="t-caption max-w-[62ch] text-[var(--text-muted)]">{t("ai.preview.body")}</p>
      </div>

      <ScopeChip scopes={["aq", "band", "rule"]} householdIncluded={false} />

      <div
        data-testid="ai-preview-example"
        className="space-y-1.5 rounded-[var(--radius-md)] border border-dashed border-[var(--border-ai)] bg-[var(--bg-canvas)] p-4"
      >
        <p className="t-micro text-[var(--teal-700)]">{t("ai.preview.exampleLabel")}</p>
        <p className="t-sm max-w-[62ch] text-[var(--text-secondary)]">
          {t("ai.preview.exampleBody")}
        </p>
        <p className="t-caption text-[var(--text-muted)]">{t("ai.preview.exampleFoot")}</p>
      </div>
    </div>
  );
}
