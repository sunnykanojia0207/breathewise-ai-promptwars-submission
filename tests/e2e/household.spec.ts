import { expect, test, type Page } from "@playwright/test";

/**
 * Phase 2.3 household profile (docs/PHASE_2_3_REPORT.md §Verification).
 *
 * What must hold:
 *  - Today renders before any question is asked, and again after clearing;
 *  - answers stay in this browser (one storage key each, closed enums);
 *  - a stored household changes the *order and reason* of the plan and never a number;
 *  - the sensitivity answer is asked in Settings, not in onboarding;
 *  - clearing removes every `bw.v1.*` key in one step.
 */

const STAMP = "2026-11-24T06:40:00.000Z";

function household(overrides: Record<string, unknown> = {}) {
  return {
    v: 1,
    savedAt: STAMP,
    kitchenExhaust: "sometimes",
    hasPurifier: false,
    indoorSources: ["incense"],
    sensitiveMember: "yes",
    ...overrides,
  };
}

const PROFILE = { v: 1, savedAt: STAMP, area: "mumbai", focus: "indoor", travel: "train" };

async function seed(page: Page, value: Record<string, unknown> | null, profile = PROFILE) {
  await page.addInitScript(
    ([householdJson, profileJson]) => {
      if (householdJson) window.localStorage.setItem("bw.v1.household", householdJson);
      if (profileJson) window.localStorage.setItem("bw.v1.profile", profileJson);
    },
    [value ? JSON.stringify(value) : null, JSON.stringify(profile)] as const,
  );
}

/** Hydration is observable, so no test sleeps and no click is lost. */
async function hydrate(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === "true", null, {
    timeout: 60_000,
  });
}

test.describe("household — Today", () => {
  test("renders before any question is answered", async ({ page }) => {
    await page.goto("/");
    const summary = page.getByTestId("household-summary");
    await expect(summary).toHaveAttribute("data-state", "empty");
    await expect(summary).toContainText("Make this plan personal");
    await expect(summary).toContainText("stay in this browser");
    // The plan itself still renders, unpersonalised.
    await expect(page.getByTestId("plan-timeline")).toHaveAttribute("data-personalised", "false");
    await expect(page.getByTestId("plan-personalised-badge")).toHaveCount(0);
  });

  test("personalises the order and the reason, never the number", async ({ page }) => {
    await seed(page, household());
    await page.goto("/");

    const summary = page.getByTestId("household-summary");
    await expect(summary).toHaveAttribute("data-state", "ready");
    await expect(summary.getByTestId("household-badge")).toHaveText(/Personalised/i);
    await expect(summary.getByTestId("household-chips")).toContainText("more sensitive");
    await expect(summary.getByTestId("household-chips")).toContainText("Burning something indoors");

    const plan = page.getByTestId("plan-timeline");
    await expect(plan).toHaveAttribute("data-personalised", "true");
    await expect(plan.getByTestId("plan-household-reason").first()).toContainText(
      "more sensitive person at home",
    );
    await expect(plan).toContainText("Close windows and vents before the evening peak");
    await expect(plan).not.toContainText("Keep the long outdoor block out of the peak");

    // The values are the fixture's own values: 47 in the cleanest window, 71 at the peak.
    await expect(page.getByTestId("pm25-value")).toHaveText("62");
    await expect(plan).toContainText("47");
    await expect(plan).toContainText("71");
  });

  test("survives a reload and clears back to the empty state", async ({ page }) => {
    // Written once, because `addInitScript` would re-seed after the clear.
    await page.goto("/");
    await page.evaluate(
      ([householdJson, profileJson]) => {
        window.localStorage.setItem("bw.v1.household", householdJson);
        window.localStorage.setItem("bw.v1.profile", profileJson);
      },
      [JSON.stringify(household()), JSON.stringify(PROFILE)] as const,
    );
    await page.reload();
    await expect(page.getByTestId("household-summary")).toHaveAttribute("data-state", "ready");

    await page.reload();
    await expect(page.getByTestId("household-summary")).toHaveAttribute("data-state", "ready");

    await hydrate(page, "/settings#household");
    await expect(page.getByTestId("settings-household")).toBeVisible();
    await page.getByTestId("settings-clear").click();
    await page.getByTestId("settings-clear-confirm").click();
    await expect(page.getByTestId("settings-notice")).toContainText(/Removed \d+ saved records/);

    const remaining = await page.evaluate(() =>
      Object.keys(window.localStorage).filter((key) => key.startsWith("bw.v1.")),
    );
    expect(remaining).toEqual([]);

    await page.goto("/");
    await expect(page.getByTestId("household-summary")).toHaveAttribute("data-state", "empty");
    await expect(page.getByTestId("plan-timeline")).toHaveAttribute("data-personalised", "false");
  });

  test("keeps the plan unpersonalised when storage is off", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        configurable: true,
        get() {
          throw new DOMException("denied", "SecurityError");
        },
      });
    });
    await page.goto("/");
    await expect(page.getByTestId("household-summary")).toHaveAttribute("data-state", "empty");
    await expect(page.getByTestId("pm25-value")).toHaveText("62");
    await expect(page.getByTestId("plan-timeline")).toHaveAttribute("data-personalised", "false");
  });
});

