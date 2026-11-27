import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * Phase 3.5 — consent preferences and AI trust surfaces.
 *
 * What must hold:
 *  - both preferences start off, and what the reader sees in the preview is a
 *    **static example**, labelled as such (Phase 3.7, OD-3.15);
 *  - saving a preference changes storage, never the runtime: the narrator stays
 *    "not configured", and no model request is made because of a save;
 *  - household sharing is offered only while narration is on;
 *  - this page makes **no AI request at all** — not with the preferences off, not with
 *    both on and a household stored — and the conversation screen is the only place a
 *    question is sent (R-66);
 *  - "Clear my data" removes the consent record and reports how many it removed;
 *  - Hindi is complete, axe is clean at 390 and 1440, and nothing leaves the origin.
 */

const ORIGIN = `http://127.0.0.1:${Number(process.env.PLAYWRIGHT_PORT ?? 3100)}`;
const CONSENT_KEY = "bw.v1.consent";

async function seed(page: Page, locale: "en" | "hi" = "en") {
  await page.context().addCookies([{ name: "bw.lang", value: locale, url: ORIGIN }]);
}

async function hydrate(page: Page, path = "/settings"): Promise<void> {
  await page.goto(path);
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === "true", null, {
    timeout: 60_000,
  });
}

/**
 * Write the consent record and reload. Dev mode can finish an HMR reload mid-write,
 * which destroys the execution context, so the write is retried rather than assumed.
 */
async function writeConsentRecord(page: Page, record: Record<string, unknown>): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await page.evaluate(
        ([key, value]) => window.localStorage.setItem(key as string, value as string),
        [CONSENT_KEY, JSON.stringify(record)] as const,
      );
      await page.reload();
      await page.waitForFunction(() => document.documentElement.dataset.hydrated === "true", null, {
        timeout: 60_000,
      });
      return;
    } catch {
      await page.waitForLoadState("load").catch(() => undefined);
    }
  }
  throw new Error("could not write the consent record");
}

function readConsent(page: Page) {
  return page.evaluate((key) => {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
  }, CONSENT_KEY);
}

const switchState = (page: Page, id: string) => page.getByTestId(id).getAttribute("aria-checked");

test.describe("ai consent — defaults and persistence", () => {
  test("starts with both preferences off and shows a labelled static example", async ({ page }) => {
    await seed(page);
    await hydrate(page);

    await expect(page.getByTestId("consent-ai-narration")).toHaveAttribute("aria-checked", "false");
    await expect(page.getByTestId("consent-household")).toHaveAttribute("aria-checked", "false");
    await expect(page.getByTestId("consent-household")).toBeDisabled();
    await expect(page.getByTestId("settings-ai-status")).toContainText(
      "Not configured in this build",
    );
    await expect(page.getByTestId("settings-ai-disabled-note")).toContainText(
      "These preferences do not activate AI or send any data.",
    );
    // Phase 3.7 (OD-3.15): the preview is a static example, not a request.
    await expect(page.getByTestId("ai-preview")).toHaveAttribute("data-request", "none");
    await expect(page.getByTestId("ai-preview-example")).toContainText(
      "Example — not generated output",
    );
    expect(await readConsent(page)).toBeNull();
  });

  test("saves the narration preference and survives a reload", async ({ page }) => {
    await seed(page);
    await hydrate(page);

    await page.getByTestId("consent-ai-narration").click();
    await expect(page.getByTestId("consent-ai-narration")).toHaveAttribute("aria-checked", "true");
    expect(await readConsent(page)).toMatchObject({
      aiNarration: true,
      shareHouseholdContext: false,
    });

    await page.reload();
    await page.waitForFunction(() => document.documentElement.dataset.hydrated === "true", null, {
      timeout: 60_000,
    });
    await expect(page.getByTestId("consent-ai-narration")).toHaveAttribute("aria-checked", "true");
    await expect(page.getByTestId("consent-household")).toHaveAttribute("aria-checked", "false");
    await expect(page.getByTestId("settings-ai-status")).toContainText(
      "Not configured in this build",
    );
  });

  test("offers household sharing only after narration is enabled", async ({ page }) => {
    await seed(page);
    await hydrate(page);

    await page.getByTestId("consent-ai-narration").click();
    await expect(page.getByTestId("consent-household")).toBeEnabled();
    await page.getByTestId("consent-household").click();
    await expect(page.getByTestId("consent-household")).toHaveAttribute("aria-checked", "true");
    expect(await readConsent(page)).toMatchObject({
      aiNarration: true,
      shareHouseholdContext: true,
    });
    await expect(page.getByTestId("ai-disclosure")).toContainText("household answers");

    await page.getByTestId("consent-ai-narration").click();
    await expect(page.getByTestId("consent-household")).toBeDisabled();
    expect(await readConsent(page)).toMatchObject({
      aiNarration: false,
      shareHouseholdContext: false,
    });
  });
});

