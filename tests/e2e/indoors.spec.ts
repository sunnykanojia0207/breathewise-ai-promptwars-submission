import { expect, test, type Page } from "@playwright/test";

/**
 * Slice 3.1-b — the /indoors screen (docs/PHASE_3_1B_REPORT.md §Verification).
 *
 * What must hold:
 *  - the notice about the missing indoor sensor is always present and not dismissible;
 *  - the rendered plan is the domain output: same ids, same order, same tiers;
 *  - the HVAC answer is a session fact: it changes the set, and it is never stored or sent;
 *  - room dimensions never leave the page and never reach storage;
 *  - no indoor concentration, percentage or claimed measurement appears anywhere.
 */

const STAMP = "2026-11-24T06:40:00.000Z";
const ORIGIN = `http://127.0.0.1:${Number(process.env.PLAYWRIGHT_PORT ?? 3100)}`;

function household(overrides: Record<string, unknown> = {}) {
  return {
    v: 1,
    savedAt: STAMP,
    kitchenExhaust: "sometimes",
    hasPurifier: false,
    indoorSources: ["incense"],
    sensitiveMember: "no",
    ...overrides,
  };
}

async function seed(page: Page, value: Record<string, unknown> | null, locale = "en") {
  // The locale is a request cookie: the server picks the dictionary, so it has to
  // be set on the browser context before the first navigation, not in a script.
  await page.context().addCookies([{ name: "bw.lang", value: locale, url: ORIGIN }]);
  await page.addInitScript(
    ([householdJson]) => {
      if (householdJson) window.localStorage.setItem("bw.v1.household", householdJson);
    },
    [value ? JSON.stringify(value) : null] as const,
  );
}

/** Hydration is observable, so no test sleeps and no click is lost. */
async function hydrate(page: Page): Promise<void> {
  await page.goto("/indoors");
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === "true", null, {
    timeout: 60_000,
  });
}

const actionIds = (page: Page) =>
  page
    .getByTestId("indoor-action")
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-action-id")));

const tierNames = (page: Page) =>
  page
    .getByTestId("indoor-tier")
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-tier")));

const storageKeys = (page: Page) => page.evaluate(() => Object.keys(window.localStorage).sort());

async function chooseHvac(page: Page, label: RegExp) {
  await page.getByTestId("indoors-hvac").getByRole("button", { name: label }).click();
}

async function fillRoom(page: Page, length = "4", width = "3", height = "2.8") {
  await page.locator("#sizing-lengthM").fill(length);
  await page.locator("#sizing-widthM").fill(width);
  await page.locator("#sizing-heightM").fill(height);
}

test.describe("indoors — the notice and the empty state", () => {
  test("puts the missing-sensor notice first and keeps it there", async ({ page }) => {
    await hydrate(page);

    const notice = page.getByTestId("indoors-notice");
    await expect(notice).toBeVisible();
    await expect(notice).toContainText("No indoor sensor is connected");
    await expect(notice).toContainText("cannot measure indoor PM2.5");
    await expect(notice).toContainText("never a measured indoor exposure result");
    await expect(notice.getByRole("button")).toHaveCount(0);

    // Answering the indoor question does not remove the limitation.
    await chooseHvac(page, /^Not sure$/);
    await expect(notice).toBeVisible();
    await expect(notice).toContainText("general guidance built from published sources");
  });

  test("renders no plan before the household answers exist", async ({ page }) => {
    await hydrate(page);

    await expect(page.getByTestId("indoors-context")).toHaveAttribute("data-state", "empty");
    await expect(page.getByTestId("indoor-plan-absent")).toBeVisible();
    await expect(page.getByTestId("indoor-action")).toHaveCount(0);
    await expect(page.getByTestId("sizing-result")).toHaveAttribute("data-state", "unavailable");
    await expect(page.getByTestId("indoors-screen")).toHaveAttribute("data-hvac", "unanswered");
  });
});