test.describe("household — onboarding", () => {
  test("asks six closed questions and saves both keys", async ({ page }) => {
    await page.goto("/onboarding");
    await expect(page.getByText("Step 1 of 6")).toBeVisible();

    await page.getByRole("button", { name: "Mumbai", exact: true }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Air at home", exact: true }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Local train", exact: true }).click();
    await page.getByRole("button", { name: "Continue" }).click();

    // The sensitivity question is deliberately absent from onboarding.
    await expect(page.getByText(/more sensitive to air quality/i)).toHaveCount(0);

    await page.getByRole("button", { name: "Incense or dhoop", exact: true }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Sometimes", exact: true }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "No", exact: true }).click();
    await page.getByRole("button", { name: "Finish setup" }).click();
    await expect(page.getByText("Setup complete")).toBeVisible();

    const stored = await page.evaluate(() => ({
      household: JSON.parse(window.localStorage.getItem("bw.v1.household") ?? "null"),
      profile: JSON.parse(window.localStorage.getItem("bw.v1.profile") ?? "null"),
    }));
    expect(stored.household).toMatchObject({
      v: 1,
      kitchenExhaust: "sometimes",
      hasPurifier: false,
      indoorSources: ["incense"],
    });
    expect(stored.household.sensitiveMember).toBeUndefined();
    expect(stored.profile).toMatchObject({
      v: 1,
      area: "mumbai",
      focus: "indoor",
      travel: "train",
    });
    expect(Object.keys(stored.household).sort()).toEqual(
      ["hasPurifier", "indoorSources", "kitchenExhaust", "savedAt", "v"].sort(),
    );

    await page.getByRole("button", { name: "Open Today" }).click();
    await expect(page.getByTestId("household-summary")).toHaveAttribute("data-state", "ready");
  });

  test("lets a household question be skipped without losing the preferences", async ({ page }) => {
    await page.goto("/onboarding");
    await page.getByRole("button", { name: "Thane", exact: true }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Cost", exact: true }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Bus", exact: true }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Skip these questions" }).click();
    await expect(page.getByText("Setup complete")).toBeVisible();

    const stored = await page.evaluate(() => ({
      household: window.localStorage.getItem("bw.v1.household"),
      profile: JSON.parse(window.localStorage.getItem("bw.v1.profile") ?? "null"),
    }));
    expect(stored.household).toBeNull();
    expect(stored.profile).toMatchObject({ area: "thane", focus: "cost", travel: "bus" });

    await page.goto("/");
    await expect(page.getByTestId("household-summary")).toHaveAttribute("data-state", "empty");
    await expect(page.getByTestId("household-summary")).toContainText("area and focus are saved");
  });
});

