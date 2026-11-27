import { z } from "zod";

/**
 * Household + preference contracts (docs/DATABASE.md §2, docs/SECURITY.md §4).
 *
 * Privacy rules encoded here rather than hoped for:
 *  - closed enums only: no name, no age, no address, no diagnosis, no free text;
 *  - one coarse sensitivity flag instead of a "children at home" field, so no
 *    child-specific data exists at all (ADR-026);
 *  - versioned (`v: 1`) and strict, so an unknown shape is discarded rather than
 *    half-read;
 *  - everything is stored in this browser only. Nothing in this module touches
 *    the network, and no server route reads it.
 */

export const AREAS = ["mumbai", "navi-mumbai", "thane"] as const;
export const FOCUS = ["outdoor", "indoor", "cost"] as const;
export const TRAVEL = ["walk", "two-wheeler", "car", "bus", "train"] as const;
export const KITCHEN_EXHAUST = ["yes", "sometimes", "no"] as const;
export const INDOOR_SOURCES = [
  "incense",
  "candles",
  "mosquito-coils",
  "wood-coal",
  "none",
] as const;
/** `prefer-not-to-say` is a real answer and must not be coerced to `no`. */
export const SENSITIVE_MEMBER = ["yes", "no", "prefer-not-to-say"] as const;

export type Area = (typeof AREAS)[number];
export type Focus = (typeof FOCUS)[number];
export type Travel = (typeof TRAVEL)[number];
export type KitchenExhaust = (typeof KITCHEN_EXHAUST)[number];
export type IndoorSource = (typeof INDOOR_SOURCES)[number];
export type SensitiveMember = (typeof SENSITIVE_MEMBER)[number];

const savedAt = z
  .string()
  .refine((value) => !Number.isNaN(Date.parse(value)), "must be a valid ISO timestamp");

export const householdSchema = z
  .object({
    v: z.literal(1),
    savedAt,
    kitchenExhaust: z.enum(KITCHEN_EXHAUST),
    hasPurifier: z.boolean(),
    indoorSources: z
      .array(z.enum(INDOOR_SOURCES))
      .min(1)
      .max(INDOOR_SOURCES.length)
      .refine((values) => new Set(values).size === values.length, "no duplicate sources")
      .refine(
        (values) => !values.includes("none") || values.length === 1,
        '"none" cannot be combined with a real source',
      ),
    sensitiveMember: z.enum(SENSITIVE_MEMBER).optional(),
  })
  .strict();

export const profileSchema = z
  .object({
    v: z.literal(1),
    savedAt,
    area: z.enum(AREAS),
    focus: z.enum(FOCUS),
    travel: z.enum(TRAVEL),
  })
  .strict();

export type Household = z.infer<typeof householdSchema>;
export type Profile = z.infer<typeof profileSchema>;

/** What a form writes; the store adds `v` and `savedAt`. */
export type HouseholdDraft = Omit<Household, "v" | "savedAt">;
export type ProfileDraft = Omit<Profile, "v" | "savedAt">;

export function parseHousehold(raw: unknown): Household | null {
  const parsed = householdSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export function parseProfile(raw: unknown): Profile | null {
  const parsed = profileSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}