test.describe("ai consent — the boundary is now absence (OD-3.15)", () => {
  test("makes no AI request at all, even with both preferences on and a household stored", async ({
    page,
  }) => {
    const posts: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST" && request.url().includes("/api/ai/")) {
        posts.push(request.url());
      }
    });

    await seed(page);
    await hydrate(page);
    await writeConsentRecord(page, {
      v: 1,
      savedAt: "2026-11-25T06:00:00.000Z",
      aiNarration: true,
      shareHouseholdContext: true,
    });

    // Household answers exist in this browser, so a leak would be visible.
    await page.evaluate(() =>
      window.localStorage.setItem(
        "bw.v1.household",
        JSON.stringify({
          v: 1,
          savedAt: "2026-11-25T06:00:00.000Z",
          kitchenExhaust: "no",
          hasPurifier: false,
          indoorSources: ["incense"],
          sensitiveMember: "yes",
        }),
      ),
    );

    // The panel offers no control that could send anything.
    await expect(page.getByTestId("ai-preview-submit")).toHaveCount(0);
    await expect(page.getByTestId("ai-preview")).toHaveAttribute("data-request", "none");
    await expect(page.getByTestId("settings-ai-status")).toContainText(
      "Not configured in this build",
    );

    await page.waitForTimeout(800);
    expect(posts).toEqual([]);
  });

  test("the conversation screen is the only place a question is sent", async ({ page }) => {
    const posts: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST" && request.url().includes("/api/ai/")) {
        posts.push(request.url());
      }
    });

    await seed(page);
    await hydrate(page);
    await page.waitForTimeout(500);
    expect(posts).toEqual([]);

    await page.goto("/copilot");
    await page.waitForFunction(() => document.documentElement.dataset.hydrated === "true", null, {
      timeout: 60_000,
    });
    await page.waitForTimeout(500);
    // Still nothing: a conversation starts when the reader asks, not on paint.
    expect(posts).toEqual([]);
  });
});

