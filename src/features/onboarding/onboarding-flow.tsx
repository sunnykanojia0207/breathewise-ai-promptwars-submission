"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/components/providers/locale-provider";
import { useHousehold } from "@/components/providers/household-provider";
import { ChoiceGroup, MultiChoiceGroup } from "@/features/household/choice-group";
import type {
  Area,
  Focus,
  HouseholdDraft,
  IndoorSource,
  KitchenExhaust,
  ProfileDraft,
  Travel,
} from "@/contracts/household";
import type { MessageKey } from "@/lib/i18n";
import { cn } from "@/lib/cn";

/**
 * Six short steps: three preferences, then the three household questions from
 * docs/UX_FLOWS.md F1. The sensitivity question is NOT asked here — it lives in
 * Settings/Indoors with its purpose spelled out (ADR-026).
 *
 * Nothing is required to use Today: step 4 onwards offers a skip that saves only
 * the preferences, and abandoning the flow at any point leaves the app usable.
 */
type Step =
  | {
      kind: "single";
      id: "area" | "focus" | "travel" | "kitchenExhaust";
      title: MessageKey;
      body: MessageKey;
      options: readonly { id: string; labelKey: MessageKey }[];
    }
  | { kind: "multi"; id: "indoorSources"; title: MessageKey; body: MessageKey }
  | { kind: "boolean"; id: "hasPurifier"; title: MessageKey; body: MessageKey };

const STEPS: readonly Step[] = [
  {
    kind: "single",
    id: "area",
    title: "onboarding.q1Title",
    body: "onboarding.q1Body",
    options: [
      { id: "mumbai", labelKey: "onboarding.areaMumbai" },
      { id: "navi-mumbai", labelKey: "onboarding.areaNaviMumbai" },
      { id: "thane", labelKey: "onboarding.areaThane" },
    ],
  },
  {
    kind: "single",
    id: "focus",
    title: "onboarding.q2Title",
    body: "onboarding.q2Body",
    options: [
      { id: "outdoor", labelKey: "onboarding.focusOutdoor" },
      { id: "indoor", labelKey: "onboarding.focusIndoor" },
      { id: "cost", labelKey: "onboarding.focusCost" },
    ],
  },
  {
    kind: "single",
    id: "travel",
    title: "onboarding.q3Title",
    body: "onboarding.q3Body",
    options: [
      { id: "walk", labelKey: "onboarding.travelWalk" },
      { id: "two-wheeler", labelKey: "onboarding.travelTwoWheeler" },
      { id: "car", labelKey: "onboarding.travelCar" },
      { id: "bus", labelKey: "onboarding.travelBus" },
      { id: "train", labelKey: "onboarding.travelTrain" },
    ],
  },
  {
    kind: "multi",
    id: "indoorSources",
    title: "onboarding.q4Title",
    body: "onboarding.q4Body",
  },
  {
    kind: "single",
    id: "kitchenExhaust",
    title: "onboarding.q5Title",
    body: "onboarding.q5Body",
    options: [
      { id: "yes", labelKey: "onboarding.exhaustYes" },
      { id: "sometimes", labelKey: "onboarding.exhaustSometimes" },
      { id: "no", labelKey: "onboarding.exhaustNo" },
    ],
  },
  {
    kind: "boolean",
    id: "hasPurifier",
    title: "onboarding.q6Title",
    body: "onboarding.q6Body",
  },
];

const SOURCE_OPTIONS = [
  { id: "incense", labelKey: "onboarding.sourceIncense" },
  { id: "candles", labelKey: "onboarding.sourceCandles" },
  { id: "mosquito-coils", labelKey: "onboarding.sourceCoils" },
  { id: "wood-coal", labelKey: "onboarding.sourceWood" },
  { id: "none", labelKey: "onboarding.sourceNone" },
] as const satisfies readonly { id: IndoorSource; labelKey: MessageKey }[];

const PURIFIER_OPTIONS = [
  { id: "yes", labelKey: "onboarding.purifierYes" },
  { id: "no", labelKey: "onboarding.purifierNo" },
] as const satisfies readonly { id: "yes" | "no"; labelKey: MessageKey }[];

const FIRST_HOUSEHOLD_STEP = 3;