test.describe("indoors — the plan is the domain output", () => {
  test("renders the same ids in the same tier order as the engine", async ({ page }) => {
    await seed(page, household());
    await hydrate(page);

    expect(await tierNames(page)).toEqual(["free", "low-cost", "equipment"]);

    const ids = await actionIds(page);
    // Free tier first, then low cost, then equipment — the domain order, end to end.
    expect(ids).toEqual([
      ...ids.filter((id) => id.startsWith("free/")),
      ...ids.filter((id) => id.startsWith("low-cost/")),
      ...ids.filter((id) => id.startsWith("equipment/")),
    ]);
    expect(ids).toContain("free/exhaust-every-cook");
    expect(ids).toContain("free/keep-smoke-away-from-sleeper");
    expect(ids).toContain("low-cost/clean-exhaust-grille");
    expect(ids).toContain("equipment/portable-air-cleaner");
    expect(ids.indexOf("equipment/portable-air-cleaner")).toBeGreaterThan(
      ids.indexOf("low-cost/clean-exhaust-grille"),
    );

    const plan = page.getByTestId("indoor-plan");
    await expect(plan).toHaveAttribute("data-action-count", String(ids.length));
    await expect(plan).toHaveAttribute("data-tiers", "free,low-cost,equipment");
  });

  test("cites a source on every action and states no effect size", async ({ page }) => {
    await seed(page, household({ indoorSources: ["wood-coal"] }));
    await hydrate(page);

    const cards = page.getByTestId("indoor-action");
    const count = await cards.count();
    expect(count).toBeGreaterThan(0);

    for (let index = 0; index < count; index += 1) {
      const card = cards.nth(index);
      await expect(card.locator("a[href^='https://']")).toHaveCount(1);
      await expect(card).not.toContainText("%");
    }

    const body = (await page.getByTestId("indoors-screen").innerText()).replace(/\u00a0/g, " ");
    expect(body).not.toMatch(/µg\/m³|µg|ppm|%|efficiency|removes \d/i);
    expect(body).not.toMatch(/measured (indoor )?(air|PM2\.5) (level|reading)/i);
  });

  test("never asks a home without an exhaust to run one", async ({ page }) => {
    await seed(page, household({ kitchenExhaust: "no" }));
    await hydrate(page);

    const ids = await actionIds(page);
    expect(ids).not.toContain("free/exhaust-every-cook");
    expect(ids).not.toContain("low-cost/clean-exhaust-grille");
    expect(ids).toContain("equipment/outdoor-vented-exhaust");
  });

  test("splits purchase from maintenance on purifier ownership", async ({ page }) => {
    await seed(page, household({ hasPurifier: true }));
    await hydrate(page);

    const ids = await actionIds(page);
    expect(ids).toContain("low-cost/replace-cleaner-filter");
    expect(ids).not.toContain("equipment/portable-air-cleaner");
  });

  test("reorders for a sensitive member without adding or removing a step", async ({ page }) => {
    await seed(page, household({ sensitiveMember: "no" }));
    await hydrate(page);
    const without = await actionIds(page);

    await seed(page, household({ sensitiveMember: "yes" }));
    await page.evaluate(() => window.localStorage.clear());
    await hydrate(page);
    const withSensitive = await actionIds(page);

    expect([...withSensitive].sort()).toEqual([...without].sort());
    expect(withSensitive[0]).toBe("free/keep-smoke-away-from-sleeper");
    expect(withSensitive).not.toEqual(without);
  });
});