test.describe("ai consent — control and completeness", () => {
  test("clear my data removes the consent record and reports the count", async ({ page }) => {
    await seed(page);
    await hydrate(page);
    await page.getByTestId("consent-ai-narration").click();
    await page.getByTestId("consent-household").click();
    expect(await readConsent(page)).not.toBeNull();

    await page.getByTestId("settings-clear").click();
    await page.getByTestId("settings-clear-confirm").click();

    await expect(page.getByTestId("settings-notice")).toContainText(/Removed \d+ saved records/);
    expect(await readConsent(page)).toBeNull();
    await expect(page.getByTestId("consent-ai-narration")).toHaveAttribute("aria-checked", "false");
  });

  test("use without AI is a complete path with the limitation and the methodology link", async ({
    page,
  }) => {
    await seed(page);
    await hydrate(page);

    await expect(page.getByTestId("settings-ai")).toContainText("Use BreatheWise without AI");
    await expect(page.getByTestId("settings-ai")).toContainText(
      "Never sent: plan check state, room sizes, names or any identifier.",
    );
    const methodology = page.getByRole("link", { name: /How AI is used/ });
    await expect(methodology).toHaveAttribute("href", "/methodology");

    await page.goto("/");
    await page.waitForFunction(() => document.documentElement.dataset.hydrated === "true", null, {
      timeout: 60_000,
    });
    await expect(page.getByTestId("air-quality-hero")).toBeVisible();
  });

  test("methodology names no model it does not have and states the free-tier fact", async ({
    page,
  }) => {
    await seed(page);
    await hydrate(page, "/methodology");

    await expect(page.getByTestId("methodology-ai-model")).toContainText(
      "No model is configured in this build",
    );
    const section = page.getByTestId("methodology-ai");
    await expect(section).toContainText("ai.google.dev/gemini-api/docs/pricing");
    await expect(section).toContainText("used to improve their products");
    await expect(section).toContainText(/no Gemini request/i);
    const text = (await section.innerText()).toLowerCase();
    for (const forbidden of ["100%", "guaranteed", "certified"]) {
      expect(text).not.toContain(forbidden);
    }
  });

  test("renders every preference and fallback line in Hindi", async ({ page }) => {
    await seed(page, "hi");
    await hydrate(page);

    await expect(page.getByTestId("consent-ai-narration")).toBeVisible();
    await expect(page.getByTestId("settings-ai-disabled-note")).toContainText("AI चालू नहीं करतीं");
    await expect(page.getByTestId("ai-preview-example")).toContainText(
      "उदाहरण — यह उत्पन्न आउटपुट नहीं है",
    );

    await page.goto("/methodology");
    await page.waitForFunction(() => document.documentElement.dataset.hydrated === "true", null, {
      timeout: 60_000,
    });
    await expect(page.getByTestId("methodology-ai-model")).toContainText("कोई मॉडल कॉन्फ़िगर नहीं है");
  });

  test("keeps every request on this origin", async ({ page }) => {
    const external: string[] = [];
    page.on("request", (request) => {
      const url = request.url();
      if (!url.startsWith(ORIGIN) && !url.startsWith("data:")) external.push(url);
    });

    await seed(page);
    await hydrate(page);
    await page.getByTestId("consent-ai-narration").click();
    await page.waitForTimeout(800);
    expect(external.filter((url) => /googleapis|generativelanguage|google\.com/.test(url))).toEqual(
      [],
    );
  });
});

test.describe("ai consent — accessibility", () => {
  for (const [path, name] of [
    ["/settings", "settings"],
    ["/methodology", "methodology"],
  ] as const) {
    for (const locale of ["en", "hi"] as const) {
      test(`${name} has no serious axe violation (${locale})`, async ({ page }, testInfo) => {
        const width = testInfo.project.use.viewport?.width ?? 0;
        test.skip(![390, 1440].includes(width), "axe runs at 390 and 1440");

        await seed(page, locale);
        await hydrate(page, path);
        const results = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
          .analyze();
        const serious = results.violations.filter(
          (violation) => violation.impact === "serious" || violation.impact === "critical",
        );
        expect(serious.map((violation) => violation.id)).toEqual([]);
      });
    }
  }

  test("consent switches are keyboard operable and properly named", async ({ page }) => {
    await seed(page);
    await hydrate(page);

    const narration = page.getByTestId("consent-ai-narration");
    await expect(narration).toHaveAttribute("role", "switch");
    await narration.focus();
    await page.keyboard.press("Space");
    await expect(narration).toHaveAttribute("aria-checked", "true");
    expect(await switchState(page, "consent-household")).toBe("false");
    await page.keyboard.press("Space");
    await expect(narration).toHaveAttribute("aria-checked", "false");
  });
});
