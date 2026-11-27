"use client";

import { useState } from "react";
import { PencilRuler, Ruler } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Illustration } from "@/components/art/illustration";
import { clampAch, sizePurifier } from "@/domain/indoor";
import {
  ACH_MAX,
  ACH_MIN,
  DEFAULT_ACH,
  type PurifierSizing,
  type SizingLimitationCode,
} from "@/contracts/indoor";
import {
  EMPTY_ROOM_DRAFT,
  dimensionError,
  parseAch,
  roomFromDraft,
  type RoomDraft,
  type RoomField,
} from "@/features/indoors/indoor-input";
import { formatDate, formatWithUnit, type MessageKey } from "@/lib/i18n";
import { cn } from "@/lib/cn";

const FIELDS: { field: RoomField; labelKey: MessageKey }[] = [
  { field: "lengthM", labelKey: "indoors.sizing.length" },
  { field: "widthM", labelKey: "indoors.sizing.width" },
  { field: "heightM", labelKey: "indoors.sizing.height" },
];

const LIMITATION: Record<SizingLimitationCode, MessageKey> = {
  "sizing-arithmetic": "indoors.sizing.limit.arithmetic",
  "ach-assumption": "indoors.sizing.limit.achAssumption",
  "not-a-measurement": "indoors.sizing.limit.notMeasurement",
  "single-room": "indoors.sizing.limit.singleRoom",
};

const INPUT =
  "h-10 w-full appearance-none rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm tabular-nums text-[var(--text-primary)] transition-colors duration-[var(--motion-fast)] hover:border-[var(--forest-300)] focus-visible:border-[var(--forest-500)] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none";

/**
 * Purifier sizing — the only place a number is computed on this page, and the only
 * place the reader supplies a measurement.
 *
 * Rules encoded here:
 *  - `sizePurifier` owns everything numeric. The component never multiplies, never
 *    rounds and never invents a size; a partial room is handed over as nothing;
 *  - the ACH field is a target, so out-of-range values reach the documented clamp
 *    instead of being blocked, and a clamp is shown in words;
 *  - room dimensions and ACH live in this component's state for the visit only —
 *    no storage key, no request, nothing to clear after leaving the page;
 *  - when the room is incomplete the panel says what is missing, and shows no
 *    placeholder number.
 */
