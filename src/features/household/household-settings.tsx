"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/components/providers/locale-provider";
import { useHousehold } from "@/components/providers/household-provider";
import { ChoiceGroup, MultiChoiceGroup } from "@/features/household/choice-group";
import type {
  Area,
  Focus,
  Household,
  HouseholdDraft,
  IndoorSource,
  KitchenExhaust,
  Profile,
  ProfileDraft,
  SensitiveMember,
  Travel,
} from "@/contracts/household";
import type { MessageKey } from "@/lib/i18n";
import type { SaveResult } from "@/lib/household-store";

const SOURCE_OPTIONS = [
  { id: "incense", labelKey: "onboarding.sourceIncense" },
  { id: "candles", labelKey: "onboarding.sourceCandles" },
  { id: "mosquito-coils", labelKey: "onboarding.sourceCoils" },
  { id: "wood-coal", labelKey: "onboarding.sourceWood" },
  { id: "none", labelKey: "onboarding.sourceNone" },
] as const satisfies readonly { id: IndoorSource; labelKey: MessageKey }[];

const EXHAUST_OPTIONS = [
  { id: "yes", labelKey: "onboarding.exhaustYes" },
  { id: "sometimes", labelKey: "onboarding.exhaustSometimes" },
  { id: "no", labelKey: "onboarding.exhaustNo" },
] as const satisfies readonly { id: KitchenExhaust; labelKey: MessageKey }[];

const PURIFIER_OPTIONS = [
  { id: "yes", labelKey: "onboarding.purifierYes" },
  { id: "no", labelKey: "onboarding.purifierNo" },
] as const satisfies readonly { id: "yes" | "no"; labelKey: MessageKey }[];

const SENSITIVE_OPTIONS = [
  { id: "yes", labelKey: "settings.household.sensitiveYes" },
  { id: "no", labelKey: "settings.household.sensitiveNo" },
  { id: "prefer-not-to-say", labelKey: "settings.household.sensitiveSkip" },
] as const satisfies readonly { id: SensitiveMember; labelKey: MessageKey }[];

const AREA_OPTIONS = [
  { id: "mumbai", labelKey: "onboarding.areaMumbai" },
  { id: "navi-mumbai", labelKey: "onboarding.areaNaviMumbai" },
  { id: "thane", labelKey: "onboarding.areaThane" },
] as const satisfies readonly { id: Area; labelKey: MessageKey }[];

const FOCUS_OPTIONS = [
  { id: "outdoor", labelKey: "onboarding.focusOutdoor" },
  { id: "indoor", labelKey: "onboarding.focusIndoor" },
  { id: "cost", labelKey: "onboarding.focusCost" },
] as const satisfies readonly { id: Focus; labelKey: MessageKey }[];

const TRAVEL_OPTIONS = [
  { id: "walk", labelKey: "onboarding.travelWalk" },
  { id: "two-wheeler", labelKey: "onboarding.travelTwoWheeler" },
  { id: "car", labelKey: "onboarding.travelCar" },
  { id: "bus", labelKey: "onboarding.travelBus" },
  { id: "train", labelKey: "onboarding.travelTrain" },
] as const satisfies readonly { id: Travel; labelKey: MessageKey }[];

type Notice = "saved" | "error" | "cleared" | "clear-failed" | null;

const CARD =
  "space-y-4 rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5";
const RULE = "border-t border-[var(--border-hairline)] pt-4";

/**
 * Settings → Your household (docs/INFORMATION_ARCHITECTURE.md #household).
 *
 * The same closed answers as onboarding, editable and never re-asked by a flow.
 * Each card is keyed by the stored `savedAt`, so a successful save remounts the
 * form with exactly what was persisted — no effect syncing state from storage.
 * Clearing is a two-step inline confirmation and removes every `bw.v1.*` key.
 */
