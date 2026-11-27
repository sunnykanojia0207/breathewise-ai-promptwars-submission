import type { Household, KitchenExhaust, Profile } from "@/contracts/household";
import type { PlanHouseholdContext } from "@/domain/plan";

/**
 * Turns stored answers into the small boolean context the plan rules use.
 *
 * Nothing here is a number about a person: the output is at most "someone at home
 * is more sensitive" — not who, not how old, not a condition. `prefer-not-to-say`
 * is treated as "not stated", never as "no".
 */
export interface HouseholdSignals {
  sensitiveMember: boolean;
  sensitivityStated: boolean;
  indoorCombustion: boolean;
  hasPurifier: boolean;
  kitchenExhaust: KitchenExhaust;
  /** How many of the four household questions have an answer. */
  answered: number;
  total: number;
}

export const HOUSEHOLD_QUESTION_COUNT = 4;

export function deriveHouseholdSignals(household: Household | null): HouseholdSignals | null {
  if (!household) return null;

  const answered = 3 + (household.sensitiveMember === undefined ? 0 : 1);

  return {
    sensitiveMember: household.sensitiveMember === "yes",
    sensitivityStated: household.sensitiveMember === "yes" || household.sensitiveMember === "no",
    indoorCombustion: household.indoorSources.some((source) => source !== "none"),
    hasPurifier: household.hasPurifier,
    kitchenExhaust: household.kitchenExhaust,
    answered,
    total: HOUSEHOLD_QUESTION_COUNT,
  };
}

/**
 * The context the plan rules accept, or `null` when nothing has been answered yet.
 * Focus lives in the onboarding preference, so a household answer without a focus
 * still personalises by household shape.
 */
export function toPlanHouseholdContext(
  household: Household | null,
  profile: Profile | null,
): PlanHouseholdContext | null {
  if (!household) return null;
  return {
    sensitiveMember: household.sensitiveMember === "yes",
    indoorCombustion: household.indoorSources.some((source) => source !== "none"),
    hasPurifier: household.hasPurifier,
    kitchenExhaust: household.kitchenExhaust,
    focus: profile?.focus ?? "outdoor",
  };
}