test.describe("indoors — the HVAC answer is session-only", () => {
  test("changes the set only after it is answered", async ({ page }) => {
    await seed(page, household({ kitchenExhaust: "yes" }));
    await hydrate(page);
    expect(await actionIds(page)).not.toContain("low-cost/hvac-filter");

    await chooseHvac(page, /Yes, ducted with a filter/);
    await expect(page.getByTestId("indoors-hvac")).toHaveAttribute("data-value", "yes");
    expect(await actionIds(page)).toContain("low-cost/hvac-filter");

    await chooseHvac(page, /^No$/);
    expect(await actionIds(page)).not.toContain("low-cost/hvac-filter");

    await chooseHvac(page, /Not sure/);
    expect(await actionIds(page)).not.toContain("low-cost/hvac-filter");
  });

  test("is not written to storage and is gone after a reload", async ({ page }) => {
    await seed(page, household({ kitchenExhaust: "yes" }));
    await hydrate(page);
    const before = await storageKeys(page);

    await chooseHvac(page, /Yes, ducted with a filter/);
    await expect(page.getByTestId("indoors-hvac")).toHaveAttribute("data-value", "yes");
    expect(await storageKeys(page)).toEqual(before);
    expect(await page.evaluate(() => JSON.stringify(window.localStorage))).not.toContain("hvac");

    await page.reload();
    await page.waitForFunction(() => document.documentElement.dataset.hydrated === "true");
    await expect(page.getByTestId("indoors-hvac")).toHaveAttribute("data-value", "unanswered");
    expect(await actionIds(page)).not.toContain("low-cost/hvac-filter");
  });

  test("answers to a keyboard alone, with a visible focus ring", async ({ page }) => {
    await seed(page, household({ kitchenExhaust: "yes" }));
    await hydrate(page);

    const yes = page.getByTestId("indoors-hvac").getByRole("button", { name: /^Yes/ });
    await yes.focus();
    await expect(yes).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("indoors-hvac")).toHaveAttribute("data-value", "yes");

    await page.getByRole("button", { name: /^Not sure$/ }).focus();
    await page.keyboard.press("Space");
    await expect(page.getByTestId("indoors-hvac")).toHaveAttribute("data-value", "not-sure");

    const ring = await page
      .getByRole("button", { name: /^Not sure$/ })
      .evaluate((node) => getComputedStyle(node).boxShadow);
    expect(ring).not.toBe("none");
  });
});

test.describe("indoors — purifier sizing", () => {
  test("stays unavailable until all three dimensions are valid", async ({ page }) => {
    await hydrate(page);

    await page.locator("#sizing-lengthM").fill("4");
    await page.locator("#sizing-widthM").fill("3");
    await expect(page.getByTestId("sizing-result")).toHaveAttribute("data-state", "unavailable");

    await page.locator("#sizing-heightM").fill("2.8");
    const result = page.getByTestId("sizing-result");
    await expect(result).toHaveAttribute("data-state", "available");
    await expect(page.getByTestId("sizing-cadr")).toHaveText(/^164\.64\s?m³\/h$/);
    await expect(result).toContainText("33.6 m³");
    await expect(result).toContainText("arithmetic, not an indoor measurement");
    await expect(page.getByTestId("indoors-sizing")).toContainText(
      "CADR (m³/h) = room volume (m³) × ACH (air changes per hour)",
    );
    await expect(page.getByTestId("indoors-sizing")).toContainText(
      "Guide to Air Cleaners in the Home",
    );
    await expect(page.getByTestId("indoors-sizing")).toContainText("not a product recommendation");
  });

  test("explains a bad dimension instead of inventing one", async ({ page }) => {
    await hydrate(page);

    await page.locator("#sizing-lengthM").fill("0.1");
    await expect(page.locator("#sizing-errors")).toContainText(
      "Length must be between 0.5 and 20 metres",
    );
    await expect(page.getByTestId("sizing-result")).toHaveAttribute("data-state", "unavailable");

    await fillRoom(page);
    await expect(page.locator("#sizing-errors")).toBeEmpty();
    await expect(page.getByTestId("sizing-result")).toHaveAttribute("data-state", "available");
  });

  test("clamps the air-exchange assumption and says so", async ({ page }) => {
    await hydrate(page);
    await fillRoom(page);

    await page.locator("#sizing-ach").fill("15");
    await expect(page.getByTestId("sizing-ach-used")).toHaveText(/^12\s?ACH$/);
    await expect(page.getByTestId("sizing-ach-clamped")).toBeVisible();
    await expect(page.getByTestId("sizing-cadr")).toHaveText(/^403\.2\s?m³\/h$/);

    await page.locator("#sizing-ach").fill("0.5");
    await expect(page.getByTestId("sizing-ach-used")).toHaveText(/^1\s?ACH$/);
    await expect(page.getByTestId("sizing-ach-clamped")).toBeVisible();
  });

  test("keeps dimensions out of storage and clears them on reload", async ({ page }) => {
    await seed(page, household());
    await hydrate(page);
    await fillRoom(page);
    await expect(page.getByTestId("sizing-result")).toHaveAttribute("data-state", "available");

    expect(await storageKeys(page)).toEqual(["bw.v1.household"]);
    expect(await page.evaluate(() => JSON.stringify(window.localStorage))).not.toMatch(
      /lengthM|widthM|heightM/,
    );

    await page.reload();
    await page.waitForFunction(() => document.documentElement.dataset.hydrated === "true");
    await expect(page.locator("#sizing-lengthM")).toHaveValue("");
    await expect(page.getByTestId("sizing-result")).toHaveAttribute("data-state", "unavailable");
  });
});