test.describe("household — settings and indoors", () => {
  test("answers the household questions once and reuses them everywhere", async ({ page }) => {
    await seed(page, null, PROFILE);
    await hydrate(page, "/settings#household");
    const panel = page.getByTestId("settings-household");
    await expect(panel).toBeVisible();

    await page
      .getByTestId("settings-sources")
      .getByRole("button", { name: "None of these" })
      .click();
    await page
      .getByTestId("settings-exhaust")
      .getByRole("button", { name: "Yes, every time" })
      .click();
    await page.getByTestId("settings-purifier").getByRole("button", { name: "Yes" }).click();
    await page
      .getByTestId("settings-sensitive")
      .getByRole("button", { name: "Prefer not to say" })
      .click();
    await page.getByTestId("settings-save-household").click();
    await expect(page.getByTestId("settings-notice")).toContainText("Saved in this browser");

    const stored = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem("bw.v1.household") ?? "null"),
    );
    expect(stored).toMatchObject({
      kitchenExhaust: "yes",
      hasPurifier: true,
      indoorSources: ["none"],
      sensitiveMember: "prefer-not-to-say",
    });

    // The indoor screen reuses the same answers: they shape the plan's order and
    // wording, and ownership swaps a purchase for maintenance.
    await hydrate(page, "/indoors");
    const context = page.getByTestId("indoors-context");
    await expect(context).toHaveAttribute("data-state", "ready");
    const chips = page.getByTestId("indoors-context-chips");
    await expect(chips).toContainText("Purifier at home");
    await expect(chips).not.toContainText("Burning something indoors");
    await expect(chips).not.toContainText("Kitchen fan not always used");
    // Prefer-not-to-say is not treated as "yes".
    await expect(chips).not.toContainText("Someone more sensitive at home");
    await expect(page.locator('[data-action-id="low-cost/replace-cleaner-filter"]')).toHaveCount(1);
    await expect(page.locator('[data-action-id="equipment/portable-air-cleaner"]')).toHaveCount(0);
  });

  test("keeps an unanswerable household empty rather than guessing", async ({ page }) => {
    await hydrate(page, "/indoors");
    const context = page.getByTestId("indoors-context");
    await expect(context).toHaveAttribute("data-state", "empty");
    await expect(context).toContainText("No household answers yet");
    await expect(context.getByRole("link", { name: "Answer the four questions" })).toBeVisible();
  });

  test("refuses to save a partial household", async ({ page }) => {
    await hydrate(page, "/settings#household");
    await page.getByTestId("settings-sources").getByRole("button", { name: "Candles" }).click();
    await expect(page.getByTestId("settings-save-household")).toBeDisabled();
    await expect(page.getByTestId("settings-household")).toContainText(
      "Answer the kitchen fan, purifier and indoor-burning questions",
    );
  });

  test("has no serious or critical accessibility problems", async ({ page }) => {
    const { default: AxeBuilder } = await import("@axe-core/playwright");
    await seed(page, household());
    for (const path of ["/settings#household", "/indoors", "/onboarding"]) {
      await hydrate(page, path);
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      const serious = results.violations.filter(
        (violation) => violation.impact === "serious" || violation.impact === "critical",
      );
      expect(serious, `${path}: ${serious.map((item) => item.id).join(", ")}`).toEqual([]);
    }
  });
});

test.describe("household — phone layout", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("fits the household strip and the settings cards in one column", async ({ page }) => {
    await seed(page, household());
    for (const path of ["/", "/settings#household", "/indoors"]) {
      await hydrate(page, path);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, path).toBeLessThanOrEqual(1);
    }
    await page.goto("/");
    const box = await page.getByTestId("household-summary").boundingBox();
    expect(box?.width ?? 0).toBeLessThanOrEqual(390);
  });
});
