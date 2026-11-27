"use client";

import { Info } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import type { AbsenceReason } from "@/domain/evidence";
import type { MessageKey } from "@/lib/i18n";
import { cn } from "@/lib/cn";

const LABEL: Record<AbsenceReason, MessageKey> = {
  not_provided: "absence.notProvided",
  no_verified_factor: "absence.noVerifiedFactor",
  insufficient_input: "absence.insufficientInput",
  source_unavailable: "absence.sourceUnavailable",
  observation_expired: "absence.observationExpired",
  observation_in_future: "absence.observationInFuture",
  observation_invalid: "absence.observationInvalid",
  no_observation: "absence.noObservation",
};

const REASON: Record<AbsenceReason, MessageKey> = {
  not_provided: "reason.not_provided",
  no_verified_factor: "reason.no_verified_factor",
  insufficient_input: "reason.insufficient_input",
  source_unavailable: "reason.source_unavailable",
  observation_expired: "reason.observation_expired",
  observation_in_future: "reason.observation_in_future",
  observation_invalid: "reason.observation_invalid",
  no_observation: "reason.no_observation",
};

/**
 * The only way to render a missing value (DESIGN.md §16).
 * "Not available" (no defensible source) and "Not modelled" (deliberately not
 * computed) are different sentences, and the component cannot invent its own.
 */
export function AbsenceNote({ reason, className }: { reason: AbsenceReason; className?: string }) {
  const { t } = useLocale();
  return (
    <div
      className={cn(
        "flex items-start gap-2 rounded-[var(--radius-sm)] bg-[var(--bg-sunken)] px-3 py-2",
        className,
      )}
    >
      <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-[var(--text-muted)]" />
      <p className="t-sm text-[var(--text-secondary)]">
        <span className="font-semibold text-[var(--text-primary)]">{t(LABEL[reason])}.</span>{" "}
        {t(REASON[reason])}
      </p>
    </div>
  );
}
