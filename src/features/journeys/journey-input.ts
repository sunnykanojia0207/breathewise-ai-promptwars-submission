import {
  DISTANCE_MAX_KM,
  DISTANCE_MIN_KM,
  DURATION_MAX_MINUTES,
  FARE_MAX_INR,
  FARE_MIN_INR,
  MAX_ANCHOR_DISTANCE_MINUTES,
  MODES_MAX,
  MODES_MIN,
  journeyCompareInputSchema,
  type JourneyCompareInput,
  type JourneyMode,
} from "@/contracts/journey";
import { indiaDateTime, indiaDepartureIso } from "@/domain/journey";
import type { MessageKey } from "@/lib/i18n";

/**
 * Form → request body, with no arithmetic the contract does not already own.
 *
 * The departure date and time are India-local values encoded through
 * `indiaDepartureIso` (+05:30), never through the browser's implicit timezone
 * conversion — a reader in another country still compares the Mumbai hour they
 * typed. The result is validated by `journeyCompareInputSchema`, so the browser
 * cannot send anything the server would reject differently.
 */

export interface JourneyFormState {
  /** `YYYY-MM-DD`, India-local, straight from `<input type="date">`. */
  date: string;
  /** `HH:mm`, India-local, straight from `<input type="time">`. */
  time: string;
  distanceKm: string;
  minutes: string;
  modes: JourneyMode[];
  fares: Partial<Record<JourneyMode, string>>;
}

export type JourneyFormField = "date" | "time" | "distance" | "minutes" | "modes" | "fares";

export interface JourneyFormError {
  field: JourneyFormField;
  mode?: JourneyMode;
  messageKey: MessageKey;
}

export type JourneyFormResult =
  { ok: true; input: JourneyCompareInput } | { ok: false; errors: JourneyFormError[] };

export function emptyJourneyForm(defaults?: { date?: string; time?: string }): JourneyFormState {
  return {
    date: defaults?.date ?? "",
    time: defaults?.time ?? "",
    distanceKm: "",
    minutes: "",
    modes: [],
    fares: {},
  };
}

/** `"4"`, `"4.5"`, `"4,5"` → 4 / 4.5; anything else → `null` (never NaN). */
function parseNumber(value: string): number | null {
  const trimmed = value.trim().replace(",", ".");
  if (trimmed === "") return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * A date like 2026-02-30 parses as March 2nd in JavaScript, so the constructed
 * instant is read back and compared: an impossible calendar date is rejected
 * instead of silently moving the journey.
 */
function departureIso(date: string, time: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  if (!/^\d{2}:\d{2}$/.test(time)) return null;
  const iso = indiaDepartureIso(date, time);
  const roundTrip = indiaDateTime(iso);
  return roundTrip.date === date && roundTrip.time === time ? iso : null;
}

export function buildJourneyInput(form: JourneyFormState): JourneyFormResult {
  const errors: JourneyFormError[] = [];

  const dateShape = /^\d{4}-\d{2}-\d{2}$/.test(form.date);
  const timeShape = /^\d{2}:\d{2}$/.test(form.time);

  if (form.date === "") {
    errors.push({ field: "date", messageKey: "journeys.error.dateRequired" });
  } else if (!dateShape) {
    errors.push({ field: "date", messageKey: "journeys.error.dateInvalid" });
  }

  if (form.time === "") {
    errors.push({ field: "time", messageKey: "journeys.error.timeRequired" });
  } else if (!timeShape) {
    errors.push({ field: "time", messageKey: "journeys.error.timeInvalid" });
  }

  const departureAt = dateShape && timeShape ? departureIso(form.date, form.time) : null;
  if (departureAt === null && dateShape && timeShape) {
    // Shaped like a date but not a real one: 2026-02-30 must not become 2 March.
    errors.push({ field: "date", messageKey: "journeys.error.dateInvalid" });
  }

  const distance = parseNumber(form.distanceKm);
  if (distance === null) {
    errors.push({ field: "distance", messageKey: "journeys.error.distanceRequired" });
  } else if (distance < DISTANCE_MIN_KM || distance > DISTANCE_MAX_KM) {
    errors.push({ field: "distance", messageKey: "journeys.error.distanceRange" });
  }

  const minutes = form.minutes.trim() === "" ? undefined : parseNumber(form.minutes);
  if (minutes !== undefined && (minutes === null || !Number.isInteger(minutes))) {
    errors.push({ field: "minutes", messageKey: "journeys.error.durationInvalid" });
  } else if (typeof minutes === "number" && (minutes < 0 || minutes > DURATION_MAX_MINUTES)) {
    errors.push({ field: "minutes", messageKey: "journeys.error.durationRange" });
  }

  if (form.modes.length < MODES_MIN) {
    errors.push({ field: "modes", messageKey: "journeys.error.modesTooFew" });
  } else if (form.modes.length > MODES_MAX) {
    errors.push({ field: "modes", messageKey: "journeys.error.modesTooMany" });
  } else if (new Set(form.modes).size !== form.modes.length) {
    errors.push({ field: "modes", messageKey: "journeys.error.modesDuplicate" });
  }

  const fares: Partial<Record<JourneyMode, number>> = {};
  for (const mode of form.modes) {
    const raw = form.fares[mode]?.trim() ?? "";
    if (raw === "") continue;
    const amount = parseNumber(raw);
    if (amount === null || amount < FARE_MIN_INR || amount > FARE_MAX_INR) {
      errors.push({ field: "fares", mode, messageKey: "journeys.error.fareRange" });
      continue;
    }
    fares[mode] = amount;
  }

  if (errors.length > 0 || departureAt === null || distance === null) {
    return { ok: false, errors };
  }

  const candidate = {
    departureAt,
    distanceKm: distance,
    modes: form.modes,
    ...(typeof minutes === "number" ? { minutes } : {}),
    ...(Object.keys(fares).length > 0 ? { fares } : {}),
  };

  // The contract is the last word: if this fails, the form state and the schema
  // disagree, which is a bug rather than something to patch around.
  const parsed = journeyCompareInputSchema.safeParse(candidate);
  if (!parsed.success) {
    return { ok: false, errors: [{ field: "modes", messageKey: "journeys.error.rejected" }] };
  }

  return { ok: true, input: parsed.data };
}

/** Re-exported for the copy that explains the limit; the number lives in the contract. */
export { MAX_ANCHOR_DISTANCE_MINUTES };
