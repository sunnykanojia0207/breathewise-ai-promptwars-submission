import referenceJson from "../../data/reference/indoor-actions.json";
import {
  ACH_MAX,
  ACH_MIN,
  DEFAULT_ACH,
  INDOOR_TIERS,
  SIZING_FORMULA,
  indoorInputSchema,
  indoorPlanSchema,
  indoorReferenceSchema,
  purifierSizingSchema,
  roomSchema,
  type IndoorActionId,
  type IndoorInput,
  type IndoorPlan,
  type IndoorPlanAction,
  type IndoorSource,
  type IndoorSourceId,
  type IndoorTier,
  type PurifierSizing,
  type PurifierSizingInput,
  type SizingLimitationCode,
} from "@/contracts/indoor";
import type { MessageKey } from "@/lib/i18n";

/**
 * The indoor plan engine (Phase 3.1-a). Deterministic and pure: no clock, no
 * `Math.random`, no DOM, no storage, no network, no model.
 *
 * Rules this module exists to guarantee:
 *  - free actions are always listed before low-cost before equipment;
 *  - the action set depends on *facts* (is there an exhaust, is there a purifier,
 *    does anything burn indoors), and a `sensitiveMember` answer may only reorder
 *    rows and change the explanation — never add or remove one;
 *  - a plan row carries no effectiveness claim, because there is no field for it;
 *  - identical input produces byte-identical output.
 */

const reference = indoorReferenceSchema.parse(referenceJson);

type ReferenceAction = (typeof reference.actions)[number];

/** Household answers that change explanations rather than the action set. */
const WHY_OVERRIDES = {
  noExhaust: "indoors.why.noExhaust",
  solidFuel: "indoors.why.solidFuel",
  purifierPresent: "indoors.why.purifierPresent",
  sensitiveSleeper: "indoors.why.sensitiveSleeper",
} as const satisfies Record<string, MessageKey>;

export const INDOOR_SIZING_SOURCE = reference.sizingSource;
export const INDOOR_SIZING_BASIS = reference.sizingBasis;

/**
 * The published sources a plan row can cite, keyed by source id.
 *
 * Built once from the same validated reference file, so a component renders the
 * publisher, title, URL and retrieval date of the citation that travels with the
 * action — it never writes one. A contract test asserts every id in the closed
 * vocabulary is present, so a missing citation fails the suite rather than a page.
 */
export const INDOOR_SOURCE_LIBRARY = Object.fromEntries([
  ...reference.actions.map((action) => [action.source.id, action.source] as const),
  [reference.sizingSource.id, reference.sizingSource] as const,
]) as Readonly<Record<IndoorSourceId, IndoorSource>>;

/**
 * Clamp a target air-exchange rate into the documented range.
 *
 * A finite value is clamped to 1...12. A non-finite value is not a rate that was
 * ever requested, so it is replaced by the documented 4.9 base rather than pinned
 * to a bound — clamping `Infinity` to 12 would imply a request nobody made. Either
 * way the return value is always a real, finite number.
 */
export function clampAch(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_ACH;
  return Math.min(ACH_MAX, Math.max(ACH_MIN, value));
}

