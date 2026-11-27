import { z } from "zod";
import { INDOOR_SOURCES, KITCHEN_EXHAUST, SENSITIVE_MEMBER } from "@/contracts/household";
import type { MessageKey } from "@/lib/i18n";

/**
 * Indoor air contracts (Phase 3.1-a, docs/PHASE_3_PLAN.md §6, ADR-028).
 *
 * Three facts are encoded here rather than hoped for:
 *
 *  1. The action set is closed. An action id that is not in `INDOOR_ACTION_IDS`
 *     cannot be produced by the engine, rendered by a component, narrated by a
 *     model, or added by a later edit to the JSON without this file changing.
 *  2. There is no field anywhere for an effectiveness number. Not a percentage,
 *     not a reduction, not a "clears in N minutes". The only numbers in a plan
 *     are an instruction duration on two actions and the arithmetic in sizing.
 *  3. Room dimensions are a sizing *input*, never a stored fact: they are
 *     session-only (OD-3.3) and this contract has no place to persist them.
 */

export const INDOOR_TIERS = ["free", "low-cost", "equipment"] as const;
export type IndoorTier = (typeof INDOOR_TIERS)[number];

export const INDOOR_EFFORT = ["low", "medium", "high"] as const;
export type IndoorEffort = (typeof INDOOR_EFFORT)[number];

/**
 * Closed action vocabulary. Adding or renaming an id is a contract change, and a
 * test asserts this tuple matches `data/reference/indoor-actions.json` exactly.
 */
export const INDOOR_ACTION_IDS = [
  "free/exhaust-every-cook",
  "free/reduce-indoor-burning",
  "free/air-out-when-cleaner",
  "free/close-windows-when-outdoor-poor",
  "free/keep-smoke-away-from-sleeper",
  "free/smoke-outdoors",
  "low-cost/hvac-filter",
  "low-cost/replace-cleaner-filter",
  "low-cost/clean-exhaust-grille",
  "equipment/portable-air-cleaner",
  "equipment/outdoor-vented-exhaust",
] as const;
export type IndoorActionId = (typeof INDOOR_ACTION_IDS)[number];

/** Closed source vocabulary: every action cites one of these, and only these. */
export const INDOOR_SOURCE_IDS = [
  "epa-iaq-strategies",
  "epa-pm-sources",
  "epa-air-cleaners",
  "epa-cooking-strategies",
  "who-household-air-pollution",
] as const;
export type IndoorSourceId = (typeof INDOOR_SOURCE_IDS)[number];

/** Why a sizing number exists and what it is not. Codes, never English prose. */
export const SIZING_LIMITATION_CODES = [
  "sizing-arithmetic",
  "ach-assumption",
  "not-a-measurement",
  "single-room",
] as const;
export type SizingLimitationCode = (typeof SIZING_LIMITATION_CODES)[number];

/** The indoor section has no sensor. This notice is always present (AGENTS.md §5.4). */
export const INDOOR_NOTICE_CODES = ["no-indoor-sensor"] as const;
export type IndoorNoticeCode = (typeof INDOOR_NOTICE_CODES)[number];

/**
 * Whether the home has a ducted heating/cooling system that takes a filter.
 *
 * Asked on the Indoors screen for the current visit only and **never persisted**:
 * it is an eligibility fact for one action, not a household attribute worth
 * keeping. "not-sure" is a real answer and, like a missing answer, hides the
 * filter action rather than guessing.
 */
export const INDOOR_HVAC = ["yes", "no", "not-sure"] as const;
export type IndoorHvac = (typeof INDOOR_HVAC)[number];

export const ROOM_MIN_M = 0.5;
export const ROOM_MAX_M = 20;
export const ACH_MIN = 1;
export const ACH_MAX = 12;
/** A target air-exchange rate to size against, not a measurement of the room. */
export const DEFAULT_ACH = 4.9;

export const SIZING_FORMULA = {
  id: "cadr-from-volume-ach",
  expression: "CADR (m³/h) = room volume (m³) × ACH (air changes per hour)",
  volumeUnit: "m³",
  cadrUnit: "m³/h",
} as const;