test.describe("indoors — privacy", () => {
  test("sends nothing while the plan and the sizing are used", async ({ page }) => {
    await seed(page, household({ sensitiveMember: "yes", kitchenExhaust: "no" }));
    await hydrate(page);

    const requests: { url: string; method: string; body: string | null }[] = [];
    page.on("request", (request) => {
      requests.push({
        url: request.url(),
        method: request.method(),
        body: request.postData(),
      });
    });

    await chooseHvac(page, /Yes, ducted with a filter/);
    await fillRoom(page);
    await page.locator("#sizing-ach").fill("9");
    await page.getByRole("button", { name: "Clear dimensions" }).click();
    await page
      .getByTestId("indoors-context")
      .getByRole("link", { name: /Change/ })
      .hover();

    const relevant = requests.filter(
      (request) => !/\.(png|svg|woff2?|ico|webp)(\?|$)/.test(request.url),
    );
    expect(
      relevant.map((request) => `${request.method} ${request.url}`),
      "the indoor form must not call the network",
    ).toEqual([]);
  });
});

test.describe("indoors — clearing and languages", () => {
  test("clears every saved record from the screen itself", async ({ page }) => {
    await seed(page, household());
    await hydrate(page);

    await page.getByTestId("indoors-clear").click();
    await page.getByTestId("indoors-clear-confirm").click();

    await expect(page.getByTestId("indoors-context")).toHaveAttribute("data-state", "empty");
    await expect(page.getByTestId("indoor-plan-absent")).toBeVisible();
    expect(await storageKeys(page)).toEqual([]);
  });

  test("renders in Hindi, notice included", async ({ page }) => {
    await seed(page, household(), "hi");
    await hydrate(page);

    await expect(page.getByTestId("indoors-notice")).toContainText("कोई सेंसर नहीं जुड़ा है");
    await expect(page.getByTestId("indoor-plan")).toContainText("घर के अंदर के उपाय");
    await expect(page.getByTestId("indoors-hvac")).toContainText("डक्ट");
    await expect(page.locator("#sizing-lengthM")).toBeVisible();
  });
});

test.describe("indoors — accessibility", () => {
  for (const width of [390, 1440]) {
    for (const locale of ["en", "hi"] as const) {
      test(`has no serious or critical problems at ${width} (${locale})`, async ({ page }) => {
        await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
        await seed(page, household({ kitchenExhaust: "yes" }), locale);
        await hydrate(page);
        await chooseHvac(page, locale === "en" ? /^Yes/ : /हाँ/);
        await fillRoom(page);

        const { default: AxeBuilder } = await import("@axe-core/playwright");
        const results = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
          .analyze();
        const serious = results.violations.filter(
          (violation) => violation.impact === "serious" || violation.impact === "critical",
        );
        expect(serious, `${locale}@${width}: ${serious.map((item) => item.id).join(", ")}`).toEqual(
          [],
        );
      });
    }
  }
});

test.describe("indoors — layout", () => {
  for (const viewport of [
    { width: 360, height: 800 },
    { width: 390, height: 844 },
    { width: 768, height: 1024 },
    { width: 1366, height: 768 },
    { width: 1440, height: 900 },
  ]) {
    test(`fits ${viewport.width}px without horizontal overflow`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await seed(page, household({ kitchenExhaust: "no", sensitiveMember: "yes" }));
      await hydrate(page);
      await chooseHvac(page, /^Not sure$/);
      await fillRoom(page);

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(1);

      const card = await page.getByTestId("indoor-action").first().boundingBox();
      expect(card?.width ?? 0).toBeLessThanOrEqual(viewport.width);
    });
  }
});