export function OnboardingFlow() {
  const { t } = useLocale();
  const router = useRouter();
  const { saveHouseholdAnswers, savePreferences } = useHousehold();

  const [step, setStep] = useState(0);
  const [done, setDone] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [prefs, setPrefs] = useState<{
    area?: Area;
    focus?: Focus;
    travel?: Travel;
  }>({});
  const [household, setHousehold] = useState<{
    kitchenExhaust?: KitchenExhaust;
    hasPurifier?: boolean;
    indoorSources: IndoorSource[];
  }>({ indoorSources: [] });

  const current = STEPS[step];
  const isLast = step === STEPS.length - 1;

  function answered(index: number): boolean {
    const item = STEPS[index];
    if (!item) return false;
    if (item.id === "area" || item.id === "focus" || item.id === "travel")
      return Boolean(prefs[item.id]);
    if (item.id === "kitchenExhaust") return Boolean(household.kitchenExhaust);
    if (item.id === "hasPurifier") return household.hasPurifier !== undefined;
    return household.indoorSources.length > 0;
  }

  function persistenceFailed(results: { ok: boolean }[]): boolean {
    return results.some((result) => !result.ok);
  }

  function saveProfileOnly(): boolean {
    if (!prefs.area || !prefs.focus || !prefs.travel) return false;
    const draft: ProfileDraft = { area: prefs.area, focus: prefs.focus, travel: prefs.travel };
    return savePreferences(draft).ok;
  }

  function finish(skipHousehold = false) {
    const profileResult = saveProfileOnly();
    if (skipHousehold) {
      setSaveError(!profileResult);
      setDone(true);
      return;
    }

    if (!household.kitchenExhaust || household.hasPurifier === undefined) return;
    const draft: HouseholdDraft = {
      kitchenExhaust: household.kitchenExhaust,
      hasPurifier: household.hasPurifier,
      indoorSources: household.indoorSources,
    };
    const householdResult = saveHouseholdAnswers(draft);
    setSaveError(persistenceFailed([{ ok: profileResult }, householdResult]));
    setDone(true);
  }

  if (done || !current) {
    return (
      <div className="space-y-4">
        <div className="inline-flex size-10 items-center justify-center rounded-[var(--radius-pill)] bg-[var(--forest-50)] text-[var(--forest-600)]">
          <Check aria-hidden="true" className="size-5" />
        </div>
        <h1 className="t-h1 text-[var(--text-primary)]">{t("onboarding.doneTitle")}</h1>
        <p className="t-body measure text-[var(--text-secondary)]">{t("onboarding.doneBody")}</p>
        <p className="t-sm measure text-[var(--text-secondary)]">{t("onboarding.doneHint")}</p>
        {saveError ? (
          <p
            role="status"
            className="t-sm rounded-[var(--radius-sm)] border border-[var(--amber-100)] bg-[var(--surface-caution)] px-3 py-2 text-[var(--amber-700)]"
          >
            {t("onboarding.saveError")}
          </p>
        ) : null}
        <Button onClick={() => router.push("/")}>{t("onboarding.openToday")}</Button>
      </div>
    );
  }

  const label = t(current.title);

  return (
    <div className="max-w-xl space-y-6">
      <ol
        className="flex items-center gap-2"
        aria-label={t("onboarding.step", { current: step + 1, total: STEPS.length })}
      >
        {STEPS.map((item, index) => (
          <li key={item.id}>
            <span
              aria-current={index === step ? "step" : undefined}
              className={cn(
                "block h-1.5 w-8 rounded-[var(--radius-pill)] transition-colors duration-[var(--motion-base)]",
                index === step
                  ? "bg-[var(--forest-700)]"
                  : index < step
                    ? "bg-[var(--forest-400)]"
                    : "bg-[var(--border-strong)]",
              )}
            />
          </li>
        ))}
      </ol>

      <p className="t-micro text-[var(--text-muted)]">
        {t("onboarding.step", { current: step + 1, total: STEPS.length })}
      </p>

      <div className="space-y-1.5">
        <h1 className="t-h1 text-[var(--text-primary)]">{label}</h1>
        <p className="t-body text-[var(--text-secondary)]">{t(current.body)}</p>
      </div>

      {current.kind === "multi" ? (
        <>
          <p className="t-caption text-[var(--text-muted)]">{t("onboarding.multiHint")}</p>
          <MultiChoiceGroup
            label={label}
            options={SOURCE_OPTIONS}
            values={household.indoorSources}
            onChange={(next) => setHousehold((value) => ({ ...value, indoorSources: next }))}
            t={(key) => t(key)}
            exclusiveId="none"
            testId="onboarding-sources"
          />
        </>
      ) : current.kind === "boolean" ? (
        <ChoiceGroup
          label={label}
          options={PURIFIER_OPTIONS}
          value={household.hasPurifier === undefined ? null : household.hasPurifier ? "yes" : "no"}
          onChange={(next) => setHousehold((value) => ({ ...value, hasPurifier: next === "yes" }))}
          t={(key) => t(key)}
          testId="onboarding-purifier"
        />
      ) : (
        <ChoiceGroup
          label={label}
          options={current.options}
          value={
            (current.id === "area"
              ? prefs.area
              : current.id === "focus"
                ? prefs.focus
                : current.id === "travel"
                  ? prefs.travel
                  : household.kitchenExhaust) ?? null
          }
          onChange={(next) => {
            if (current.id === "area") setPrefs((value) => ({ ...value, area: next as Area }));
            else if (current.id === "focus")
              setPrefs((value) => ({ ...value, focus: next as Focus }));
            else if (current.id === "travel")
              setPrefs((value) => ({ ...value, travel: next as Travel }));
            else setHousehold((value) => ({ ...value, kitchenExhaust: next as KitchenExhaust }));
          }}
          t={(key) => t(key)}
          testId={`onboarding-${current.id}`}
        />
      )}

      {step >= FIRST_HOUSEHOLD_STEP ? (
        <p className="t-caption flex items-start gap-2 text-[var(--text-muted)]">
          <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          {t("onboarding.householdNote")}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        {step > 0 ? (
          <Button variant="secondary" onClick={() => setStep((value) => value - 1)}>
            {t("onboarding.back")}
          </Button>
        ) : null}
        <Button
          onClick={() => (isLast ? finish() : setStep((value) => value + 1))}
          disabled={!answered(step)}
        >
          {isLast ? t("onboarding.finish") : t("onboarding.next")}
        </Button>
        {step >= FIRST_HOUSEHOLD_STEP ? (
          <Button variant="ghost" onClick={() => finish(true)}>
            {t("onboarding.skipHousehold")}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