const messageKey = z
  .string()
  .regex(
    /^indoors\.(action\.[a-zA-Z]+\.(title|why)|why\.[a-zA-Z]+)$/,
    "must be an indoor copy key",
  );

const roomDimension = z
  .number()
  .finite("must be a number")
  .min(ROOM_MIN_M, `must be at least ${ROOM_MIN_M} m`)
  .max(ROOM_MAX_M, `must be at most ${ROOM_MAX_M} m`);

/** Optional room measurements. All three or nothing: a partial room is unusable. */
export const roomSchema = z
  .object({
    lengthM: roomDimension,
    widthM: roomDimension,
    heightM: roomDimension,
  })
  .strict();

export type Room = z.infer<typeof roomSchema>;

/**
 * What the plan is built from: the household answers we already hold locally.
 * Room dimensions are deliberately absent — the plan does not depend on them,
 * and a value that is not needed is a value that cannot leak.
 */
export const indoorInputSchema = z
  .object({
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
    hvac: z.enum(INDOOR_HVAC).optional(),
  })
  .strict();

export type IndoorInput = z.infer<typeof indoorInputSchema>;

/**
 * Sizing input: optional room, optional ACH.
 *
 * `ach` is **not** range-checked here on purpose. The documented policy is that a
 * finite number is clamped into 1-12 by `clampAch`, a missing value uses the 4.9
 * base, and a non-finite value is replaced by that base. Rejecting out-of-range
 * ACH at the schema would make the clamp unreachable and turn an ACH of 15 into a
 * validation error the reader cannot act on. Room dimensions are different: a
 * room that is missing or invalid is a typed absence, never a guessed size.
 */
export const purifierSizingInputSchema = z
  .object({
    room: roomSchema.optional(),
    ach: z.number().optional(),
  })
  .strict();

export type PurifierSizingInput = z.infer<typeof purifierSizingInputSchema>;

const indoorActionShape = z
  .object({
    id: z.enum(INDOOR_ACTION_IDS),
    tier: z.enum(INDOOR_TIERS),
    titleKey: messageKey,
    whyKey: messageKey,
    effort: z.enum(INDOOR_EFFORT),
    minutes: z.number().int().positive().nullable(),
    sourceId: z.enum(INDOOR_SOURCE_IDS),
    evidenceId: z.string().regex(/^indoor\.[a-z0-9./-]+$/, "must be an indoor evidence id"),
  })
  .strict();

/** An action's id must name the tier it sits in: `free/...` can never be equipment. */
export const indoorActionSchema = indoorActionShape.refine(
  (action) => action.id.startsWith(`${action.tier}/`),
  { message: "action id must be prefixed with its own tier" },
);

export type IndoorPlanAction = z.infer<typeof indoorActionSchema>;

const countPlanActions = (plan: { groups: { actions: unknown[] }[] }): number =>
  plan.groups.reduce((total, group) => total + group.actions.length, 0);

/**
 * A plan is ordered free -> low-cost -> equipment, repeats no tier, keeps each
 * action in its own tier, lists each action once, and reports the exact number of
 * rows it contains. The engine satisfies all five by construction; the schema
 * exists so a hand-built plan (or a future refactor) cannot.
 */
export const indoorPlanSchema = z
  .object({
    groups: z
      .array(
        z
          .object({
            tier: z.enum(INDOOR_TIERS),
            actions: z.array(indoorActionSchema).min(1),
          })
          .strict(),
      )
      .min(1)
      .max(INDOOR_TIERS.length),
    noticeCodes: z.array(z.enum(INDOOR_NOTICE_CODES)).min(1),
    actionCount: z.number().int().positive(),
  })
  .strict()
  .refine((plan) => new Set(plan.groups.map((group) => group.tier)).size === plan.groups.length, {
    message: "a tier must not appear in two groups",
  })
  .refine(
    (plan) =>
      plan.groups.every(
        (group, index) =>
          index === 0 ||
          INDOOR_TIERS.indexOf(group.tier) >
            INDOOR_TIERS.indexOf(plan.groups[index - 1]?.tier ?? group.tier),
      ),
    { message: "tier groups must be ordered free, then low-cost, then equipment" },
  )
  .refine(
    (plan) =>
      plan.groups.every((group) => group.actions.every((action) => action.tier === group.tier)),
    { message: "an action must sit in a group of its own tier" },
  )
  .refine(
    (plan) =>
      new Set(plan.groups.flatMap((group) => group.actions.map((action) => action.id))).size ===
      countPlanActions(plan),
    { message: "an action may appear only once in a plan" },
  )
  .refine((plan) => plan.actionCount === countPlanActions(plan), {
    message: "actionCount must equal the number of actions returned",
  });

