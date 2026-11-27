import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page, type Route } from "@playwright/test";

/**
 * The curated submission screenshot set (Phase 3.10).
 *
 * Written to `docs/screenshots/phase3/` from **this build**, full-page, at the viewports
 * the owner asked for. Two rules are structural:
 *
 *  - a capture of a generated answer is a **simulation**; its filename starts with
 *    `mock-` and the image itself carries the "AI-generated" badge the product renders
 *    for any generated block. No file claims a real model produced it;
 *  - nothing implies live data: every air-quality capture shows the sample badges the
 *    app always renders.
 */

const ORIGIN = `http://127.0.0.1:${Number(process.env.PLAYWRIGHT_PORT ?? 3201)}`;
const OUT = path.join(process.cwd(), "docs", "screenshots", "phase3");
const MODEL = "gemini-3.5-flash-lite";

const CONSENT_OFF = JSON.stringify({
  v: 1,
  savedAt: "2026-11-25T06:00:00.000Z",
  aiNarration: false,
  shareHouseholdContext: false,
});

const CONSENT_ON = JSON.stringify({
  v: 1,
  savedAt: "2026-11-25T06:00:00.000Z",
  aiNarration: true,
  shareHouseholdContext: true,
});

const HOUSEHOLD = JSON.stringify({
  v: 1,
  savedAt: "2026-11-24T06:40:00.000Z",
  kitchenExhaust: "sometimes",
  hasPurifier: false,
  indoorSources: ["incense"],
  sensitiveMember: "no",
});

async function seed(page: Page, options: { locale?: "en" | "hi"; consent?: "on" | "off" }) {
  await page
    .context()
    .addCookies([{ name: "bw.lang", value: options.locale ?? "en", url: ORIGIN }]);
  await page.addInitScript(
    ([household, consent]) => {
      window.localStorage.clear();
      window.localStorage.setItem("bw.v1.household", household as string);
      window.localStorage.setItem("bw.v1.consent", consent as string);
    },
    [HOUSEHOLD, options.consent === "on" ? CONSENT_ON : CONSENT_OFF] as const,
  );
}

async function mockReady(page: Page, configured: boolean) {
  await page.route("**/api/health/ready", (route: Route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        status: "ready",
        checks: { ai: { configured, model: configured ? MODEL : null } },
      }),
    }),
  );
}

async function hydrate(page: Page, url: string) {
  await page.goto(url);
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === "true", null, {
    timeout: 60_000,
  });
  await page.waitForTimeout(150);
}

/**
 * A full-page capture of a page with fixed chrome paints the fixed bar at the viewport
 * position, which reads as a bar chopping the content in half. For the moment of the
 * capture only, the fixed bars are put back into the document flow so they appear once,
 * where they belong. Nothing about the product changes.
 */
async function shot(page: Page, name: string, width: number, height = 900) {
  await page.setViewportSize({ width, height });
  await page.waitForTimeout(200);
  mkdirSync(OUT, { recursive: true });
  await page.addStyleTag({
    content:
      '[data-testid="mobile-tab-bar"], [data-testid="top-bar"] { position: static !important; } ' +
      '[data-testid="mobile-tab-bar"] { margin-top: 0 !important; }',
  });
  await page.waitForTimeout(120);
  await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
  await page.evaluate(() => {
    for (const tag of document.querySelectorAll("style")) {
      if (tag.textContent?.includes("mobile-tab-bar")) tag.remove();
    }
  });
}

