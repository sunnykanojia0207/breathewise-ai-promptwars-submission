"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Check, Copy, Share2, X } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import { Button } from "@/components/ui/button";

type Status = "idle" | "copied" | "copyFailed" | "shareFailed";

/**
 * The review step, and the single text that is copied or shared.
 *
 * The summary arrives already composed by `formatShareSummary` (domain), so this
 * component cannot add, drop or reorder a line. It only shows it, copies it, or
 * hands the same string to `navigator.share`.
 *
 * The fallback is not a second way to write the text: the full summary is always
 * in the read-only textarea, so a blocked clipboard turns into "select all", never
 * into a lost summary. A cancelled share sheet is a normal outcome and produces no
 * error message.
 */
export function ShareSummaryDialog({
  open,
  summary,
  title,
  onClose,
}: {
  open: boolean;
  summary: string;
  title: string;
  onClose: () => void;
}) {
  const { t } = useLocale();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  // `navigator.share` does not exist on the server. A store read (not an effect)
  // gives the server `false` and the browser the real answer after hydration.
  const canShare = useSyncExternalStore(
    () => () => {},
    () => typeof navigator !== "undefined" && typeof navigator.share === "function",
    () => false,
  );

  function close() {
    setStatus("idle");
    onClose();
  }

  useEffect(() => {
    const element = dialogRef.current;
    if (!element) return;
    if (open && !element.open) {
      if (typeof element.showModal === "function") element.showModal();
      else element.setAttribute("open", "");
    }
    if (!open && element.open) {
      if (typeof element.close === "function") element.close();
      else element.removeAttribute("open");
    }
  }, [open]);

  function selectAll() {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);
  }

  async function copy() {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("clipboard unavailable");
      await navigator.clipboard.writeText(summary);
      setStatus("copied");
    } catch {
      setStatus("copyFailed");
      selectAll();
    }
  }

  async function share() {
    try {
      await navigator.share({ title, text: summary });
      setStatus("idle");
    } catch (error) {
      // A cancelled share sheet is not a failure.
      if (error instanceof DOMException && error.name === "AbortError") return;
      setStatus("shareFailed");
    }
  }

  // The dialog is the viewport-bounded box: it never grows past the visible area, the
  // header and the action row stay pinned, and only the middle region scrolls. Sizing
  // the textarea alone against `vh` was the old bug — it ignored the space the header
  // and the buttons had already taken, so on a short viewport (or at 200 % zoom) the
  // actions were pushed off-screen and the final lines could not be reached.
  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="share-summary-title"
      data-testid="share-dialog"
      className="m-auto max-h-[calc(100dvh-1rem)] w-[min(680px,calc(100vw-1rem))] flex-col overflow-hidden open:flex rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0 text-[var(--text-primary)] backdrop:bg-[rgb(20_32_28/0.45)]"
      onClose={close}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[var(--border-hairline)] p-4 sm:gap-4 sm:p-5">
        <div className="min-w-0">
          <h2 id="share-summary-title" className="t-h3 text-[var(--text-primary)]">
            {t("community.dialog.title")}
          </h2>
          <p className="t-caption mt-1 max-w-[56ch] text-[var(--text-secondary)]">
            {t("community.dialog.intro")}
          </p>
        </div>
        <button
          type="button"
          onClick={close}
          aria-label={t("community.dialog.close")}
          className="rounded-[var(--radius-sm)] p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--action-ghost-hover)] hover:text-[var(--forest-700)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--forest-600)]"
        >
          <X aria-hidden="true" className="size-4" strokeWidth={2} />
        </button>
      </div>

      {/*
       * Everything below the title lives in one scroll region. The dialog itself is
       * viewport-bounded and never scrolls, so no control can be pushed off-screen:
       * when space is tight the region scrolls, and the textarea keeps its own
       * scroll for the summary itself.
       */}
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-4 sm:p-5">
        <label
          htmlFor="share-summary-text"
          className="t-label block shrink-0 text-[var(--text-secondary)]"
        >
          {t("community.dialog.textLabel")}
        </label>
        <textarea
          id="share-summary-text"
          ref={textareaRef}
          readOnly
          value={summary}
          rows={10}
          spellCheck={false}
          data-testid="share-summary-text"
          className="t-caption block h-[clamp(7rem,36dvh,22rem)] w-full shrink-0 resize-y overflow-auto rounded-[var(--radius-md)] border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-3 leading-relaxed text-[var(--text-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--forest-600)]"
        />

        <p
          role="status"
          aria-live="polite"
          className="t-caption min-h-4 shrink-0 text-[var(--text-secondary)]"
        >
          {status === "copied"
            ? t("community.dialog.copied")
            : status === "copyFailed"
              ? t("community.dialog.copyFailed")
              : status === "shareFailed"
                ? t("community.dialog.shareFailed")
                : ""}
        </p>

        <div className="flex flex-wrap gap-2 border-t border-[var(--border-hairline)] pt-3 [&>*]:max-w-full [&>*]:min-w-0 [&>*]:whitespace-normal">
          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={copy}
            data-testid="copy-summary"
          >
            {status === "copied" ? (
              <Check aria-hidden="true" strokeWidth={2} />
            ) : (
              <Copy aria-hidden="true" strokeWidth={1.75} />
            )}
            {t("community.dialog.copy")}
          </Button>
          {status === "copyFailed" ? (
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={selectAll}
              data-testid="select-all-summary"
            >
              {t("community.dialog.selectAll")}
            </Button>
          ) : null}
          {canShare ? (
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={share}
              data-testid="native-share"
            >
              <Share2 aria-hidden="true" strokeWidth={1.75} />
              {t("community.dialog.share")}
            </Button>
          ) : null}
          <Button type="button" variant="ghost" size="md" onClick={close} data-testid="close-share">
            {t("community.dialog.close")}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
