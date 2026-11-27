"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, Sparkles, Trash2 } from "lucide-react";
import { Illustration } from "@/components/art/illustration";
import { useLocale } from "@/components/providers/locale-provider";
import { Button } from "@/components/ui/button";
import type { CopilotScope } from "@/contracts/ai/copilot";
import type { EvidenceScope } from "@/contracts/ai/shared";
import { AiDisclosure } from "@/features/ai/ai-disclosure";
import { ScopeChip } from "@/features/ai/scope-chip";
import { useAiStatus } from "@/features/ai/ai-status";
import { Composer } from "@/features/copilot/composer";
import { Conversation } from "@/features/copilot/conversation";
import { RateLimitNotice } from "@/features/copilot/rate-limit-notice";
import { SuggestedPrompts, type CopilotSuggestions } from "@/features/copilot/suggested-prompts";
import { readCopilotScope } from "@/features/copilot/copilot-scope";
import { useCopilot } from "@/features/copilot/use-copilot";

/**
 * `/copilot` — AI-2, the conversation screen (Phase 3.7).
 *
 * A pushed full-height screen, not a tab and not a sheet: it needs browser-back and
 * deep links (`?scope=…`), and a route gives both for free.
 *
 * The screen keeps the promise the phase is built on: the reader can always see
 * **which** facts a question will use, the answer arrives as one validated document,
 * and nothing is written to storage. Everything that could overstate itself is
 * absent by construction rather than by careful wording — there is no streaming
 * text, no "thinking" animation, no model name when no model is configured, and no
 * way to ask about rooms or journeys in a build that cannot ground them.
 */
const SCOPE_EVIDENCE: Record<CopilotScope, readonly EvidenceScope[]> = {
  today: ["aq", "band", "rule"],
  community: ["aq", "band", "community"],
};

function Frame({ children }: { children: React.ReactNode }) {
  const { t } = useLocale();
  return (
    <div data-testid="copilot-screen" className="flex min-h-dvh flex-col bg-[var(--bg-canvas)]">
      <header className="sticky top-0 z-30 flex h-14 items-center gap-1 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 sm:px-4">
        <Link
          href="/"
          aria-label={t("copilot.back")}
          className="inline-flex size-10 items-center justify-center rounded-[var(--radius-md)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--action-ghost-hover)] hover:text-[var(--forest-700)]"
        >
          <ChevronLeft aria-hidden="true" className="size-5" />
        </Link>
        <div className="flex min-w-0 items-center gap-2">
          <Sparkles
            aria-hidden="true"
            className="size-4 text-[var(--teal-600)]"
            strokeWidth={1.75}
          />
          <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
            {t("copilot.title")}
          </p>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5 px-4 py-6 sm:px-6">
        {children}
      </main>
    </div>
  );
}

/** The unsupported-scope panel: explain, offer, wait for a choice. */
function UnsupportedScope({
  requested,
  onChoose,
}: {
  requested: string;
  onChoose: (scope: CopilotScope) => void;
}) {
  const { t } = useLocale();

  return (
    <div data-testid="copilot-unsupported" className="space-y-3">
      <section
        role="note"
        className="space-y-2 rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-5"
      >
        <h2 className="t-label text-[var(--text-primary)]">
          {t("copilot.scope.unsupported.title")}
        </h2>
        <p className="t-sm max-w-[62ch] text-[var(--text-secondary)]">
          {t("copilot.scope.unsupported.body", { requested })}
        </p>
      </section>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onChoose("today")}
          data-testid="copilot-choose-today"
        >
          {t("copilot.scope.unsupported.today")}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onChoose("community")}
          data-testid="copilot-choose-community"
        >
          {t("copilot.scope.unsupported.community")}
        </Button>
      </div>
    </div>
  );
}

function ScopeSwitcher({
  scope,
  onChange,
}: {
  scope: CopilotScope;
  onChange: (scope: CopilotScope) => void;
}) {
  const { t } = useLocale();
  const other: CopilotScope = scope === "today" ? "community" : "today";

  return (
    <div
      data-testid="copilot-scope-switcher"
      data-scope={scope}
      className="flex flex-wrap items-center gap-2"
    >
      <span className="t-micro text-[var(--text-muted)]">{t("copilot.scope.label")}</span>
      <span className="t-caption rounded-[var(--radius-pill)] border border-[var(--border-ai)] bg-[var(--surface-ai)] px-2.5 py-1 text-[var(--teal-700)]">
        {t(scope === "today" ? "copilot.scope.today" : "copilot.scope.community")}
      </span>
      <button
        type="button"
        onClick={() => onChange(other)}
        data-testid="copilot-scope-switch"
        className="t-caption rounded-[var(--radius-pill)] border border-[var(--border-hairline)] px-2.5 py-1 text-[var(--text-secondary)] underline-offset-2 hover:bg-[var(--action-ghost-hover)] hover:underline"
      >
        {t(other === "today" ? "copilot.scope.useToday" : "copilot.scope.useCommunity")}
      </button>
    </div>
  );
}