test.describe("submission screenshots", () => {
  test("captures the curated set from this build", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile-390", "captured once");
    test.setTimeout(300_000);

    // --- Today -----------------------------------------------------------------
    await seed(page, { consent: "off" });
    await mockReady(page, false);
    await hydrate(page, "/?state=fresh");
    await shot(page, "today-390-en-fresh", 390, 844);
    await shot(page, "today-1440-en-fresh", 1440);

    await hydrate(page, "/?state=expired");
    await shot(page, "today-390-en-expired", 390, 844);

    await seed(page, { locale: "hi", consent: "off" });
    await mockReady(page, false);
    await hydrate(page, "/?state=fresh");
    await shot(page, "today-390-hi-fresh", 390, 844);

    // --- Indoors ---------------------------------------------------------------
    await seed(page, { consent: "off" });
    await mockReady(page, false);
    await hydrate(page, "/indoors");
    await shot(page, "indoors-390-en-plan", 390, 844);
    await shot(page, "indoors-1440-en-plan", 1440);

    await seed(page, { locale: "hi", consent: "on" });
    await mockReady(page, false);
    await hydrate(page, "/indoors");
    await shot(page, "indoors-390-hi-plan-consent-on", 390, 844);

    // --- Journeys --------------------------------------------------------------
    await seed(page, { consent: "off" });
    await mockReady(page, false);
    await hydrate(page, "/journeys");
    await page.getByTestId("journey-prefill").click();
    await page.getByTestId("journey-submit").click();
    await expect(page.getByTestId("journey-results")).toHaveAttribute("data-state", "ready");
    await shot(page, "journeys-390-en-ready", 390, 844);
    await shot(page, "journeys-1440-en-ready", 1440);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator("#journey-time").fill("17:15");
    await page.getByTestId("journey-submit").click();
    await expect(page.getByTestId("journey-what-if")).toBeVisible();
    await shot(page, "journeys-390-en-whatif", 390, 844);

    await page.locator("#journey-distance").fill("9");
    await page.getByTestId("journey-submit").click();
    await expect(page.getByTestId("journey-what-if")).toHaveAttribute(
      "data-same-distance",
      "false",
    );
    await shot(page, "journeys-390-en-whatif-blocked", 390, 844);

    await seed(page, { locale: "hi", consent: "off" });
    await mockReady(page, false);
    await hydrate(page, "/journeys");
    await page.getByTestId("journey-prefill").click();
    await page.getByTestId("journey-submit").click();
    await expect(page.getByTestId("journey-results")).toHaveAttribute("data-state", "ready");
    await shot(page, "journeys-390-hi-ready", 390, 844);

    // --- Community -------------------------------------------------------------
    await seed(page, { consent: "off" });
    await mockReady(page, false);
    await hydrate(page, "/community");
    await page.getByTestId("community-action-toggle").first().click();
    await shot(page, "community-390-en-selected", 390, 844);
    await page.getByTestId("open-share").click();
    await expect(page.getByTestId("share-dialog")).toBeVisible();
    await page.screenshot({ path: path.join(OUT, "community-390-en-share-dialog.png") });
    await page.keyboard.press("Escape");

    // --- Copilot ---------------------------------------------------------------
    await seed(page, { consent: "off" });
    await mockReady(page, true);
    await hydrate(page, "/copilot");
    await shot(page, "copilot-390-en-empty", 390, 844);

    await page.route("**/api/ai/copilot", (route: Route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          workflow: "copilot",
          scope: "today",
          generated: true,
          fallbackUsed: false,
          meta: { generated: true, fallback: false, model: MODEL, promptVersion: "v2" },
          answer: {
            directAnswer:
              "The cleaner window is before the evening rise, so ventilate the rooms early rather than after 18:00.",
            why: [
              "The forecast rises after 15:00 and peaks in the evening.",
              "Today's band is moderate.",
            ],
            limitation:
              "A regional model grid value describes an area, not a monitor on your street.",
            evidenceIds: ["aq.current", "band.current"],
          },
          failureCode: null,
          code: null,
          retryable: false,
          bundleId: "0123456789abcdef0123456789abcdef",
        }),
      }),
    );
    await page.getByTestId("copilot-input").fill("When should I ventilate?");
    await page.getByTestId("copilot-send").click();
    await expect(page.getByTestId("copilot-turn-assistant")).toHaveCount(1);
    // A simulation of a generated answer — hence `mock-` in the filename.
    await shot(page, "copilot-390-en-mock-answer", 390, 844);

    await seed(page, { locale: "hi", consent: "off" });
    await mockReady(page, false);
    await hydrate(page, "/copilot");
    await shot(page, "copilot-390-hi-empty", 390, 844);

    // --- Settings and methodology ---------------------------------------------
    await seed(page, { consent: "on" });
    await mockReady(page, false);
    await hydrate(page, "/settings");
    await shot(page, "settings-390-en-consent-on", 390, 844);

    await seed(page, { consent: "off" });
    await mockReady(page, false);
    await hydrate(page, "/settings");
    await shot(page, "settings-390-en-preview", 390, 844);

    await hydrate(page, "/methodology");
    await shot(page, "methodology-390-en-top", 390, 844);
    await shot(page, "methodology-1440-en-top", 1440);
  });
});