function round(value: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function evidenceIdFor(id: IndoorActionId): string {
  return `indoor.${id.replace("/", "-")}`;
}

function compareIds(a: ReferenceAction, b: ReferenceAction): number {
  // Plain comparison, never `localeCompare`: ordering must not depend on locale.
  if (a.id === b.id) return 0;
  return a.id < b.id ? -1 : 1;
}

function whyKeyFor(action: ReferenceAction, context: SelectionContext): MessageKey {
  if (context.sensitive && action.id === "free/keep-smoke-away-from-sleeper") {
    return WHY_OVERRIDES.sensitiveSleeper;
  }
  if (!context.hasExhaust && action.id === "equipment/outdoor-vented-exhaust") {
    return WHY_OVERRIDES.noExhaust;
  }
  if (context.solidFuel && action.id === "free/reduce-indoor-burning") {
    return WHY_OVERRIDES.solidFuel;
  }
  if (context.hasPurifier && action.id === "low-cost/replace-cleaner-filter") {
    return WHY_OVERRIDES.purifierPresent;
  }
  return action.whyKey as MessageKey;
}

interface SelectionContext {
  hasExhaust: boolean;
  hasCompatibleHvac: boolean;
  hasPurifier: boolean;
  burnsIndoors: boolean;
  solidFuel: boolean;
  sensitive: boolean;
}

/**
 * Which actions apply at all. This is where a household *fact* changes the set,
 * and each branch encodes what the fact actually supports:
 *
 *  - telling someone to run a kitchen exhaust requires that one exists;
 *  - telling someone to fit one requires that none does;
 *  - cleaning a grille requires a grille;
 *  - a filter action requires a ducted system that takes a filter;
 *  - a purifier is not sold to a household that owns one, and a purifier's
 *    maintenance is not prescribed to a household that does not;
 *  - burning actions require something burning indoors.
 *
 * `sensitiveMember` is absent from this function on purpose: it cannot reach the
 * set, only the order and the explanation (ADR-028 §4).
 */
function isApplicable(action: ReferenceAction, context: SelectionContext): boolean {
  switch (action.id) {
    case "free/exhaust-every-cook":
    case "low-cost/clean-exhaust-grille":
      return context.hasExhaust;
    case "free/reduce-indoor-burning":
    case "free/keep-smoke-away-from-sleeper":
      return context.burnsIndoors;
    case "free/smoke-outdoors":
      return true;
    case "low-cost/hvac-filter":
      return context.hasCompatibleHvac;
    case "low-cost/replace-cleaner-filter":
      return context.hasPurifier;
    case "equipment/portable-air-cleaner":
      return !context.hasPurifier;
    case "equipment/outdoor-vented-exhaust":
      return !context.hasExhaust;
    default:
      return true;
  }
}

function buildContext(input: IndoorInput): SelectionContext {
  const burning = input.indoorSources.filter((source) => source !== "none");
  return {
    hasExhaust: input.kitchenExhaust !== "no",
    hasCompatibleHvac: input.hvac === "yes",
    hasPurifier: input.hasPurifier,
    burnsIndoors: burning.length > 0,
    solidFuel: burning.includes("wood-coal"),
    sensitive: input.sensitiveMember === "yes",
  };
}

/**
 * A fact may promote one row inside its own tier. It cannot change the set, the
 * tier, or the copy beyond the documented override — and because promotion only
 * ever runs over rows that already passed `isApplicable`, it can never surface an
 * action that the household's facts do not support.
 */
function promotedIdFor(tier: IndoorTier, context: SelectionContext): IndoorActionId | null {
  if (tier === "free" && context.sensitive) return "free/keep-smoke-away-from-sleeper";
  if (tier === "equipment" && !context.hasExhaust) return "equipment/outdoor-vented-exhaust";
  return null;
}

function toPlanAction(action: ReferenceAction, context: SelectionContext): IndoorPlanAction {
  return {
    id: action.id,
    tier: action.tier,
    titleKey: action.titleKey as MessageKey,
    whyKey: whyKeyFor(action, context),
    effort: action.effort,
    minutes: action.minutes,
    sourceId: action.source.id,
    evidenceId: evidenceIdFor(action.id),
  };
}

/**
 * Build the indoor action plan.
 *
 * Ordering: by tier (free → low-cost → equipment), then by the reference
 * `priority`, then by id so the order never depends on file order. A sensitive
 * member answer promotes the "keep burning away from the sleeper" row to the top
 * of its tier — and does nothing else.
 */
export function buildIndoorPlan(input: IndoorInput): IndoorPlan {
  const parsed = indoorInputSchema.parse(input);
  const context = buildContext(parsed);

  const selected = reference.actions
    .filter((action) => isApplicable(action, context))
    .slice()
    .sort((a, b) => b.priority - a.priority || compareIds(a, b));

  const groups: IndoorPlan["groups"] = [];
  for (const tier of INDOOR_TIERS) {
    const actions = selected
      .filter((action) => action.tier === tier)
      .map((action) => toPlanAction(action, context));

    const promotedId = promotedIdFor(tier, context);
    if (promotedId) {
      const index = actions.findIndex((action) => action.id === promotedId);
      if (index > 0) {
        const [promoted] = actions.splice(index, 1);
        if (promoted) actions.unshift(promoted);
      }
    }

    if (actions.length > 0) groups.push({ tier: tier satisfies IndoorTier, actions });
  }

  return indoorPlanSchema.parse({
    groups,
    noticeCodes: ["no-indoor-sensor"],
    actionCount: groups.reduce((total, group) => total + group.actions.length, 0),
  });
}

/** The action set alone — used by tests and by the coach's permutation check. */
export function planActionIds(plan: IndoorPlan): IndoorActionId[] {
  return plan.groups.flatMap((group) => group.actions.map((action) => action.id));
}

/**
 * Purifier sizing. Formula: CADR (m³/h) = room volume (m³) × ACH.
 *
 * Two independent decisions, never merged:
 *  - the **room** must be valid. Missing, partial, zero, negative, non-finite or
 *    over-limit dimensions return a typed `unavailable` with
 *    `missing: "room-dimensions"`. No default room is invented.
 *  - the **ACH** is a target, not a measurement. Any finite number is clamped into
 *    1...12; a missing value uses the documented 4.9 base; a non-finite value uses
 *    that same base. ACH can therefore never turn into "missing room dimensions".
 *
 * The room is validated before ACH is read on purpose: the two absences are
 * different facts and must never be reported as each other.
 */
export function sizePurifier(input: PurifierSizingInput): PurifierSizing {
  const candidate = (input ?? {}) as { room?: unknown; ach?: unknown };
  const room = roomSchema.safeParse(candidate.room);
  const arithmeticOnly: SizingLimitationCode[] = ["sizing-arithmetic", "not-a-measurement"];

  if (!room.success) {
    return purifierSizingSchema.parse({
      state: "unavailable",
      reason: "insufficient_input",
      missing: "room-dimensions",
      limitationCodes: arithmeticOnly,
    });
  }

  const { lengthM, widthM, heightM } = room.data;
  const volumeM3 = round(lengthM * widthM * heightM, 2);

  const requested = candidate.ach;
  const achWasRequested = typeof requested === "number";
  const ach = achWasRequested ? clampAch(requested) : DEFAULT_ACH;
  const achClamped = achWasRequested && (!Number.isFinite(requested) || requested !== ach);

  return purifierSizingSchema.parse({
    state: "available",
    volumeM3,
    ach,
    achClamped,
    requiredCadr: round(volumeM3 * ach, 2),
    formula: SIZING_FORMULA,
    source: INDOOR_SIZING_SOURCE,
    basis: INDOOR_SIZING_BASIS,
    limitationCodes: [
      "sizing-arithmetic",
      "ach-assumption",
      "not-a-measurement",
      "single-room",
    ] satisfies SizingLimitationCode[],
  });
}