export type IndoorPlan = z.infer<typeof indoorPlanSchema>;

/** A published reference. Carried in the data, never invented in a component. */
export const indoorSourceSchema = z
  .object({
    id: z.enum(INDOOR_SOURCE_IDS),
    publisher: z.string().min(2),
    title: z.string().min(2),
    url: z
      .string()
      .url()
      .refine((value) => value.startsWith("https://"), {
        message: "a source must be cited over https",
      }),
    retrievedAt: z.string().refine((value) => !Number.isNaN(Date.parse(value))),
  })
  .strict();

export type IndoorSource = z.infer<typeof indoorSourceSchema>;

export const sizingFormulaSchema = z
  .object({
    id: z.literal(SIZING_FORMULA.id),
    expression: z.literal(SIZING_FORMULA.expression),
    volumeUnit: z.literal(SIZING_FORMULA.volumeUnit),
    cadrUnit: z.literal(SIZING_FORMULA.cadrUnit),
  })
  .strict();

export const purifierSizingSchema = z.discriminatedUnion("state", [
  z
    .object({
      state: z.literal("available"),
      volumeM3: z.number().positive(),
      ach: z.number().min(ACH_MIN).max(ACH_MAX),
      achClamped: z.boolean(),
      requiredCadr: z.number().positive(),
      formula: sizingFormulaSchema,
      source: indoorSourceSchema,
      basis: z.string().min(40),
      limitationCodes: z.array(z.enum(SIZING_LIMITATION_CODES)).min(2),
    })
    .strict(),
  z
    .object({
      state: z.literal("unavailable"),
      reason: z.literal("insufficient_input"),
      missing: z.literal("room-dimensions"),
      limitationCodes: z.array(z.enum(SIZING_LIMITATION_CODES)).min(1),
    })
    .strict(),
]);

export type PurifierSizing = z.infer<typeof purifierSizingSchema>;

/**
 * Shape of `data/reference/indoor-actions.json`, validated at module load so a
 * bad edit fails the build (and the tests) instead of shipping an uncited action.
 */
export const indoorReferenceSchema = z
  .object({
    schemaVersion: z.literal(1),
    domain: z.literal("indoor-air-actions"),
    updatedAt: z.string().refine((value) => !Number.isNaN(Date.parse(value))),
    conventions: z.record(z.string(), z.string().min(1)),
    actions: z
      .array(
        z
          .object({
            id: z.enum(INDOOR_ACTION_IDS),
            tier: z.enum(INDOOR_TIERS),
            titleKey: messageKey,
            whyKey: messageKey,
            effort: z.enum(INDOOR_EFFORT),
            minutes: z.number().int().positive().nullable(),
            priority: z.number().int().min(0).max(100),
            source: indoorSourceSchema,
            basis: z.string().min(40),
            verifiedAt: z.string().refine((value) => !Number.isNaN(Date.parse(value))),
          })
          .strict(),
      )
      .min(9)
      .max(12),
    sizingSource: indoorSourceSchema,
    sizingBasis: z.string().min(40),
  })
  .strict()
  .refine((data) => new Set(data.actions.map((action) => action.id)).size === data.actions.length, {
    message: "reference data must not repeat an action id",
  })
  .refine((data) => data.actions.every((action) => action.id.startsWith(`${action.tier}/`)), {
    message: "reference action id must be prefixed with its own tier",
  });

export type IndoorReference = z.infer<typeof indoorReferenceSchema>;

/** The copy key a component will translate. Guarded by a dictionary test. */
export function toMessageKey(value: string): MessageKey {
  return value as MessageKey;
}
