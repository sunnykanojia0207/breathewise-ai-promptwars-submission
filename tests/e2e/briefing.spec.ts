import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type Route } from "@playwright/test";

/**
 * Phase 3.6 — the Daily Briefing on Today (OD-3.7: one JSON response, never SSE).
 *
 * What must hold, in a real browser:
 *  - the deterministic briefing is what first paint shows, server-rendered, with
 *    the "not AI" label — and with AI disabled the page posts nothing at all;
 *  - a completed, validated JSON answer replaces it inside one `aria-live` region,
 *    labelled with the model the readiness probe reports, without moving focus;
 *  - a malformed, timed-out or rate-limited response leaves the deterministic
 *    briefing in place and says which reason applies;
 *  - exactly one next action is shown, and it is a plan rule;
 *  - evidence chips appear only after the whole answer has validated;
 *  - the request body carries no `bw.v1` value, and household facts appear only
 *    when the second preference is on;
 *  - English and Hindi are both complete, and axe is clean at 390 and 1440.
 *
 * Every network call is mocked with `page.route`. Nothing here contacts a provider.
 */

const ORIGIN = `http://127.0.0.1:${Number(process.env.PLAYWRIGHT_PORT ?? 3100)}`;
const CONSENT_KEY = "bw.v1.consent";
const MODEL = "gemini-3.5-flash-lite";

const ANSWER = {
  summary: "Air is moderate across the sample window and eases towards the evening.",
  meaning: "The band is indicative: 24-hour breakpoints applied to a three-hourly forecast.",
  actions: [
    { ruleId: "ventilate_before_peak", sentence: "Air the rooms before the evening rise." },
  ],
  limitation: "A regional model grid value describes an area, not a monitor on your street.",
  evidenceIds: ["aq.current", "band.current", "rule.ventilate_before_peak"],
};

async function seed(page: Page, options: { locale?: "en" | "hi"; consent?: boolean } = {}) {
  const { locale = "en", consent = false } = options;
  await page.context().addCookies([{ name: "bw.lang", value: locale, url: ORIGIN }]);
  await page.addInitScript(
    ([key, value]) => {
      window.localStorage.removeItem(key as string);
      if (value) window.localStorage.setItem(key as string, value as string);
    },
    [
      CONSENT_KEY,
      consent
        ? JSON.stringify({
            v: 1,
            savedAt: "2026-11-25T06:00:00.000Z",
            aiNarration: true,
            shareHouseholdContext: false,
          })
        : "",
    ] as const,
  );
}

/** The readiness probe is what tells the UI a model exists; mock it to enable the upgrade. */
async function mockConfigured(page: Page, configured = true) {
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

function envelope(body: Record<string, unknown>) {
  return JSON.stringify({
    workflow: "briefing",
    generated: true,
    fallbackUsed: false,
    meta: { generated: true, fallback: false, model: MODEL, promptVersion: "v1" },
    answer: ANSWER,
    failureCode: null,
    code: null,
    retryable: false,
    bundleId: "0123456789abcdef0123456789abcdef",
    factsId: "0123456789abcdef0123456789abcdef",
    ...body,
  });
}

async function hydrate(page: Page, path = "/") {
  await page.goto(path);
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === "true", null, {
    timeout: 60_000,
  });
}

const briefing = (page: Page) => page.getByTestId("briefing-preview");

test.describe("briefing — deterministic first paint", () => {
  test("renders four parts, one plan action and the not-AI label", async ({ page }) => {
    await seed(page);
    await hydrate(page);

    const card = briefing(page);
    await expect(card).toBeVisible();
    await expect(page.getByTestId("briefing-ai")).toHaveAttribute("data-phase", "deterministic");
    await expect(page.getByTestId("ai-surface")).toHaveAttribute("data-ai", "fallback");
    await expect(page.getByTestId("ai-surface")).toContainText("BreatheWise explanation (not AI)");

    await expect(page.getByTestId("briefing-what")).toBeVisible();
    await expect(page.getByTestId("briefing-means")).toBeVisible();
    await expect(page.getByTestId("briefing-limitation")).toBeVisible();
    await expect(page.getByTestId("briefing-action")).toContainText(
      /cleanest window|Air the rooms|Close windows|outdoor block/i,
    );
    await expect(page.getByTestId("briefing-action-why")).toContainText("µg/m³");

    // Exactly one action: one rule title, one "why" line, no second action block.
    await expect(page.getByTestId("briefing-action")).toHaveCount(1);
    await expect(page.getByTestId("briefing-action-sentence")).toHaveCount(0);

    // Filled from the sample fixture, and said so.
    await expect(card).toContainText("µg/m³");
    await expect(page.getByTestId("briefing-sample-note")).toContainText(
      "Sample data for demonstration",
    );
    await expect(page.getByTestId("briefing-provenance")).toContainText(
      "AI narration is not configured",
    );
    await expect(page.getByTestId("evidence-chips")).toBeVisible();
  });

  test("posts nothing while the narrator is disabled", async ({ page }) => {
    const posts: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST" && request.url().includes("/api/ai/")) {
        posts.push(request.url());
      }
    });

    await seed(page);
    await hydrate(page);
    await page.waitForTimeout(800);

    await expect(page.getByTestId("briefing-ai")).toHaveAttribute("data-phase", "deterministic");
    expect(posts).toEqual([]);
    // No configuration request either: the probe is a GET and it must say "not configured".
    await expect(page.getByTestId("ai-badge")).toHaveAttribute("data-ai", "fallback");
  });

  test("shows one plan rule and nothing that looks like a measurement indoors", async ({
    page,
  }) => {
    await seed(page);
    await hydrate(page);
    const text = (await page.getByTestId("briefing-ai").innerText()).toLowerCase();
    for (const forbidden of ["measured indoor", "your neighbourhood", "aqi", "guarantee"]) {
      expect(text).not.toContain(forbidden);
    }
  });
});

