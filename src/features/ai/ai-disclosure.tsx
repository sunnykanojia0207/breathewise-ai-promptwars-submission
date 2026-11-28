"use client";

import { useLocale } from "@/components/providers/locale-provider";
import { useAiStatus } from "@/features/ai/ai-status";
import type { MessageKey } from "@/lib/i18n";

/**
 * What a request would carry and what it never carries (Phase 3.5 acceptance 2).
 *
 * The list is the same one the context builder enforces (`src/services/ai/context.ts`),
 * so the copy cannot drift from the code without a reader noticing. Household facts
 * appear in the "would be sent" column only when the household preference is on —
 * a reader with it off must not read a promise that their answers travel.
 */

const SENT: readonly { key: MessageKey; needsHousehold?: boolean }[] = [
  { key: "ai.disclosure.sent.airQuality" },
  { key: "ai.disclosure.sent.rules" },
  { key: "ai.disclosure.sent.question" },
  { key: "ai.disclosure.sent.household", needsHousehold: true },
];

const NEVER: readonly MessageKey[] = [
  "ai.disclosure.never.ledger",
  "ai.disclosure.never.rooms",
  "ai.disclosure.never.identity",
  "ai.disclosure.never.storage",
];

export function AiDisclosure({
  householdIncluded = false,
  showDataUse = true,
  className,
}: {
  householdIncluded?: boolean;
  showDataUse?: boolean;
  className?: string;
}) {
  const { t } = useLocale();
  // The status line was a fixture-era sentence ("none of this has left this
  // browser"). It is only true in a build that cannot call a model, so it now
  // follows the same probe the badge uses instead of asserting a state.
  const runtime = useAiStatus();
  const configured = runtime.state === "ready" && runtime.configured;

  return (
    <div data-testid="ai-disclosure" className={className}>
      <p className="t-label text-[var(--text-primary)]">{t("ai.disclosure.title")}</p>
      <p className="t-caption mt-1 text-[var(--text-muted)]">{t("ai.disclosure.intro")}</p>

      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        <div>
          <p className="t-micro text-[var(--text-muted)]">{t("ai.disclosure.sentHeading")}</p>
          <ul className="mt-2 space-y-1.5">
            {SENT.filter((item) => !item.needsHousehold || householdIncluded).map((item) => (
              <li key={item.key} className="t-caption flex gap-2 text-[var(--text-secondary)]">
                <span
                  aria-hidden="true"
                  className="mt-[0.35rem] size-1 rounded-full bg-[var(--teal-600)]"
                />
                <span>{t(item.key)}</span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="t-micro text-[var(--text-muted)]">{t("ai.disclosure.neverHeading")}</p>
          <ul className="mt-2 space-y-1.5">
            {NEVER.map((key) => (
              <li key={key} className="t-caption flex gap-2 text-[var(--text-secondary)]">
                <span
                  aria-hidden="true"
                  className="mt-[0.35rem] size-1 rounded-full bg-[var(--ink-300)]"
                />
                <span>{t(key)}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <p className="t-caption mt-3 rounded-[var(--radius-sm)] bg-[var(--bg-sunken)] p-2 text-[var(--text-secondary)]">
        {t(configured ? "ai.disclosure.live" : "ai.disclosure.disabled")}
      </p>

      {showDataUse ? (
        <div className="mt-2 space-y-1">
          <p className="t-caption text-[var(--text-muted)]">{t("ai.disclosure.freeTier")}</p>
          <p className="t-caption text-[var(--text-muted)]">{t("ai.disclosure.freeTierSource")}</p>
        </div>
      ) : null}
    </div>
  );
}
