import { expect, test } from "@playwright/test";

/**
 * Phase 2.1 interaction contract (docs/PHASE_2_1_REPORT.md §Verification).
 *
 * Every assertion here is about something a family would actually do: read the
 * number, question it, open the evidence, check the forecast, switch language, leave
 * for Indoors. Nothing asserts internal class names.
 */
test.describe("Today — data and provenance", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("shows one sample value with its unit and band, never as a live reading", async ({
    page,
  }) => {
    const hero = page.getByTestId("air-quality-hero");
    await expect(hero).toBeVisible();
    await expect(page.getByTestId("pm25-value")).toHaveText("62");
    await expect(hero).toContainText("µg/m³");
    await expect(page.getByTestId("band-name")).toHaveText(/Moderate/);
    await expect(hero).toContainText("Sample data");
    await expect(hero).not.toContainText("live");
    await expect(hero).not.toContainText("measured station");
  });

  test("shows the six-band ledger and the regional-grid caveat", async ({ page }) => {
    const ledger = page.getByTestId("air-ledger");
    await expect(ledger).toBeVisible();
    await expect(ledger).toHaveAttribute("data-band", "3");
    await expect(ledger).toContainText(/CPCB/);
    // The band is indicative: 24-hour CPCB breakpoints on a three-hourly forecast.
    const disclosure = ledger.getByTestId("band-averaging-disclosure");
    await expect(disclosure).toContainText(/24-hour concentration breakpoints/i);
    await expect(disclosure).toContainText(/three-hourly|3-hour/i);
    await expect(disclosure).toContainText(/not an official CPCB AQI value/i);
    // 62 µg/m³ is well below the display ceiling, so no cap note is shown.
    await expect(ledger).toHaveAttribute("data-meter-capped", "false");
    await expect(ledger.getByTestId("meter-capped-note")).toHaveCount(0);
    await expect(ledger.getByTestId("ledger-segments").locator("span")).toHaveCount(6);
    await expect(ledger.getByTestId("ledger-marker")).toBeVisible();
    await expect(page.getByTestId("air-quality-hero")).toContainText(/regional model grid/i);
  });

  test("opens the evidence panel from the keyboard and closes it again", async ({ page }) => {
    const toggle = page.getByTestId("evidence-toggle");
    const region = page.getByTestId("evidence-region");

    await expect(region).toBeHidden();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");

    await toggle.focus();
    await page.keyboard.press("Enter");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(region).toBeVisible();
    await expect(region).toContainText("mumbai-synthetic-2026-11-20T09Z");
    await expect(region).toContainText("Sample data");

    await page.keyboard.press("Enter");
    await expect(region).toBeHidden();

    await toggle.click();
    await expect(region).toBeVisible();
  });

  test("draws the forecast from the fixture and offers the same data as a table", async ({
    page,
  }) => {
    const chart = page.getByTestId("forecast-chart");
    await expect(chart).toBeVisible();
    await expect(chart).toContainText("Sample data");

    const svg = chart.locator("svg[role='img']:visible");
    await expect(svg).toHaveAttribute("aria-label", /forecast/i);
    await expect(svg.locator("circle")).toHaveCount(6);

    await chart.locator("summary").click();
    const rows = chart.locator("tbody tr");
    await expect(rows).toHaveCount(6);
    await expect(rows.first()).toContainText("µg/m³");
  });
});

test.describe("Today — plan and briefing", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("gives one action per period, each with evidence and a limitation", async ({ page }) => {
    const items = page.getByTestId("plan-timeline").locator("ol > li");
    await expect(items).toHaveCount(3);
    await expect(items.nth(0)).toContainText(/Morning/i);
    await expect(items.nth(1)).toContainText(/Afternoon/i);
    await expect(items.nth(2)).toContainText(/Evening/i);

    for (let index = 0; index < 3; index += 1) {
      const item = items.nth(index);
      await expect(item).toContainText("µg/m³");
      await expect(item).toContainText(/confidence/i);
    }
  });

  test("labels the briefing as a not-AI fallback with four parts and one action", async ({
    page,
  }) => {
    const briefing = page.getByTestId("briefing-preview");
    await expect(briefing).toBeVisible();
    // Phase 3.6: the slot now carries the four-part briefing with an explicit label.
    await expect(briefing).toContainText("BreatheWise explanation (not AI)");
    await expect(briefing.getByTestId("briefing-parts").locator("li")).toHaveCount(4);
    await expect(briefing.getByTestId("briefing-action")).toHaveCount(1);
    await expect(briefing.getByTestId("ai-surface")).toHaveAttribute("data-ai", "fallback");
    await expect(briefing.getByTestId("briefing-ai")).toHaveAttribute(
      "data-phase",
      "deterministic",
    );
  });

  test("routes to Copilot and returns to Today with browser back", async ({ page }) => {
    await page
      .getByTestId("briefing-preview")
      .getByRole("link", { name: /Copilot/ })
      .click();
    await expect(page).toHaveURL(/\/copilot\?scope=today/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/Copilot/);

    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByTestId("air-quality-hero")).toBeVisible();
  });

  test("quick navigation offers four working destinations with honest state badges", async ({
    page,
  }) => {
    const tiles = page.getByTestId("quick-nav").locator("li");
    await expect(tiles).toHaveCount(4);
    await expect(page.getByTestId("quick-nav")).toContainText("Planned");
    await expect(page.getByTestId("quick-nav")).toContainText("Available now");

    await tiles.nth(0).getByRole("link").click();
    await expect(page).toHaveURL(/\/indoors/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });
});