test.describe("briefing — a validated answer", () => {
  test("replaces the deterministic text with one labelled, cited answer", async ({ page }) => {
    let body: Record<string, unknown> | null = null;
    await mockConfigured(page);
    await page.route("**/api/ai/briefing", async (route) => {
      body = route.request().postDataJSON() as Record<string, unknown>;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: envelope({}),
      });
    });

    await seed(page, { consent: true });
    await hydrate(page);

    const surface = page.getByTestId("ai-surface");
    await expect(surface).toHaveAttribute("data-ai", "generated", { timeout: 20_000 });
    await expect(page.getByTestId("briefing-ai")).toHaveAttribute("data-phase", "generated");
    await expect(page.getByTestId("ai-badge")).toHaveAttribute("data-ai", "generated");
    await expect(page.getByTestId("ai-badge")).toContainText(MODEL);
    await expect(page.getByTestId("briefing-what")).toContainText(ANSWER.summary);
    await expect(page.getByTestId("briefing-action-sentence")).toContainText(
      ANSWER.actions[0].sentence,
    );
    await expect(page.getByTestId("briefing-limitation")).toContainText(ANSWER.limitation);
    await expect(page.getByTestId("briefing-provenance")).toContainText("AI-generated");

    // Evidence appears only with the validated answer, and only from the bundle.
    const chips = page.getByTestId("evidence-chips").locator("[data-evidence-id]");
    await expect(chips).toHaveCount(3);

    // The body carries the facts id and nothing from local storage.
    expect(body).not.toBeNull();
    const serialised = JSON.stringify(body);
    expect(serialised).toContain("factsId");
    for (const forbidden of ["bw.v1", "savedAt", "indoorSources", "hasPurifier"]) {
      expect(serialised).not.toContain(forbidden);
    }
    expect(Object.keys(body as unknown as Record<string, unknown>).sort()).toEqual([
      "factsId",
      "language",
      "style",
    ]);
  });

  test("does not move focus when the answer arrives", async ({ page }) => {
    await mockConfigured(page);
    await page.route("**/api/ai/briefing", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: envelope({}),
      }),
    );

    await seed(page, { consent: true });
    await hydrate(page);
    await page
      .getByTestId("briefing-what")
      .click({ position: { x: 4, y: 4 } })
      .catch(() => {});
    const before = await page.evaluate(() => document.activeElement?.tagName ?? "BODY");

    await expect(page.getByTestId("ai-surface")).toHaveAttribute("data-ai", "generated", {
      timeout: 20_000,
    });

    const after = await page.evaluate(() => document.activeElement?.tagName ?? "BODY");
    expect(after).toBe(before);
    // The one announcement region is polite, and there is exactly one of them.
    const live = page.locator('[data-testid="ai-answer-region"][aria-live="polite"]');
    await expect(live).toHaveCount(1);
  });
});