export function PurifierSizing() {
  const { t, locale } = useLocale();
  const [draft, setDraft] = useState<RoomDraft>(EMPTY_ROOM_DRAFT);
  const [achInput, setAchInput] = useState(String(DEFAULT_ACH));

  const room = roomFromDraft(draft);
  const ach = parseAch(achInput);
  const sizing: PurifierSizing = sizePurifier({
    ...(room ? { room } : {}),
    ...(ach !== null ? { ach } : {}),
  });

  const errors = FIELDS.flatMap(({ field, labelKey }) => {
    const problem = dimensionError(draft[field]);
    if (problem === null) return [];
    return [
      {
        field,
        message:
          problem === "number"
            ? t("indoors.sizing.fieldNumber", { field: t(labelKey) })
            : t("indoors.sizing.fieldError", { field: t(labelKey) }),
      },
    ];
  });

  const isDirty =
    draft.lengthM !== "" ||
    draft.widthM !== "" ||
    draft.heightM !== "" ||
    achInput !== String(DEFAULT_ACH);

  function reset() {
    setDraft(EMPTY_ROOM_DRAFT);
    setAchInput(String(DEFAULT_ACH));
  }

  const sliderValue = ach === null ? DEFAULT_ACH : clampAch(ach);

  return (
    <section
      aria-labelledby="indoors-sizing-heading"
      data-testid="indoors-sizing"
      data-state={sizing.state}
      className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="inline-flex size-9 items-center justify-center rounded-[var(--radius-pill)] bg-[var(--bg-sunken)] text-[var(--text-secondary)]">
              <PencilRuler aria-hidden="true" className="size-4" strokeWidth={1.75} />
            </span>
            <h2 id="indoors-sizing-heading" className="t-h2 text-[var(--text-primary)]">
              {t("indoors.sizing.title")}
            </h2>
          </div>
          <p className="t-sm max-w-[68ch] text-[var(--text-secondary)]">
            {t("indoors.sizing.body")}
          </p>
        </div>
        <Badge tone="estimated" data-testid="sizing-basis-badge">
          {t("evidence.kind.estimated")}
        </Badge>
      </div>

      <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-8">
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            {FIELDS.map(({ field, labelKey }) => {
              const error = errors.find((entry) => entry.field === field);
              return (
                <div key={field} className="space-y-1">
                  <label
                    htmlFor={`sizing-${field}`}
                    className="t-label block text-[var(--text-primary)]"
                  >
                    {t(labelKey)}
                  </label>
                  <div className="relative">
                    <input
                      id={`sizing-${field}`}
                      name={field}
                      type="number"
                      inputMode="decimal"
                      step="0.1"
                      min={0.5}
                      max={20}
                      value={draft[field]}
                      onChange={(event) =>
                        setDraft((current) => ({ ...current, [field]: event.target.value }))
                      }
                      aria-invalid={error ? true : undefined}
                      aria-describedby={error ? "sizing-errors" : undefined}
                      className={cn(INPUT, "pr-7", error && "border-[var(--clay-600)]")}
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-[var(--text-muted)]"
                    >
                      m
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="space-y-2">
            <label htmlFor="sizing-ach" className="t-label block text-[var(--text-primary)]">
              {t("indoors.sizing.ach")}
            </label>
            <div className="flex items-center gap-3">
              <input
                id="sizing-ach"
                name="ach"
                type="number"
                inputMode="decimal"
                step="0.1"
                min={ACH_MIN}
                max={ACH_MAX}
                value={achInput}
                onChange={(event) => setAchInput(event.target.value)}
                aria-describedby="sizing-ach-help"
                className={cn(INPUT, "w-24 shrink-0")}
              />
              <input
                type="range"
                min={ACH_MIN}
                max={ACH_MAX}
                step="0.1"
                value={sliderValue}
                onChange={(event) => setAchInput(event.target.value)}
                aria-label={t("indoors.sizing.achSlider")}
                aria-describedby="sizing-ach-help"
                className="h-1.5 w-full cursor-pointer appearance-none rounded-[var(--radius-pill)] bg-[var(--forest-100)] accent-[var(--forest-600)]"
              />
            </div>
            <p id="sizing-ach-help" className="t-caption text-[var(--text-muted)]">
              {t("indoors.sizing.achHelp")}
            </p>
          </div>

          <div
            role="alert"
            id="sizing-errors"
            className="t-caption space-y-1 text-[var(--clay-700)]"
          >
            {errors.map((error) => (
              <p key={error.field}>{error.message}</p>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button variant="ghost" size="sm" onClick={reset} disabled={!isDirty}>
              {t("indoors.sizing.clear")}
            </Button>
            <p className="t-caption text-[var(--text-muted)]">{t("indoors.sizing.sessionNote")}</p>
          </div>
        </div>

        {sizing.state === "available" ? (
          <div
            data-testid="sizing-result"
            data-state="available"
            aria-live="polite"
            className="rounded-[var(--radius-md)] border border-[var(--forest-100)] bg-[var(--forest-50)] p-4 sm:p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="t-micro uppercase text-[var(--forest-700)]">
                  {t("indoors.sizing.cadr")}
                </p>
                <p
                  data-testid="sizing-cadr"
                  className="t-h1 mt-1 tabular-nums text-[var(--text-primary)]"
                >
                  {formatWithUnit(sizing.requiredCadr, sizing.formula.cadrUnit, locale, 2)}
                </p>
              </div>
              <Illustration name="air-purifier" className="w-12 shrink-0 sm:w-14" />
            </div>

            <dl className="mt-4 grid gap-2 border-t border-[var(--forest-100)] pt-3">
              <div className="flex items-baseline justify-between gap-3">
                <dt className="t-caption text-[var(--text-secondary)]">
                  {t("indoors.sizing.volume")}
                </dt>
                <dd className="t-caption tabular-nums text-[var(--text-primary)]">
                  {formatWithUnit(sizing.volumeM3, sizing.formula.volumeUnit, locale, 2)}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <dt className="t-caption text-[var(--text-secondary)]">
                  {t("indoors.sizing.achUsed")}
                </dt>
                <dd
                  className="t-caption tabular-nums text-[var(--text-primary)]"
                  data-testid="sizing-ach-used"
                >
                  {formatWithUnit(sizing.ach, "ACH", locale, 1)}
                </dd>
              </div>
            </dl>

            {sizing.achClamped ? (
              <p
                data-testid="sizing-ach-clamped"
                className="t-caption mt-2 rounded-[var(--radius-sm)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[var(--text-secondary)]"
              >
                {t("indoors.sizing.achClamped", { ach: sizing.ach })}
              </p>
            ) : null}

            <ul className="mt-4 space-y-1.5">
              {sizing.limitationCodes.map((code) => (
                <li
                  key={code}
                  className="t-caption flex gap-2 text-[var(--text-secondary)] before:mt-[0.45rem] before:size-1 before:shrink-0 before:rounded-full before:bg-[var(--forest-300)] before:content-['']"
                >
                  {t(LIMITATION[code])}
                </li>
              ))}
            </ul>

            <p className="t-caption mt-3 text-[var(--text-secondary)]">
              {t("indoors.sizing.checkRating")}
            </p>
          </div>
        ) : (
          <div
            data-testid="sizing-result"
            data-state="unavailable"
            className="flex flex-col items-start gap-3 rounded-[var(--radius-md)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-sunken)] p-4 sm:p-5"
          >
            <Ruler
              aria-hidden="true"
              className="size-5 text-[var(--forest-400)]"
              strokeWidth={1.75}
            />
            <div className="space-y-1">
              <p className="t-h3 text-[var(--text-primary)]">
                {t("indoors.sizing.unavailableTitle")}
              </p>
              <p className="t-sm max-w-[52ch] text-[var(--text-secondary)]">
                {t("indoors.sizing.unavailableBody")}
              </p>
            </div>
          </div>
        )}
      </div>

      {sizing.state === "available" ? (
        <div className="mt-5 grid gap-3 border-t border-[var(--border-hairline)] pt-4 sm:grid-cols-2 sm:gap-6">
          <div className="space-y-1">
            <p className="t-micro uppercase text-[var(--text-muted)]">
              {t("indoors.sizing.formula")}
            </p>
            <p className="t-caption break-words text-[var(--text-secondary)]">
              {sizing.formula.expression}
            </p>
          </div>
          <p className="t-caption text-[var(--text-muted)] sm:text-right">
            {t("indoors.sizing.source")}:{" "}
            <a
              href={sizing.source.url}
              target="_blank"
              rel="noreferrer noopener"
              className="text-[var(--text-secondary)] underline decoration-[var(--border-strong)] underline-offset-2 hover:text-[var(--forest-700)]"
            >
              {sizing.source.publisher}: {sizing.source.title}
            </a>{" "}
            · {t("indoors.plan.retrieved", { date: formatDate(sizing.source.retrievedAt, locale) })}
          </p>
        </div>
      ) : null}
    </section>
  );
}