function CopilotThread({
  scope,
  facts,
  onChangeScope,
}: {
  scope: CopilotScope;
  facts: CopilotSuggestions | null;
  onChangeScope: (scope: CopilotScope) => void;
}) {
  const { t } = useLocale();
  const status = useAiStatus();
  const copilot = useCopilot({ scope });
  const [question, setQuestion] = useState("");
  const composerFocus = useRef<HTMLDivElement | null>(null);

  const rateLimited = copilot.rateLimit !== null && copilot.rateLimit.secondsRemaining > 0;
  const empty = copilot.turns.length === 0;

  function submit() {
    if (rateLimited) return;
    const text = question;
    setQuestion("");
    void copilot.ask(text);
  }

  function pick(prompt: string) {
    setQuestion(prompt);
  }

  function clear() {
    copilot.clear();
    setQuestion("");
    composerFocus.current?.querySelector<HTMLTextAreaElement>("textarea")?.focus();
  }

  return (
    <>
      <div className="space-y-1.5">
        <h1 className="t-h1 text-[var(--text-primary)]">{t("copilot.title")}</h1>
        <p className="t-body measure text-[var(--text-secondary)]">{t("copilot.subtitle")}</p>
      </div>

      <ScopeSwitcher scope={scope} onChange={onChangeScope} />

      <ScopeChip scopes={SCOPE_EVIDENCE[scope]} householdIncluded={copilot.householdIncluded} />

      {empty ? (
        <section
          data-testid="copilot-empty"
          className="space-y-3 rounded-[var(--radius-lg)] border border-[var(--border-ai)] bg-[var(--surface-ai)] p-5"
        >
          <Illustration name="ai-explanation-visual" className="w-[220px] max-w-full" />
          <div className="space-y-1">
            <h2 className="t-label text-[var(--teal-700)]">{t("copilot.intro.title")}</h2>
            <p className="t-sm max-w-[62ch] text-[var(--teal-700)]">{t("copilot.intro.body")}</p>
          </div>
        </section>
      ) : null}

      {empty ? (
        <SuggestedPrompts
          scope={scope}
          facts={facts}
          onPick={pick}
          disabled={copilot.asking || rateLimited}
        />
      ) : null}

      <details className="rounded-[var(--radius-md)] border border-[var(--border-hairline)] p-3">
        <summary className="t-caption cursor-pointer text-[var(--text-secondary)]">
          {t("copilot.disclosure.summary")}
        </summary>
        <AiDisclosure householdIncluded={copilot.householdIncluded} className="mt-3" />
      </details>

      {rateLimited && copilot.rateLimit ? (
        <RateLimitNotice seconds={copilot.rateLimit.secondsRemaining} />
      ) : null}

      <Conversation
        turns={copilot.turns}
        status={status}
        pending={copilot.asking}
        pendingLabel={t("copilot.asking")}
        {...(copilot.turns.some((turn) => turn.role === "assistant")
          ? { onRetry: copilot.retry }
          : {})}
      />

      {copilot.stopped ? (
        <p
          role="status"
          data-testid="copilot-stopped"
          className="t-caption text-[var(--text-muted)]"
        >
          {t("copilot.stopped")}
        </p>
      ) : null}

      <div className="mt-auto space-y-2">
        <div ref={composerFocus}>
          <Composer
            value={question}
            onChange={setQuestion}
            onSubmit={submit}
            onStop={copilot.stop}
            disabled={copilot.asking || rateLimited}
            asking={copilot.asking}
            disabledReason={
              rateLimited
                ? t("copilot.rate.body", { seconds: copilot.rateLimit?.secondsRemaining ?? 0 })
                : t("copilot.asking")
            }
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="t-caption max-w-[46ch] text-[var(--text-muted)]">
            {t("copilot.noPersistence")}
          </p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={clear}
            disabled={empty && question.length === 0}
            data-testid="copilot-clear"
          >
            <Trash2 aria-hidden="true" className="size-4" />
            {t("copilot.clear")}
          </Button>
        </div>
        <p className="t-caption text-[var(--text-muted)]">{t("footer.disclaimer")}</p>
      </div>
    </>
  );
}

export function CopilotScreen({
  requestedScope,
  facts,
}: {
  requestedScope?: string;
  facts: CopilotSuggestions | null;
}) {
  const { t } = useLocale();
  const state = readCopilotScope(requestedScope);
  const [scope, setScope] = useState<CopilotScope | null>(
    state.kind === "requested" ? state.scope : null,
  );

  if (scope === null) {
    const requested = state.kind === "unsupported" ? state.requested : "";
    return (
      <Frame>
        <div className="space-y-1.5">
          <h1 className="t-h1 text-[var(--text-primary)]">{t("copilot.title")}</h1>
          <p className="t-body measure text-[var(--text-secondary)]">{t("copilot.subtitle")}</p>
        </div>
        <UnsupportedScope requested={requested} onChoose={setScope} />
        {/* No question can be asked until a scope is chosen, and the field says so. */}
        <div className="mt-auto space-y-2">
          <Composer
            value=""
            onChange={() => undefined}
            onSubmit={() => undefined}
            onStop={() => undefined}
            disabled
            asking={false}
            disabledReason={t("copilot.scope.chooseFirst")}
          />
        </div>
      </Frame>
    );
  }

  return (
    <Frame>
      <CopilotThread key={scope} scope={scope} facts={facts} onChangeScope={setScope} />
    </Frame>
  );
}