test.describe("briefing — handled failures keep the deterministic text", () => {
  test("falls back on a malformed answer", async ({ page }) => {
    await mockConfigured(page);
    await page.route("**/api/ai/briefing", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          workflow: "briefing",
          generated: true,
          fallbackUsed: false,
          answer: { summary: "Only a summary.", actions: [] },
          failureCode: null,
        }),
      }),
    );

    await seed(page, { consent: true });
    await hydrate(page);

    await expect(page.getByTestId("briefing-ai")).toHaveAttribute("data-phase", "failed", {
      timeout: 20_000,
    });
    await expect(page.getByTestId("ai-surface")).toHaveAttribute("data-ai", "fallback");
    await expect(page.getByTestId("ai-unavailable")).toContainText("AI_INVALID_OUTPUT");
    // The deterministic four parts are still on screen: nothing was half-rendered.
    await expect(page.getByTestId("briefing-what")).toContainText("µg/m³");
    await expect(page.getByTestId("briefing-action-sentence")).toHaveCount(0);
  });

  test("falls back on a timeout, and offers a retry", async ({ page }) => {
    await mockConfigured(page);
    await page.route("**/api/ai/briefing", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          workflow: "briefing",
          generated: false,
          fallbackUsed: true,
          failureCode: "AI_TIMEOUT",
          code: "AI_TIMEOUT",
          retryable: true,
          answer: null,
        }),
      }),
    );

    await seed(page, { consent: true });
    await hydrate(page);

    await expect(page.getByTestId("ai-unavailable")).toContainText("AI_TIMEOUT", {
      timeout: 20_000,
    });
    await expect(
      page.getByTestId("ai-unavailable").getByRole("button", { name: /try again/i }),
    ).toBeVisible();
    await expect(page.getByTestId("ai-surface")).toHaveAttribute("data-ai", "fallback");
  });

  test("falls back on the rate limit without a retry loop", async ({ page }) => {
    let calls = 0;
    await mockConfigured(page);
    await page.route("**/api/ai/briefing", (route) => {
      calls += 1;
      return route.fulfill({
        status: 429,
        contentType: "application/json",
        headers: { "retry-after": "7" },
        body: JSON.stringify({
          type: "about:blank",
          title: "Too many requests",
          status: 429,
          code: "RATE_LIMITED",
          retryable: true,
        }),
      });
    });

    await seed(page, { consent: true });
    await hydrate(page);

    await expect(page.getByTestId("ai-unavailable")).toContainText("RATE_LIMITED", {
      timeout: 20_000,
    });
    await page.waitForTimeout(600);
    expect(calls).toBe(1);
    await expect(page.getByTestId("briefing-action")).toBeVisible();
  });

  test("never retries on its own, and asks exactly once per page load", async ({ page }) => {
    let calls = 0;
    await mockConfigured(page);
    await page.route("**/api/ai/briefing", (route) => {
      calls += 1;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: envelope({}),
      });
    });

    await seed(page, { consent: true });
    await hydrate(page);
    await expect(page.getByTestId("ai-surface")).toHaveAttribute("data-ai", "generated", {
      timeout: 20_000,
    });
    await page.waitForTimeout(800);
    expect(calls).toBe(1);
  });
});

test.describe("briefing — language", () => {
  test("states the four parts and the fallback label in Hindi", async ({ page }) => {
    await seed(page, { locale: "hi" });
    await hydrate(page);

    await expect(page.getByTestId("ai-surface")).toContainText("BreatheWise की व्याख्या (AI नहीं)");
    await expect(page.getByTestId("briefing-what")).toContainText("आज कैसा है");
    await expect(page.getByTestId("briefing-means")).toContainText("इसका अर्थ");
    await expect(page.getByTestId("briefing-action")).toContainText("अगला एक कदम");
    await expect(page.getByTestId("briefing-limitation")).toContainText("सीमा");
  });
});

test.describe("briefing — accessibility", () => {
  for (const locale of ["en", "hi"] as const) {
    test(`has no serious axe violation (${locale})`, async ({ page }, testInfo) => {
      const width = testInfo.project.use.viewport?.width ?? 0;
      test.skip(![390, 1440].includes(width), "axe runs at 390 and 1440");

      await seed(page, { locale });
      await hydrate(page);
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      const serious = results.violations.filter(
        (violation) => violation.impact === "serious" || violation.impact === "critical",
      );
      expect(serious.map((violation) => violation.id)).toEqual([]);
    });

    test(`has no serious axe violation with a generated answer (${locale})`, async ({
      page,
    }, testInfo) => {
      const width = testInfo.project.use.viewport?.width ?? 0;
      test.skip(![390, 1440].includes(width), "axe runs at 390 and 1440");

      await mockConfigured(page);
      await page.route("**/api/ai/briefing", (route) =>
        route.fulfill({ status: 200, contentType: "application/json", body: envelope({}) }),
      );
      await seed(page, { locale, consent: true });
      await hydrate(page);
      await expect(page.getByTestId("ai-surface")).toHaveAttribute("data-ai", "generated", {
        timeout: 20_000,
      });

      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      const serious = results.violations.filter(
        (violation) => violation.impact === "serious" || violation.impact === "critical",
      );
      expect(serious.map((violation) => violation.id)).toEqual([]);
    });
  }
});
