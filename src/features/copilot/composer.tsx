"use client";

import { useEffect, useRef, type KeyboardEvent } from "react";
import { ArrowUp, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/components/providers/locale-provider";
import { MAX_QUESTION_LENGTH } from "@/contracts/ai/shared";
import { cn } from "@/lib/cn";

/**
 * The question composer (Phase 3.7).
 *
 * `Enter` sends and `Shift+Enter` breaks the line, which is the behaviour a chat
 * field is expected to have — but the field is a real `<form>`, so the keyboard path
 * (Tab to the field, type, Enter) works without the shortcut, and the submit button
 * is a real button.
 *
 * While a request is in flight the field is *disabled* rather than merely styled,
 * which removes the double-submit case at the source: there is nothing to press.
 * Stop is a separate control, because stopping a request is not cancelling an answer
 * that has already arrived.
 */

export function Composer({
  value,
  onChange,
  onSubmit,
  onStop,
  disabled,
  asking,
  disabledReason,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onStop: () => void;
  /** Scope unavailable, rate limited or a request in flight. */
  disabled: boolean;
  asking: boolean;
  /** Why the field is disabled, in the reader's language. Empty when it is not. */
  disabledReason?: string;
  className?: string;
}) {
  const { t } = useLocale();
  const textarea = useRef<HTMLTextAreaElement | null>(null);
  const refocus = useRef(false);
  const remaining = MAX_QUESTION_LENGTH - value.length;
  const tooShort = value.trim().length < 2;

  /**
   * The field is *disabled* while a request is in flight (so there is no double
   * submit), and a disabled element cannot hold focus. The caret is therefore
   * restored when the field becomes usable again — otherwise focus falls to `<body>`
   * and a keyboard reader loses their place the moment an answer arrives.
   */
  useEffect(() => {
    if (disabled || !refocus.current) return;
    refocus.current = false;
    textarea.current?.focus();
  }, [disabled]);

  function submit() {
    if (disabled || tooShort) return;
    refocus.current = true;
    onSubmit();
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  }

  return (
    <form
      data-testid="copilot-composer"
      className={cn(
        "space-y-2 rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3",
        className,
      )}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <label htmlFor="copilot-input" className="t-micro text-[var(--text-muted)]">
        {t("copilot.composer.label")}
      </label>
      <textarea
        id="copilot-input"
        ref={textarea}
        data-testid="copilot-input"
        rows={3}
        maxLength={MAX_QUESTION_LENGTH}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder={t("copilot.composer.placeholder")}
        aria-describedby="copilot-composer-hint"
        className={cn(
          "min-h-[4.5rem] w-full resize-y rounded-[var(--radius-md)] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-sm text-[var(--text-primary)]",
          "placeholder:text-[var(--text-muted)] focus-visible:border-[var(--border-ai)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--teal-600)]",
          "disabled:cursor-not-allowed disabled:bg-[var(--bg-sunken)] disabled:text-[var(--text-muted)]",
        )}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p id="copilot-composer-hint" className="t-caption max-w-[42ch] text-[var(--text-muted)]">
          {disabled && disabledReason ? disabledReason : t("copilot.composer.hint")}
        </p>
        <div className="flex items-center gap-2">
          <span
            data-testid="copilot-counter"
            data-remaining={remaining}
            className={cn(
              "t-caption tabular-nums",
              remaining < 50 ? "text-[var(--amber-700)]" : "text-[var(--text-muted)]",
            )}
          >
            {t("copilot.composer.count", { count: value.length, max: MAX_QUESTION_LENGTH })}
          </span>
          {asking ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onStop}
              data-testid="copilot-stop"
            >
              <Square aria-hidden="true" className="size-3.5" />
              {t("copilot.composer.stop")}
            </Button>
          ) : null}
          <Button
            type="submit"
            size="sm"
            disabled={disabled || tooShort}
            data-testid="copilot-send"
          >
            <ArrowUp aria-hidden="true" className="size-4" />
            {t("copilot.composer.send")}
          </Button>
        </div>
      </div>
    </form>
  );
}
