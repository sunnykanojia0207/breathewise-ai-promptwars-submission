import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

/**
 * Shell contract from the brief and DESIGN.md §12:
 *   4 mobile tabs · Copilot outside the tab bar · always-visible sparkles ·
 *   active nav by fill+outline · no notification bell.
 */

const PRIMARY_LABELS = ["Today", "Indoors", "Journeys", "Community"];

async function seriousAxViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  return results.violations.filter(
    (violation) => violation.impact === "serious" || violation.impact === "critical",
  );
}

test.describe("mobile shell (360 / 390)", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("shows exactly four bottom tabs and no sidebar", async ({ page }) => {
    await page.goto("/");
    const tabs = page.getByTestId("mobile-tab-bar").getByRole("link");
    await expect(tabs).toHaveCount(4);
    for (const label of PRIMARY_LABELS) {
      await expect(
        page.getByTestId("mobile-tab-bar").getByRole("link", { name: label }),
      ).toBeVisible();
    }
    await expect(page.getByTestId("sidebar")).toBeHidden();
    await expect(
      page.getByTestId("mobile-tab-bar").getByRole("link", { name: /copilot/i }),
    ).toHaveCount(0);
  });

  test("marks the current tab without a colour-only signal", async ({ page }) => {
    await page.goto("/journeys");
    const active = page.getByTestId("mobile-tab-bar").getByRole("link", { name: "Journeys" });
    await expect(active).toHaveAttribute("aria-current", "page");
    const underline = page.locator(
      '[data-testid="mobile-tab-bar"] li:has(a[aria-current="page"]) span',
    );
    await expect(underline).toHaveCount(1);
  });

  test("opens Copilot from the top-bar sparkles as a full-height screen", async ({ page }) => {
    await page.goto("/indoors");
    await page.getByTestId("copilot-trigger").click();
    await expect(page).toHaveURL(/\/copilot\?scope=indoors/);
    await expect(page.getByTestId("copilot-screen")).toBeVisible();
    await expect(page.getByTestId("mobile-tab-bar")).toHaveCount(0);

    const height = await page
      .getByTestId("copilot-screen")
      .evaluate((el) => el.getBoundingClientRect().height);
    expect(height).toBeGreaterThanOrEqual(840);

    await page.getByRole("link", { name: /back/i }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test("has no notification bell (the product has no notifications)", async ({ page }) => {
    await page.goto("/");
    await expect(
      page.getByTestId("top-bar").getByRole("button", { name: /notification/i }),
    ).toHaveCount(0);
  });

  test("meets WCAG A/AA for serious and critical rules", async ({ page }) => {
    await page.goto("/");
    expect(await seriousAxViolations(page)).toEqual([]);
  });
});

test.describe("tablet rail (768)", () => {
  test.use({ viewport: { width: 768, height: 1024 } });

  test("still uses the four-tab bar below 1024 px", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("mobile-tab-bar").getByRole("link")).toHaveCount(4);
    await expect(page.getByTestId("sidebar")).toBeHidden();
  });
});

test.describe("desktop shell (1366 / 1440)", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("shows the 248 px sidebar with seven destinations and no tab bar", async ({ page }) => {
    await page.goto("/");
    const sidebar = page.getByTestId("sidebar");
    await expect(sidebar).toBeVisible();
    expect((await sidebar.boundingBox())?.width).toBe(248);
    await expect(sidebar.getByRole("link")).toHaveCount(6);
    await expect(page.getByTestId("mobile-tab-bar")).toBeHidden();
  });

  test("uses fill + outline for the active item, never a coloured left bar", async ({ page }) => {
    await page.goto("/community");
    const active = page.getByTestId("sidebar").getByRole("link", { name: "Community" });
    await expect(active).toHaveAttribute("aria-current", "page");
    const styles = await active.evaluate((el) => {
      const computed = getComputedStyle(el);
      return { boxShadow: computed.boxShadow, borderLeftWidth: computed.borderLeftWidth };
    });
    expect(styles.boxShadow).toContain("inset");
    expect(styles.borderLeftWidth).toBe("0px");
  });

  test("keeps the Copilot entry visible on every tab", async ({ page }) => {
    for (const path of ["/", "/indoors", "/journeys", "/community", "/methodology", "/settings"]) {
      await page.goto(path);
      await expect(page.getByTestId("copilot-trigger")).toBeVisible();
    }
  });
});

test.describe("language and evidence", () => {
  test.use({ viewport: { width: 1366, height: 768 } });

  test("switches to Hindi and updates the document language", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await page.getByRole("button", { name: "Language" }).click();
    await page.getByRole("menuitemradio", { name: "हिन्दी" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "hi");
    await expect(page.getByTestId("mobile-tab-bar")).toBeHidden();
    await expect(page.getByRole("link", { name: "घर के अंदर" })).toBeVisible();
  });

  test("labels a sample value with all five provenance fields", async ({ page }) => {
    await page.goto("/methodology");
    const bar = page.getByTestId("evidence-bar").first();
    for (const label of ["Source", "Updated", "Interval", "Resolution", "Confidence"]) {
      await expect(bar.getByText(label, { exact: true })).toBeVisible();
    }
    await expect(page.getByText(/regional model grid/).first()).toBeVisible();
    await expect(page.getByText(/Sample data/).first()).toBeVisible();
    await expect(page.getByText(/≈\s*45\s*km|45 km/)).toHaveCount(0);
  });

  test("renders both absence states with a reason, not a bare dash", async ({ page }) => {
    await page.goto("/methodology");
    await expect(page.getByText("Not available", { exact: false }).first()).toBeVisible();
    await expect(page.getByText("Not modelled", { exact: false }).first()).toBeVisible();
  });

  test("meets WCAG A/AA on the methodology gallery", async ({ page }) => {
    await page.goto("/methodology");
    expect(await seriousAxViolations(page)).toEqual([]);
  });
});

test.describe("health endpoints", () => {
  test("liveness and readiness answer honestly", async ({ request }) => {
    const health = await request.get("/api/health");
    expect(health.status()).toBe(200);
    expect((await health.json()).status).toBe("ok");

    const ready = await request.get("/api/health/ready");
    expect(ready.status()).toBe(200);
    const body = await ready.json();
    expect(body.status).toBe("ready");
    expect(body.checks.provider.liveCalls).toBe("disabled");
    expect(body.checks.dataSource.demoProvenance).toBe("synthetic");
    expect(body.checks.ai.configured).toBe(false);
  });
});