test.describe("Today — language and states", () => {
  test("switches the dashboard copy to Hindi and keeps the numbers identical", async ({ page }) => {
    await page.goto("/");
    const value = await page.getByTestId("pm25-value").textContent();

    await page.getByRole("button", { name: /language/i }).click();
    await page.getByRole("menuitemradio", { name: /हिन्दी/ }).click();

    await expect(page.getByTestId("band-name")).toHaveText("मध्यम");
    await expect(page.getByTestId("pm25-value")).toHaveText(value ?? "62");
    await expect(page.locator("html")).toHaveAttribute("lang", "hi");
    await expect(page.getByTestId("plan-timeline")).toContainText("सुबह");

    await page.reload();
    await expect(page.getByTestId("band-name")).toHaveText("मध्यम");
  });

  test("renders skeleton, unavailable and error states when asked", async ({ page }) => {
    // `:visible` because a dev-mode re-render can leave the previous state's node in
    // the tree for a frame; the user-visible state is the one that matters here.
    await page.goto("/?state=loading");
    await expect(page.locator('[data-testid="today-skeleton"]:visible')).toBeVisible();
    await expect(page.getByTestId("air-quality-hero")).toHaveCount(0);

    await page.goto("/?state=unavailable");
    const unavailable = page.locator('[data-testid="today-unavailable"]:visible');
    await expect(unavailable).toBeVisible();
    await expect(unavailable).toContainText(/No reading/i);

    await page.goto("/?state=error");
    const error = page.locator('[data-testid="today-error"]:visible');
    await expect(error).toBeVisible();
    await expect(error).toContainText("?state=error");
  });

  test("respects reduced motion: no running animations on the chart", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(
      page.getByTestId("forecast-chart").locator("svg[role='img']:visible path").first(),
    ).toBeVisible();
    const running = await page.evaluate(() => document.getAnimations().length);
    expect(running).toBe(0);
  });

  test("has no serious or critical accessibility violations", async ({ page }) => {
    const { default: AxeBuilder } = await import("@axe-core/playwright");
    await page.goto("/");
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    const serious = results.violations.filter(
      (violation) => violation.impact === "serious" || violation.impact === "critical",
    );
    expect(serious.map((violation) => `${violation.id}: ${violation.nodes.length}`)).toEqual([]);
  });
});

test.describe("GET /api/air-quality", () => {
  test("returns the same sample value the screen shows, with provenance", async ({ request }) => {
    const response = await request.get("/api/air-quality?area=mumbai");
    expect(response.status()).toBe(200);
    expect(response.headers()["cache-control"]).toBe("no-store");

    const body = await response.json();
    expect(body.data.concentration.value).toBe(62);
    expect(body.data.concentration.state).toBe("present");
    expect(body.data.band.basis).toBe("CPCB PM2.5 concentration category");
    // Category position, not an AQI index value.
    expect(body.data.band.ordinal).toBe(3);
    expect(body.data.band).not.toHaveProperty("index");
    expect(body.data.band.indicative).toBe(true);
    expect(body.data.band.averaging).toMatchObject({
      reference: "24-hour",
      forecast: "three-hourly",
      limitationCode: "cpcb_24h_reference_3h_forecast",
    });
    expect(body.data.concentration.limitationCodes).toContain("cpcb_24h_reference_3h_forecast");
    expect(body.meta.isDemo).toBe(true);
    expect(body.meta.demoProvenance).toBe("synthetic");
    expect(body.meta.fixtureId).toContain("synthetic");
    expect(JSON.stringify(body)).not.toMatch(/\blive\b/);
  });

  test("returns the forecast only when the window asks for it", async ({ request }) => {
    const current = await (await request.get("/api/air-quality?area=mumbai")).json();
    expect(current.data.forecast).toEqual([]);

    const day = await (await request.get("/api/air-quality?area=mumbai&window=24h")).json();
    expect(day.data.forecast).toHaveLength(6);
    expect(day.data.forecast[0].at).toBeTruthy();
    expect(day.data.forecast[0].concentration.unit).toBe("µg/m³");
  });

  test("refuses an area it does not have instead of inventing one", async ({ request }) => {
    const response = await request.get("/api/air-quality?area=delhi");
    expect(response.status()).toBe(400);
    expect(response.headers()["content-type"]).toContain("application/problem+json");
    const body = await response.json();
    expect(body.code).toBe("INVALID_INPUT");
    expect(body.detail).toContain("mumbai");
  });

  test("refuses an unknown query parameter", async ({ request }) => {
    const response = await request.get("/api/air-quality?area=mumbai&aqi=1");
    expect(response.status()).toBe(400);
  });
});