export function HouseholdSettings() {
  const { t, locale } = useLocale();
  const {
    status,
    household,
    profile,
    storageAvailable,
    saveHouseholdAnswers,
    savePreferences,
    clearAll,
  } = useHousehold();

  const [notice, setNotice] = useState<Notice>(null);
  const [confirmingClear, setConfirmingClear] = useState(false);

  function handleResult(result: SaveResult) {
    setNotice(result.ok ? "saved" : "error");
  }

  const [clearedCount, setClearedCount] = useState(0);

  function clear() {
    const result = clearAll();
    setConfirmingClear(false);
    setClearedCount(result.removed.length);
    setNotice(result.ok ? "cleared" : "clear-failed");
  }

  const savedAt = household?.savedAt ?? profile?.savedAt;
  const savedLabel = savedAt
    ? t("settings.household.savedAt", {
        time: new Intl.DateTimeFormat(locale, {
          dateStyle: "medium",
          timeStyle: "short",
        }).format(new Date(savedAt)),
      })
    : t("settings.household.none");

  return (
    <section
      id="household"
      data-testid="settings-household"
      aria-labelledby="settings-household-heading"
      className="scroll-mt-24 space-y-4"
    >
      <div className="space-y-1">
        <h2 id="settings-household-heading" className="t-h2 text-[var(--text-primary)]">
          {t("settings.household.title")}
        </h2>
        <p className="t-sm max-w-[62ch] text-[var(--text-secondary)]">
          {t("settings.household.subtitle")}
        </p>
      </div>

      {!storageAvailable && status === "ready" ? (
        <p
          role="status"
          data-testid="settings-storage-error"
          className="t-sm rounded-[var(--radius-sm)] border border-[var(--amber-100)] bg-[var(--surface-caution)] px-3 py-2 text-[var(--amber-700)]"
        >
          {t("settings.household.storageError")}
        </p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <HouseholdAnswersCard
          key={`answers-${household?.savedAt ?? "none"}`}
          initial={household}
          onResult={handleResult}
          save={saveHouseholdAnswers}
        />
        <PreferencesCard
          key={`prefs-${profile?.savedAt ?? "none"}`}
          initial={profile}
          onResult={handleResult}
          save={savePreferences}
        />
      </div>

      <p className="t-caption text-[var(--text-muted)]">{savedLabel}</p>

      <div
        role="status"
        aria-live="polite"
        className="t-sm min-h-[1.25rem] text-[var(--text-secondary)]"
        data-testid="settings-notice"
      >
        {notice === "saved" ? t("settings.household.saved") : null}
        {notice === "cleared" ? t("settings.household.cleared", { count: clearedCount }) : null}
        {notice === "clear-failed" ? t("settings.household.clearFailed") : null}
        {notice === "error" ? t("onboarding.saveError") : null}
      </div>

      <div className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="t-label text-[var(--text-primary)]">{t("settings.household.clearTitle")}</p>
          <p className="t-caption max-w-[62ch] text-[var(--text-muted)]">
            {t("settings.household.clearBody")}
          </p>
        </div>
        {confirmingClear ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="danger" onClick={clear} data-testid="settings-clear-confirm">
              {t("settings.household.clearConfirm")}
            </Button>
            <Button variant="ghost" onClick={() => setConfirmingClear(false)}>
              {t("settings.household.clearCancel")}
            </Button>
          </div>
        ) : (
          <Button
            variant="secondary"
            onClick={() => setConfirmingClear(true)}
            data-testid="settings-clear"
          >
            <Trash2 aria-hidden="true" className="mr-2 size-4" />
            {t("settings.household.clear")}
          </Button>
        )}
      </div>
    </section>
  );
}

function HouseholdAnswersCard({
  initial,
  save,
  onResult,
}: {
  initial: Household | null;
  save: (draft: HouseholdDraft) => SaveResult;
  onResult: (result: SaveResult) => void;
}) {
  const { t } = useLocale();
  const [sources, setSources] = useState<IndoorSource[]>(initial?.indoorSources ?? []);
  const [exhaust, setExhaust] = useState<KitchenExhaust | null>(initial?.kitchenExhaust ?? null);
  const [purifier, setPurifier] = useState<"yes" | "no" | null>(
    initial ? (initial.hasPurifier ? "yes" : "no") : null,
  );
  const [sensitive, setSensitive] = useState<SensitiveMember | null>(
    initial?.sensitiveMember ?? null,
  );

  const ready = exhaust !== null && purifier !== null && sources.length > 0;

  function submit() {
    if (!ready) return;
    onResult(
      save({
        kitchenExhaust: exhaust,
        hasPurifier: purifier === "yes",
        indoorSources: sources,
        ...(sensitive ? { sensitiveMember: sensitive } : {}),
      }),
    );
  }

  return (
    <div className={CARD} data-testid="settings-household-answers">
      <div className="space-y-2">
        <p className="t-label text-[var(--text-primary)]">{t("onboarding.q4Title")}</p>
        <MultiChoiceGroup
          label={t("onboarding.q4Title")}
          options={SOURCE_OPTIONS}
          values={sources}
          onChange={setSources}
          t={(key) => t(key)}
          exclusiveId="none"
          testId="settings-sources"
        />
      </div>

      <div className="space-y-2">
        <p className="t-label text-[var(--text-primary)]">{t("onboarding.q5Title")}</p>
        <ChoiceGroup
          label={t("onboarding.q5Title")}
          options={EXHAUST_OPTIONS}
          value={exhaust}
          onChange={setExhaust}
          t={(key) => t(key)}
          testId="settings-exhaust"
        />
      </div>

      <div className="space-y-2">
        <p className="t-label text-[var(--text-primary)]">{t("onboarding.q6Title")}</p>
        <ChoiceGroup
          label={t("onboarding.q6Title")}
          options={PURIFIER_OPTIONS}
          value={purifier}
          onChange={setPurifier}
          t={(key) => t(key)}
          testId="settings-purifier"
        />
      </div>

      <div className={`space-y-2 ${RULE}`}>
        <p className="t-label text-[var(--text-primary)]">
          {t("settings.household.sensitiveTitle")}
        </p>
        <p className="t-caption text-[var(--text-muted)]">
          {t("settings.household.sensitiveBody")}
        </p>
        <ChoiceGroup
          label={t("settings.household.sensitiveTitle")}
          options={SENSITIVE_OPTIONS}
          value={sensitive}
          onChange={setSensitive}
          t={(key) => t(key)}
          testId="settings-sensitive"
        />
      </div>

      <div className={`flex flex-wrap items-center gap-3 ${RULE}`}>
        <Button onClick={submit} disabled={!ready} data-testid="settings-save-household">
          {t("settings.household.saveHousehold")}
        </Button>
        {!ready ? (
          <span className="t-caption text-[var(--text-muted)]">
            {t("settings.household.required")}
          </span>
        ) : null}
      </div>
    </div>
  );
}

function PreferencesCard({
  initial,
  save,
  onResult,
}: {
  initial: Profile | null;
  save: (draft: ProfileDraft) => SaveResult;
  onResult: (result: SaveResult) => void;
}) {
  const { t } = useLocale();
  const [area, setArea] = useState<Area | null>(initial?.area ?? null);
  const [focus, setFocus] = useState<Focus | null>(initial?.focus ?? null);
  const [travel, setTravel] = useState<Travel | null>(initial?.travel ?? null);

  const ready = area !== null && focus !== null && travel !== null;

  function submit() {
    if (!ready) return;
    onResult(save({ area, focus, travel }));
  }

  return (
    <div className={CARD} data-testid="settings-preferences">
      <div className="space-y-1">
        <p className="t-label text-[var(--text-primary)]">
          {t("settings.household.preferencesTitle")}
        </p>
        <p className="t-caption text-[var(--text-muted)]">
          {t("settings.household.preferencesSubtitle")}
        </p>
      </div>

      <div className="space-y-2">
        <p className="t-label text-[var(--text-primary)]">{t("onboarding.q1Title")}</p>
        <ChoiceGroup
          label={t("onboarding.q1Title")}
          options={AREA_OPTIONS}
          value={area}
          onChange={setArea}
          t={(key) => t(key)}
          testId="settings-area"
        />
      </div>
      <div className="space-y-2">
        <p className="t-label text-[var(--text-primary)]">{t("onboarding.q2Title")}</p>
        <ChoiceGroup
          label={t("onboarding.q2Title")}
          options={FOCUS_OPTIONS}
          value={focus}
          onChange={setFocus}
          t={(key) => t(key)}
          testId="settings-focus"
        />
      </div>
      <div className="space-y-2">
        <p className="t-label text-[var(--text-primary)]">{t("onboarding.q3Title")}</p>
        <ChoiceGroup
          label={t("onboarding.q3Title")}
          options={TRAVEL_OPTIONS}
          value={travel}
          onChange={setTravel}
          t={(key) => t(key)}
          testId="settings-travel"
        />
      </div>

      <div className={`flex flex-wrap items-center gap-3 ${RULE}`}>
        <Button variant="secondary" onClick={submit} disabled={!ready}>
          {t("settings.household.savePrefs")}
        </Button>
      </div>
    </div>
  );
}
