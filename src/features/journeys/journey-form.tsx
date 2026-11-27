"use client";

import { useMemo, useState } from "react";
import { ArrowRight, CalendarPlus, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/components/providers/locale-provider";
import {
  DURATION_MAX_MINUTES,
  MAX_ANCHOR_DISTANCE_MINUTES,
  type JourneyCompareInput,
  type JourneyMode,
} from "@/contracts/journey";
import { ModeChoice } from "@/features/journeys/mode-choice";
import { MODE_LABEL } from "@/features/journeys/journey-copy";
import {
  buildJourneyInput,
  emptyJourneyForm,
  type JourneyFormError,
  type JourneyFormField,
  type JourneyFormState,
} from "@/features/journeys/journey-input";
import { cn } from "@/lib/cn";

const INPUT =
  "h-10 w-full appearance-none rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)] transition-colors duration-[var(--motion-fast)] hover:border-[var(--forest-300)] focus-visible:border-[var(--forest-500)] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none";

const FIELD_LABEL = "t-label block text-[var(--text-primary)]";

export interface JourneyFormProps {
  defaults: { date: string; time: string };
  coverage: { fromLocalDate: string; fromLocalTime: string } | null;
  pending: boolean;
  onCompare: (input: JourneyCompareInput) => void;
}

/**
 * The trip form. It holds only user facts — a departure instant, a distance, one
 * optional duration and optional fares — and it never derives a forecast value.
 *
 * The departure is India-local by construction: the date and time inputs are
 * encoded with `indiaDepartureIso` (+05:30) instead of `Date`'s implicit timezone
 * conversion, so the hour a reader types is the hour the server compares.
 */
export function JourneyForm({ defaults, coverage, pending, onCompare }: JourneyFormProps) {
  const { t } = useLocale();
  const [form, setForm] = useState<JourneyFormState>(() => emptyJourneyForm(defaults));
  const [errors, setErrors] = useState<JourneyFormError[]>([]);

  const errorFor = useMemo(
    () => (field: JourneyFormField, mode?: JourneyMode) =>
      errors.find((error) => error.field === field && error.mode === mode) ?? null,
    [errors],
  );

  const modeError = errorFor("modes");
  const uniqueErrorKeys = useMemo(
    () => Array.from(new Set(errors.map((error) => error.messageKey))),
    [errors],
  );

  function update(patch: Partial<JourneyFormState>) {
    setForm((current) => ({ ...current, ...patch }));
  }

  function prefill() {
    if (!coverage) return;
    setForm({
      date: coverage.fromLocalDate,
      time: coverage.fromLocalTime,
      distanceKm: "4",
      minutes: "30",
      modes: ["walk", "bus"],
      fares: {},
    });
    setErrors([]);
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = buildJourneyInput(form);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors([]);
    onCompare(result.input);
  }

  const selectedModes = (
    ["walk", "cycle", "two-wheeler", "bus", "train", "metro", "car"] as const
  ).filter((mode) => form.modes.includes(mode));

  return (
    <form
      noValidate
      onSubmit={submit}
      aria-label={t("journeys.a11y.form")}
      data-testid="journey-form"
      className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="t-h2 text-[var(--text-primary)]">{t("journeys.form.title")}</h2>
          <p className="t-sm mt-1.5 max-w-[62ch] text-[var(--text-secondary)]">
            {t("journeys.form.body")}
          </p>
        </div>
        {coverage ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={prefill}
            data-testid="journey-prefill"
            title={t("journeys.form.prefillHint")}
          >
            <CalendarPlus aria-hidden="true" />
            {t("journeys.form.prefill")}
          </Button>
        ) : null}
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor="journey-date" className={FIELD_LABEL}>
            {t("journeys.form.date")}
          </label>
          <input
            id="journey-date"
            data-testid="journey-date"
            type="date"
            value={form.date}
            onChange={(event) => update({ date: event.target.value })}
            aria-invalid={errorFor("date") ? true : undefined}
            aria-describedby={errorFor("date") ? "journey-date-error" : "journey-date-hint"}
            className={cn(INPUT, errorFor("date") && "border-[var(--clay-600)]")}
          />
          <p id="journey-date-hint" className="t-caption text-[var(--text-muted)]">
            {t("journeys.form.indiaTimeHint")}
          </p>
          {errorFor("date") ? (
            <p id="journey-date-error" className="t-caption text-[var(--clay-700)]">
              {t(errorFor("date")!.messageKey)}
            </p>
          ) : null}
        </div>

        <div className="space-y-1">
          <label htmlFor="journey-time" className={FIELD_LABEL}>
            {t("journeys.form.time")}
          </label>
          <input
            id="journey-time"
            data-testid="journey-time"
            type="time"
            value={form.time}
            onChange={(event) => update({ time: event.target.value })}
            aria-invalid={errorFor("time") ? true : undefined}
            aria-describedby={errorFor("time") ? "journey-time-error" : "journey-date-hint"}
            className={cn(INPUT, errorFor("time") && "border-[var(--clay-600)]")}
          />
          {errorFor("time") ? (
            <p id="journey-time-error" className="t-caption text-[var(--clay-700)]">
              {t(errorFor("time")!.messageKey)}
            </p>
          ) : null}
        </div>

        <div className="space-y-1">
          <label htmlFor="journey-distance" className={FIELD_LABEL}>
            {t("journeys.form.distance")}
          </label>
          <div className="relative">
            <input
              id="journey-distance"
              data-testid="journey-distance"
              type="number"
              inputMode="decimal"
              step="0.1"
              min={0.1}
              max={100}
              value={form.distanceKm}
              onChange={(event) => update({ distanceKm: event.target.value })}
              aria-invalid={errorFor("distance") ? true : undefined}
              aria-describedby={errorFor("distance") ? "journey-distance-error" : undefined}
              className={cn(INPUT, "pr-10", errorFor("distance") && "border-[var(--clay-600)]")}
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-[var(--text-muted)]"
            >
              {t("journeys.form.distanceSuffix")}
            </span>
          </div>
          {errorFor("distance") ? (
            <p id="journey-distance-error" className="t-caption text-[var(--clay-700)]">
              {t(errorFor("distance")!.messageKey)}
            </p>
          ) : null}
        </div>

        <div className="space-y-1">
          <label htmlFor="journey-duration" className={FIELD_LABEL}>
            {t("journeys.form.duration")}
          </label>
          <input
            id="journey-duration"
            data-testid="journey-duration"
            type="number"
            inputMode="numeric"
            step="1"
            min={0}
            max={DURATION_MAX_MINUTES}
            value={form.minutes}
            onChange={(event) => update({ minutes: event.target.value })}
            aria-invalid={errorFor("minutes") ? true : undefined}
            aria-describedby={
              errorFor("minutes") ? "journey-duration-error" : "journey-duration-hint"
            }
            className={cn(INPUT, errorFor("minutes") && "border-[var(--clay-600)]")}
          />
          <p id="journey-duration-hint" className="t-caption text-[var(--text-muted)]">
            {t("journeys.form.durationHint")}
          </p>
          {errorFor("minutes") ? (
            <p id="journey-duration-error" className="t-caption text-[var(--clay-700)]">
              {t(errorFor("minutes")!.messageKey)}
            </p>
          ) : null}
        </div>
      </div>

      <fieldset className="mt-5 space-y-2 border-0 p-0">
        <legend className={FIELD_LABEL}>{t("journeys.form.modes")}</legend>
        <p id="journey-modes-hint" className="t-caption text-[var(--text-muted)]">
          {t("journeys.form.modesHint")}{" "}
          <span aria-live="polite">
            {t("journeys.form.modesCount", { count: form.modes.length })}
          </span>
        </p>
        <ModeChoice
          value={form.modes}
          onChange={(modes) => update({ modes })}
          describedBy={modeError ? "journey-modes-error" : "journey-modes-hint"}
          invalid={Boolean(modeError)}
        />
        {modeError ? (
          <p id="journey-modes-error" className="t-caption text-[var(--clay-700)]">
            {t(modeError.messageKey)}
          </p>
        ) : null}
      </fieldset>

      {selectedModes.length > 0 ? (
        <div className="mt-5 space-y-3" data-testid="journey-fares">
          <p className="t-label text-[var(--text-primary)]">{t("journeys.modes.cost")}</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {selectedModes.map((mode) => {
              const fareError = errorFor("fares", mode);
              return (
                <div key={mode} className="space-y-1">
                  <label
                    htmlFor={`journey-fare-${mode}`}
                    className="t-caption text-[var(--text-primary)]"
                  >
                    {t("journeys.form.fare", { mode: t(MODE_LABEL[mode]) })}
                  </label>
                  <input
                    id={`journey-fare-${mode}`}
                    data-testid={`journey-fare-${mode}`}
                    type="number"
                    inputMode="decimal"
                    step="0.5"
                    min={0}
                    max={10000}
                    value={form.fares[mode] ?? ""}
                    onChange={(event) =>
                      update({ fares: { ...form.fares, [mode]: event.target.value } })
                    }
                    aria-invalid={fareError ? true : undefined}
                    aria-describedby={fareError ? `journey-fare-${mode}-error` : undefined}
                    className={cn(INPUT, "tabular-nums", fareError && "border-[var(--clay-600)]")}
                  />
                  {fareError ? (
                    <p
                      id={`journey-fare-${mode}-error`}
                      className="t-caption text-[var(--clay-700)]"
                    >
                      {t(fareError.messageKey)}
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>
          <p className="t-caption text-[var(--text-muted)]">{t("journeys.form.fareHint")}</p>
        </div>
      ) : null}

      {errors.length > 0 ? (
        <div
          id="journey-form-errors"
          role="alert"
          data-testid="journey-form-errors"
          className="mt-5 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-sunken)] px-3 py-2"
        >
          <p className="t-caption flex items-center gap-2 font-semibold text-[var(--text-primary)]">
            <TriangleAlert aria-hidden="true" className="size-4 text-[var(--amber-600)]" />
            {t("journeys.form.errorsTitle")}
          </p>
          <ul className="mt-1 space-y-0.5 text-[var(--text-secondary)]">
            {uniqueErrorKeys.map((key) => (
              <li key={key} className="t-caption">
                {t(key)}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending} data-testid="journey-submit">
          {t("journeys.form.submit")}
          <ArrowRight aria-hidden="true" />
        </Button>
        <p className="t-caption text-[var(--text-muted)]">
          {t("journeys.form.anchorLimit", { minutes: MAX_ANCHOR_DISTANCE_MINUTES })}
        </p>
      </div>
    </form>
  );
}
