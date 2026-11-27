"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, Sparkles, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/components/providers/locale-provider";
import { useConsent } from "@/components/providers/consent-provider";
import { cn } from "@/lib/cn";
import { AiDisclosure } from "@/features/ai/ai-disclosure";
import { AiPreview } from "@/features/ai/ai-preview";
import { useAiStatus } from "@/features/ai/ai-status";

/**
 * Settings → AI narration (Phase 3.5).
 *
 * The two switches are **preferences, not activation controls**. Saving one writes a
 * browser-local answer and nothing else: no SDK is constructed, no request leaves the
 * page and `AI_ENABLED=false` still decides whether a model may run at all. The card
 * says that in plain words, because a switch that looks like a power button and is
 * not one would be the most misleading control in the product.
 *
 * Consent semantics (ADR-030):
 *  - both default off;
 *  - household sharing is offerable only while narration is on;
 *  - turning narration off also clears household sharing, so no dormant permission
 *    survives a withdrawal;
 *  - nothing here is a modal, and "use without AI" is a complete path.
 */

type Notice = "saved" | "save-error" | "withdrawn" | null;

export function AiConsent() {
  const { t } = useLocale();
  const { status, snapshot, setConsent, withdrawConsent } = useConsent();
  const aiStatus = useAiStatus();
  const [notice, setNotice] = useState<Notice>(null);
  const [withdrawnCount, setWithdrawnCount] = useState(0);

  const ready = status === "ready";
  const narrationOn = snapshot.aiNarration;
  const householdOn = snapshot.shareHouseholdContext;
  const configured = aiStatus.state === "ready" && aiStatus.configured;

  function apply(patch: { aiNarration?: boolean; shareHouseholdContext?: boolean }) {
    const result = setConsent(patch);
    setNotice(result.ok ? "saved" : "save-error");
  }

  function toggleNarration() {
    const next = !narrationOn;
    // Withdrawal cascades: a household permission that cannot apply must not sit
    // in storage waiting to be re-activated by a later click on the other switch.
    apply(next ? { aiNarration: true } : { aiNarration: false, shareHouseholdContext: false });
  }

  function toggleHousehold() {
    if (!narrationOn) return;
    apply({ shareHouseholdContext: !householdOn });
  }

  function withdraw() {
    const existed = snapshot.consent ? 1 : 0;
    const result = withdrawConsent();
    setWithdrawnCount(existed);
    setNotice(result.ok ? "withdrawn" : "save-error");
  }

  return (
    <section
      id="ai-consent"
      aria-labelledby="settings-ai-title"
      data-testid="settings-ai"
      className="scroll-mt-24 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 id="settings-ai-title" className="t-h2 text-[var(--text-primary)]">
            {t("settings.ai.title")}
          </h2>
          <p className="t-sm max-w-[62ch] text-[var(--text-secondary)]">
            {t("settings.ai.subtitle")}
          </p>
        </div>
        <Badge tone="ai" data-testid="settings-ai-status">
          <Sparkles aria-hidden="true" strokeWidth={1.75} />
          {configured ? t("settings.ai.statusOn") : t("settings.ai.statusOff")}
        </Badge>
      </div>

      <p
        data-testid="settings-ai-disabled-note"
        className={
          configured
            ? "t-sm max-w-[70ch] rounded-[var(--radius-sm)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-[var(--text-secondary)]"
            : "t-sm max-w-[70ch] rounded-[var(--radius-sm)] border border-[var(--amber-100)] bg-[var(--surface-caution)] px-3 py-2 text-[var(--amber-700)]"
        }
      >
        {configured
          ? t("settings.ai.statusEnabledExplain")
          : t("settings.ai.statusDisabledExplain")}
      </p>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-4 rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <ConsentSwitch
            id="consent-ai-narration"
            label={t("settings.ai.narrationTitle")}
            description={t("settings.ai.narrationBody")}
            checked={narrationOn}
            disabled={!ready}
            onChange={toggleNarration}
          />
          <div className="border-t border-[var(--border-hairline)] pt-4">
            <ConsentSwitch
              id="consent-household"
              label={t("settings.ai.householdTitle")}
              description={
                narrationOn ? t("settings.ai.householdBody") : t("settings.ai.householdBlocked")
              }
              checked={narrationOn && householdOn}
              disabled={!ready || !narrationOn}
              onChange={toggleHousehold}
            />
          </div>

          <div
            role="status"
            aria-live="polite"
            data-testid="settings-ai-notice"
            className="t-caption min-h-[1.25rem] text-[var(--text-secondary)]"
          >
            {notice === "saved" ? t("settings.ai.saved") : null}
            {notice === "withdrawn"
              ? t("settings.ai.withdrawnCount", { count: withdrawnCount })
              : null}
            {notice === "save-error" ? t("settings.ai.saveError") : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={withdraw}
              disabled={!ready || !snapshot.consent}
              data-testid="settings-ai-withdraw"
            >
              <X aria-hidden="true" />
              {t("settings.ai.withdraw")}
            </Button>
            <p className="t-caption text-[var(--text-muted)]">{t("settings.ai.clearHandled")}</p>
          </div>
        </div>

        <div className="space-y-4 rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--surface-ai)] p-5">
          <div className="space-y-1">
            <p className="t-label text-[var(--text-primary)]">{t("settings.ai.useWithoutAi")}</p>
            <p className="t-caption max-w-[62ch] text-[var(--text-secondary)]">
              {t("settings.ai.useWithoutAiBody")}
            </p>
          </div>
          <p className="t-caption text-[var(--text-muted)]">{t("settings.ai.neverSent")}</p>
          <p className="t-caption text-[var(--text-muted)]">{t("settings.ai.body")}</p>
          <Link
            href="/methodology"
            className="t-sm inline-flex items-center gap-1 text-[var(--forest-700)] underline underline-offset-2 hover:text-[var(--forest-800)]"
          >
            {t("settings.ai.methodologyLink")}
            <Check aria-hidden="true" className="size-3.5" />
          </Link>
        </div>
      </div>

      <AiDisclosure householdIncluded={narrationOn && householdOn} />

      <div className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
        <AiPreview />
      </div>
    </section>
  );
}

/**
 * A real switch: `role="switch"` on a native button, so Space/Enter and focus come
 * from the platform, `aria-checked` states the value, and the disabled state is
 * announced rather than merely styled. The explanation beside it is the label's
 * description, so a screen reader reads what the preference means, not just its name.
 */
function ConsentSwitch({
  id,
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  disabled: boolean;
  onChange: () => void;
}) {
  const labelId = `${id}-label`;
  const descriptionId = `${id}-description`;

  return (
    <div className="flex items-start justify-between gap-4">
      <div className="space-y-1">
        <p id={labelId} className="t-label text-[var(--text-primary)]">
          {label}
        </p>
        <p id={descriptionId} className="t-caption max-w-[52ch] text-[var(--text-secondary)]">
          {description}
        </p>
      </div>
      <button
        type="button"
        id={id}
        role="switch"
        aria-checked={checked}
        aria-labelledby={labelId}
        aria-describedby={descriptionId}
        disabled={disabled}
        onClick={onChange}
        data-testid={id}
        className={cn(
          "relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-[var(--radius-pill)] border transition-colors",
          "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--forest-600)]",
          checked
            ? "border-[var(--forest-600)] bg-[var(--forest-600)]"
            : "border-[var(--border-strong)] bg-[var(--bg-sunken)]",
          disabled ? "cursor-not-allowed border-dashed opacity-45 saturate-0" : "cursor-pointer",
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "inline-block size-4 rounded-full bg-[var(--bg-surface)] shadow-sm transition-transform",
            checked ? "translate-x-6" : "translate-x-1",
          )}
        />
      </button>
    </div>
  );
}
