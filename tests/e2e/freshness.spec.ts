import { expect, test, type Page } from "@playwright/test";

/**
 * The hero a reader can actually see. `next dev` can momentarily keep the previous
 * segment mounted alongside the new one after a `?state=` navigation (this file already
 * records that for `scenario-note`); scoping the layout assertions to the visible node
 * keeps them about the rendered column, not about a transient duplicate.
 */
function visibleHero(page: Page) {
  return page.getByTestId("air-quality-hero").filter({ visible: true });
}

/**
 * Phase 2.2 freshness contract (docs/PHASE_2_2_REPORT.md §Verification).
 *
 * The API is checked for all five states from the same fixture, and the screen is
 * checked for the two things that could go wrong visually: an expired sample
 * looking current, and an unavailable state looking blank.
 */

const SCENARIOS = ["fresh", "aging", "stale", "expired"] as const;

test.describe("API — freshness states", () => {
  for (const scenario of SCENARIOS) {
    test(`serves ${scenario} from one unchanged sample`, async ({ request }) => {
      const response = await request.get(`/api/air-quality?scenario=${scenario}&window=24h`);
      expect(response.status()).toBe(200);
      expect(response.headers()["cache-control"]).toBe("no-store");

      const body = await response.json();
      expect(body.meta.freshness.state).toBe(scenario);
      expect(body.meta.clock.basis).toBe("scenario");
      expect(body.meta.isDemo).toBe(true);
      expect(body.meta.demoProvenance).toBe("synthetic");
      expect(body.meta.fixtureId).toContain("synthetic");
      expect(body.data.area.id).toBe("mumbai");

      if (scenario === "expired") {
        // Expired never presents a current-looking value or a forecast.
        expect(body.data.concentration.state).toBe("absent");
        expect(body.data.concentration.reason).toBe("observation_expired");
        expect(body.data.band).toBeNull();
        expect(body.data.forecast).toEqual([]);
        expect(body.data.recordedSample.value).toBe(62);
        expect(body.data.recordedSample.label).toBe("recorded_sample_not_current");
        expect(body.meta.usableForCurrentGuidance).toBe(false);
        return;
      }

      expect(body.data.concentration.state).toBe("present");
      expect(body.data.concentration.value).toBe(62);
      expect(body.data.forecast).toHaveLength(6);
      expect(body.meta.usableForCurrentGuidance).toBe(true);
    });
  }

  test("reports the same sample timestamp in every state", async ({ request }) => {
    const observed = new Set<string>();
    const values = new Set<string>();
    for (const scenario of SCENARIOS) {
      const body = await (await request.get(`/api/air-quality?scenario=${scenario}`)).json();
      expect(body.meta.freshness.observedAt).toBe(body.data.concentration.observedAt);
      observed.add(body.meta.freshness.observedAt);
      values.add(String(body.data.recordedSample?.value ?? body.data.concentration.value));
    }
    expect([...observed]).toHaveLength(1);
    expect([...values]).toEqual(["62"]);
  });

  test("answers an unavailable provider with a typed 503 and no number", async ({ request }) => {
    const response = await request.get("/api/air-quality?scenario=unavailable");
    expect(response.status()).toBe(503);
    expect(response.headers()["cache-control"]).toBe("no-store");
    expect(response.headers()["content-type"]).toContain("application/problem+json");

    const text = await response.text();
    const body = JSON.parse(text);
    expect(body.code).toBe("AIR_QUALITY_UNAVAILABLE");
    expect(body.reason).toBe("provider_unavailable");
    expect(body.usableForCurrentGuidance).toBe(false);
    expect(body.freshness.state).toBe("unavailable");
    expect(body.provider.isLive).toBe(false);
    expect(text).not.toContain("µg/m³");
    expect(text).not.toMatch(/\b62\b/);
  });

  test("does not serve a cached freshness label", async ({ request }) => {
    const fresh = await (await request.get("/api/air-quality?scenario=fresh")).json();
    const stale = await (await request.get("/api/air-quality?scenario=stale")).json();
    expect(fresh.data.concentration.observedAt).toBe(stale.data.concentration.observedAt);
    expect(fresh.data.concentration.value).toBe(stale.data.concentration.value);
    expect(fresh.meta.freshness.state).toBe("fresh");
    expect(stale.meta.freshness.state).toBe("stale");
  });

  test("keeps strict query validation", async ({ request }) => {
    expect((await request.get("/api/air-quality?scenario=nope")).status()).toBe(400);
    expect((await request.get("/api/air-quality?area=delhi")).status()).toBe(400);
    const unknown = await request.get("/api/air-quality?window=7d");
    expect(unknown.status()).toBe(400);
    expect((await unknown.json()).code).toBe("INVALID_INPUT");
  });
});

