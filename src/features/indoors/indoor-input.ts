import {
  ROOM_MAX_M,
  ROOM_MIN_M,
  type IndoorHvac,
  type IndoorInput,
  type Room,
} from "@/contracts/indoor";
import type { Household } from "@/contracts/household";

/**
 * The screen's two pure helpers — the only place where DOM-free values are
 * turned into the domain's inputs.
 *
 * Rules:
 *  - nothing here decides which actions apply: `buildIndoorPlan` does;
 *  - the HVAC answer is passed through only when it exists, so "unanswered" is
 *    never coerced into "no";
 *  - a room is handed over only when all three dimensions are real numbers
 *    inside 0.5–20 m. A partial or invalid room becomes `null`, which
 *    `sizePurifier` reports as `missing: "room-dimensions"` instead of a size.
 */

export function householdToIndoorInput(household: Household, hvac: IndoorHvac | null): IndoorInput {
  return {
    kitchenExhaust: household.kitchenExhaust,
    hasPurifier: household.hasPurifier,
    indoorSources: household.indoorSources,
    ...(household.sensitiveMember ? { sensitiveMember: household.sensitiveMember } : {}),
    ...(hvac ? { hvac } : {}),
  };
}

export interface RoomDraft {
  lengthM: string;
  widthM: string;
  heightM: string;
}

export const EMPTY_ROOM_DRAFT: RoomDraft = { lengthM: "", widthM: "", heightM: "" };

export type RoomField = keyof RoomDraft;

/** `null` means "not a usable dimension", for any reason. */
export function parseDimension(raw: string): number | null {
  const normalised = raw.trim().replace(",", ".");
  if (normalised === "") return null;
  const value = Number(normalised);
  if (!Number.isFinite(value) || value < ROOM_MIN_M || value > ROOM_MAX_M) return null;
  return value;
}

export function roomFromDraft(draft: RoomDraft): Room | null {
  const lengthM = parseDimension(draft.lengthM);
  const widthM = parseDimension(draft.widthM);
  const heightM = parseDimension(draft.heightM);
  if (lengthM === null || widthM === null || heightM === null) return null;
  return { lengthM, widthM, heightM };
}

export type DimensionError = "number" | "range" | null;

/** Explains an unusable field to the reader. Empty is not an error, it is silence. */
export function dimensionError(raw: string): DimensionError {
  const normalised = raw.trim().replace(",", ".");
  if (normalised === "") return null;
  const value = Number(normalised);
  if (!Number.isFinite(value)) return "number";
  if (value < ROOM_MIN_M || value > ROOM_MAX_M) return "range";
  return null;
}

/** ACH is a target, so a finite number is enough — the domain clamps it. */
export function parseAch(raw: string): number | null {
  const normalised = raw.trim().replace(",", ".");
  if (normalised === "") return null;
  const value = Number(normalised);
  return Number.isFinite(value) ? value : null;
}