test.describe("Today — freshness on screen", () => {
  test("shows each state as a chip next to the sample badge", async ({ page }) => {
    for (const scenario of ["fresh", "aging", "stale"]) {
      await page.goto(`/?state=${scenario}`);
      const hero = visibleHero(page);
      await expect(hero).toHaveAttribute("data-currency", "current");
      await expect(hero).toHaveAttribute("data-freshness", scenario);
      await expect(hero.getByTestId("freshness-badge")).toHaveAttribute("data-state", scenario);
      await expect(hero).toContainText("Sample data");
      await expect(hero.getByTestId("pm25-value")).toHaveText("62");
      // Dev fast refresh can momentarily leave a stale duplicate node behind.
      await expect(page.getByTestId("scenario-note").filter({ visible: true })).toHaveCount(1);
      await expect(page.getByTestId("dev-scenario-badge")).toContainText(scenario);
    }
  });

  test("keeps the sample visible while calling a stale sample stale", async ({ page }) => {
    await page.goto("/?state=stale");
    const hero = visibleHero(page);
    await expect(hero.getByTestId("freshness-badge")).toContainText("Stale");
    await expect(hero.getByTestId("freshness-notice")).toContainText("more than 6 hours");
    await expect(page.getByTestId("forecast-chart")).toBeVisible();
    await expect(page.getByTestId("plan-timeline")).toBeVisible();
  });

  test("never shows an expired sample as the current hour", async ({ page }) => {
    await page.goto("/?state=expired");
    const hero = visibleHero(page);
    await expect(hero).toHaveAttribute("data-currency", "expired");
    await expect(hero.getByTestId("freshness-badge")).toContainText("Expired");
    await expect(hero.getByTestId("pm25-value")).toHaveCount(0);
    await expect(page.getByTestId("band-name")).toHaveCount(0);
    await expect(page.getByTestId("forecast-chart")).toHaveCount(0);
    await expect(page.getByTestId("plan-timeline")).toHaveCount(0);
    await expect(hero.getByTestId("hero-absence-title")).toBeVisible();
    await expect(hero.getByTestId("recorded-sample")).toContainText("62");
    await expect(hero.getByTestId("recorded-sample")).toContainText("not current");
    await expect(hero).toContainText("Expired");
    await expect(hero).toContainText("Sample data");
    // The absence is explained, not left as a dash.
    await expect(hero).toContainText(/too old/i);
  });

  test("explains an unavailable provider instead of showing a number", async ({ page }) => {
    await page.goto("/?state=unavailable");
    const panel = page.getByTestId("today-unavailable");
    await expect(panel).toBeVisible();
    await expect(panel).toContainText("No reading to show");
    await expect(panel).toContainText(/not responding/i);
    await expect(panel.getByTestId("today-unavailable-meta")).toContainText("Provider");
    await expect(panel).toContainText("Sample data");
    await expect(page.getByTestId("pm25-value")).toHaveCount(0);
    await expect(page.getByTestId("forecast-chart")).toHaveCount(0);
  });

  test("keeps the evidence panel usable when the sample has expired", async ({ page }) => {
    await page.goto("/?state=expired");
    const toggle = page.getByTestId("evidence-toggle");
    await toggle.focus();
    await page.keyboard.press("Enter");
    const region = page.getByTestId("evidence-region");
    await expect(region).toBeVisible();
    await expect(region).toContainText("mumbai-synthetic-2026-11-20T09Z");
    await expect(region.getByTestId("evidence-freshness")).toContainText("Expired");
    await expect(region).toContainText("Recorded sample");
    await expect(region).toContainText("Scenario clock");
    await expect(region.getByTestId("freshness-policy")).toContainText("Fresh under 2 h");
  });

  test("keeps the sample-clock explanation in Hindi", async ({ page }) => {
    await page.goto("/?state=stale");
    await page.getByRole("button", { name: "Language" }).click();
    await page.getByRole("menuitemradio", { name: "हिन्दी" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "hi");
    const hero = visibleHero(page);
    await expect(hero.getByTestId("freshness-badge")).toContainText("पुराना");
    await expect(page.getByTestId("scenario-note")).toContainText("परिदृश्य घड़ी");
    await expect(hero.getByTestId("pm25-value")).toHaveText("62");
  });
});

test.describe("Today — freshness on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("fits the transient states in one column", async ({ page }) => {
    for (const scenario of ["aging", "expired"]) {
      await page.goto(`/?state=${scenario}`);
      // The dev server can keep the suspended segment mounted alongside the settled
      // one, one of them hidden. A reader sees exactly one hero, so the measurement is
      // taken on the visible one — the assertion is about the rendered column, not
      // about a hidden duplicate in the streamed tree.
      const hero = visibleHero(page);
      await expect(hero).toHaveCount(1);
      const box = await hero.boundingBox();
      expect(box?.width ?? 0).toBeLessThanOrEqual(390);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(1);
      if (scenario === "expired") {
        await expect(hero.getByTestId("recorded-sample")).toBeVisible();
      }
      await expect(hero.getByTestId("freshness-badge")).toBeVisible();
    }
  });
});
