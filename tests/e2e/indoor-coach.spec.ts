import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type Route } from "@playwright/test";

/**
 * Phase 3.8 — the Indoor Coach (ADR-037).
 *
 * What must hold in a real browser:
 *  - the deterministic explanation is complete on first paint and nothing is posted
 *    on mount (OD-3.21);
 *  - with either consent off, and in a build with no model, there is **no button** and
 *    **zero** AI requests (OD-3.20);
 *  - when a narrator is mocked as configured, one click sends exactly
 *    `{ language, style, inputs }` — no plan, no action id, no room, no CADR (OD-3.16);
 *  - the plan, the sizing calculator and the household answers are untouched, and room
 *    dimensions never appear in a request or in storage;
 *  - a validated answer (mocked) renders the plan's own actions in the coach's order,
 *    with chips filtered to that plan; a malformed answer leaves the deterministic
 *    floor in place;
 *  - EN + HI, axe clean at 390/1440, no horizontal overflow at 360.
 *
 * Every AI response is mocked with `page.route`. This build cannot produce one.
 */

const ORIGIN = `http://127.0.0.1:${Number(process.env.PLAYWRIGHT_PORT ?? 3201)}`;
const MODEL = "gemini-3.5-flash-lite";

const INPUTS = {
  kitchenExhaust: "sometimes",
  hasPurifier: false,
  indoorSources: ["incense"],
  sensitiveMember: "no",
} as const;

/** The plan this household produces: six actions, so the bundle is the whole plan. */
const BUNDLED = [
  "free-smoke-outdoors",
  "free-air-out-when-cleaner",
  "free-close-windows-when-outdoor-poor",
  "free-reduce-indoor-burning",
  "equipment/portable-air-cleaner".replace("/", "-"),
];

const FALLBACK = {
  kind: "fallback",
  code: "AI_DISABLED",
  workflow: "indoor-coach",
  language: "en",
  reason: "The AI narrator is switched off in this build, so this is the plain-language version.",
  body: "The indoor steps below are the cited indoor actions in their fixed order.",
  limitation: "Deterministic text written by this app's own rules. No model output was used.",
  evidenceIds: ["indoor.free-smoke-outdoors"],
  generated: false,
  promptVersion: "v2",
};

function envelope(over: Record<string, unknown> = {}) {
  return {
    workflow: "indoor-coach",
    generated: true,
    fallbackUsed: false,
    meta: { generated: true, fallback: false, model: MODEL, promptVersion: "v2" },
    answer: {
      opening: "Start with the sources you control indoors, then ventilate when the curve falls.",
      priorityOrder: ["free-close-windows-when-outdoor-poor", "free-smoke-outdoors"],
      steps: [
        {
          ruleId: "free-close-windows-when-outdoor-poor",
          sentence: "Notice this because you told the app something burns indoors.",
        },
        { ruleId: "free-smoke-outdoors", sentence: "This is a free step you can start today." },
      ],
      limitation: "Guidance, not a measurement: no indoor sensor reading is used.",
      evidenceIds: ["indoor.free-smoke-outdoors", "indoor.not-in-your-plan"],
    },
    failureCode: null,
    code: null,
    retryable: false,
    bundleId: "1".repeat(32),
    planSummary: { actionCount: BUNDLED.length, bundleActions: BUNDLED.length, actionIds: BUNDLED },
    ...over,
  };
}

function disabledEnvelope() {
  return {
    workflow: "indoor-coach",
    generated: false,
    fallbackUsed: true,
    meta: { generated: false, fallback: true, model: null, promptVersion: "v2" },
    answer: null,
    fallback: FALLBACK,
    failureCode: "AI_DISABLED",
    code: "AI_DISABLED",
    retryable: false,
    bundleId: "0".repeat(32),
    planSummary: { actionCount: BUNDLED.length, bundleActions: BUNDLED.length, actionIds: BUNDLED },
  };
}

async function seed(
  page: Page,
  options: { locale?: "en" | "hi"; consent?: boolean } = {},
): Promise<void> {
  const { locale = "en", consent = false } = options;
  await page.context().addCookies([{ name: "bw.lang", value: locale, url: ORIGIN }]);
  await page.addInitScript(
    ([householdJson, consentJson]) => {
      window.localStorage.setItem("bw.v1.household", householdJson as string);
      if (consentJson) window.localStorage.setItem("bw.v1.consent", consentJson as string);
    },
    [
      JSON.stringify({ v: 1, savedAt: "2026-11-24T06:40:00.000Z", ...INPUTS }),
      consent
        ? JSON.stringify({
            v: 1,
            savedAt: "2026-11-25T06:00:00.000Z",
            aiNarration: true,
            shareHouseholdContext: true,
          })
        : "",
    ] as const,
  );
}

async function mockReady(page: Page, configured: boolean): Promise<void> {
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

function collectPosts(page: Page) {
  const posts: Record<string, unknown>[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().includes("/api/ai/")) {
      try {
        posts.push(JSON.parse(request.postData() ?? "{}") as Record<string, unknown>);
      } catch {
        posts.push({});
      }
    }
  });
  return posts;
}

async function hydrate(page: Page, path = "/indoors"): Promise<void> {
  await page.goto(path);
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === "true", null, {
    timeout: 60_000,
  });
}

const coach = (page: Page) => page.getByTestId("indoor-coach");

test.describe("indoor coach — deterministic floor", () => {
  test("explains the plan on first paint and posts nothing", async ({ page }) => {
    await seed(page, { consent: true });
    await mockReady(page, false);
    const posts = collectPosts(page);
    await hydrate(page);

    const card = coach(page);
    await expect(card).toBeVisible();
    await expect(card).toHaveAttribute("data-phase", "idle");
    await expect(page.getByTestId("indoor-coach-det").locator("li")).toHaveCount(4);
    await expect(card).toContainText("Guidance, not a measurement");
    await expect(card).toContainText("no indoor sensor");

    // The plan and the calculator are still there, unchanged.
    await expect(page.getByTestId("indoor-plan")).toBeVisible();
    await expect(page.getByTestId("indoors-sizing")).toBeVisible();

    await page.waitForTimeout(600);
    expect(posts).toHaveLength(0);
  });

  test("offers no button and no request when a consent is off", async ({ page }) => {
    await seed(page, { consent: false });
    await mockReady(page, false);
    const posts = collectPosts(page);
    await hydrate(page);

    await expect(coach(page)).toHaveAttribute("data-consent", "off");
    await expect(page.getByTestId("indoor-coach-status")).toContainText(
      "both AI narration and household sharing",
    );
    await expect(page.getByTestId("indoor-coach-button")).toHaveCount(0);
    await expect(page.getByTestId("indoor-coach-stop")).toHaveCount(0);
    await page.waitForTimeout(500);
    expect(posts).toHaveLength(0);
  });

  test("offers no button when a model is not configured, even with both consents", async ({
    page,
  }) => {
    await seed(page, { consent: true });
    await mockReady(page, false);
    const posts = collectPosts(page);
    await hydrate(page);

    await expect(coach(page)).toHaveAttribute("data-consent", "on");
    await expect(coach(page)).toHaveAttribute("data-configured", "false");
    await expect(page.getByTestId("indoor-coach-status")).toContainText(
      "not configured in this build",
    );
    await expect(page.getByTestId("indoor-coach-button")).toHaveCount(0);
    await page.waitForTimeout(500);
    expect(posts).toHaveLength(0);
  });
});

test.describe("indoor coach — the explicit request", () => {
  test("sends original inputs only, and renders the disabled fallback", async ({ page }) => {
    await seed(page, { consent: true });
    await mockReady(page, true);
    await page.route("**/api/ai/indoor-coach", (route: Route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(disabledEnvelope()),
      }),
    );
    const posts = collectPosts(page);
    await hydrate(page);

    await page.getByTestId("indoor-coach-button").click();
    await expect(coach(page)).toHaveAttribute("data-phase", "failed");

    expect(posts).toHaveLength(1);
    const body = posts[0] as { language: string; style: string; inputs: Record<string, unknown> };
    expect(Object.keys(body).sort()).toEqual(["inputs", "language", "style"]);
    expect(Object.keys(body.inputs).sort()).toEqual([
      "hasPurifier",
      "indoorSources",
      "kitchenExhaust",
      "sensitiveMember",
    ]);
    expect(body.inputs).toMatchObject({ kitchenExhaust: "sometimes", hasPurifier: false });

    const serialised = JSON.stringify(body);
    for (const forbidden of ["room", "cadr", "volume", "ach", "plan", "priorityOrder", "actions"]) {
      expect(serialised.toLowerCase()).not.toContain(forbidden);
    }

    await expect(page.getByTestId("ai-surface")).toHaveAttribute("data-ai", "fallback");
    await expect(page.getByTestId("ai-surface")).toContainText("BreatheWise explanation (not AI)");
  });

  test("renders a validated answer (mocked) with the plan's own actions", async ({ page }) => {
    await seed(page, { consent: true });
    await mockReady(page, true);
    await page.route("**/api/ai/indoor-coach", (route: Route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(envelope()),
      }),
    );
    await hydrate(page);

    await page.getByTestId("indoor-coach-button").click();
    await expect(page.getByTestId("indoor-coach-steps")).toBeVisible();

    const steps = page.getByTestId("indoor-coach-steps").locator("li");
    await expect(steps).toHaveCount(2);
    await expect(steps.first()).toContainText("Keep windows shut");
    await expect(steps.first()).toContainText("something burns indoors");

    const surface = page.getByTestId("ai-surface");
    await expect(surface).toHaveAttribute("data-ai", "generated");
    await expect(surface.getByTestId("ai-badge")).toContainText(MODEL);
    await expect(page.getByTestId("evidence-chips")).toContainText("indoor.free-smoke-outdoors");
    await expect(page.getByTestId("evidence-chips")).not.toContainText("indoor.not-in-your-plan");
  });

  test("falls back on a malformed answer and states the reason", async ({ page }) => {
    await seed(page, { consent: true });
    await mockReady(page, true);
    await page.route("**/api/ai/indoor-coach", (route: Route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ...disabledEnvelope(),
          failureCode: "AI_INVALID_OUTPUT",
          answer: { opening: 42 },
          fallback: { ...FALLBACK, code: "AI_INVALID_OUTPUT" },
        }),
      }),
    );
    await hydrate(page);

    await page.getByTestId("indoor-coach-button").click();
    await expect(page.getByTestId("ai-unavailable")).toContainText("AI_INVALID_OUTPUT");
    await expect(page.getByTestId("ai-surface")).toHaveAttribute("data-ai", "fallback");
    await expect(page.getByTestId("indoor-coach-det")).toBeVisible();
  });

  test("shows the rate limit and a retry", async ({ page }) => {
    await seed(page, { consent: true });
    await mockReady(page, true);
    await page.route("**/api/ai/indoor-coach", (route: Route) =>
      route.fulfill({
        status: 429,
        contentType: "application/json",
        headers: { "retry-after": "12" },
        body: JSON.stringify({
          ...disabledEnvelope(),
          failureCode: "RATE_LIMITED",
          retryable: true,
          fallback: { ...FALLBACK, code: "RATE_LIMITED" },
        }),
      }),
    );
    await hydrate(page);

    await page.getByTestId("indoor-coach-button").click();
    const unavailable = page.getByTestId("ai-unavailable");
    await expect(unavailable).toContainText("RATE_LIMITED");
    await expect(unavailable.getByRole("button")).toBeVisible();
  });

  test("stops an in-flight request and says only that", async ({ page }) => {
    await seed(page, { consent: true });
    await mockReady(page, true);
    await page.route("**/api/ai/indoor-coach", async (route: Route) => {
      await new Promise((resolve) => setTimeout(resolve, 8_000));
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(envelope()),
      });
    });
    await hydrate(page);

    await page.getByTestId("indoor-coach-button").click();
    await page.getByTestId("indoor-coach-stop").click();

    await expect(page.getByTestId("indoor-coach-stopped")).toContainText("Stopped");
    await expect(coach(page)).toHaveAttribute("data-phase", "idle");
    await expect(page.getByTestId("indoor-coach-stopped")).not.toContainText(/provider/i);
  });

  test("writes nothing to storage during a request", async ({ page }) => {
    await seed(page, { consent: true });
    await mockReady(page, true);
    await page.route("**/api/ai/indoor-coach", (route: Route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(envelope()),
      }),
    );
    await hydrate(page);
    await page.getByTestId("indoor-coach-button").click();
    await expect(page.getByTestId("indoor-coach-steps")).toBeVisible();

    const keys = await page.evaluate(() => Object.keys(window.localStorage).sort());
    expect(keys).toEqual(["bw.v1.consent", "bw.v1.household"]);
    // Room dimensions were never typed and are never stored.
    expect(await page.evaluate(() => JSON.stringify(window.localStorage))).not.toMatch(
      /lengthM|widthM|cadr|volume/i,
    );
  });
});

test.describe("indoor coach — Hindi and layout", () => {
  test("explains itself in Hindi, including the consent reason", async ({ page }) => {
    await seed(page, { locale: "hi", consent: false });
    await mockReady(page, false);
    await hydrate(page);

    await expect(coach(page)).toContainText("इनडोर कोच");
    await expect(page.getByTestId("indoor-coach-status")).toContainText("एआई कथन");
    await expect(page.getByTestId("indoor-coach-button")).toHaveCount(0);
  });

  test("has no serious or critical axe violation", async ({ page }, testInfo) => {
    test.skip(
      !["mobile-390", "desktop-1440"].includes(testInfo.project.name),
      "axe runs at 390 and 1440 only",
    );
    await seed(page, { consent: true });
    await mockReady(page, true);
    await page.route("**/api/ai/indoor-coach", (route: Route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(envelope()),
      }),
    );
    await hydrate(page);
    await page.getByTestId("indoor-coach-button").click();
    await expect(page.getByTestId("indoor-coach-steps")).toBeVisible();

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    const serious = results.violations.filter(
      (violation) => violation.impact === "serious" || violation.impact === "critical",
    );
    expect(serious.map((violation) => violation.id)).toEqual([]);
  });

  test("never scrolls sideways at 360 px", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile-360", "the narrow viewport is the point");
    await seed(page, { consent: true });
    await mockReady(page, true);
    await page.route("**/api/ai/indoor-coach", (route: Route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(envelope()),
      }),
    );
    await hydrate(page);
    await page.getByTestId("indoor-coach-button").click();
    await expect(page.getByTestId("indoor-coach-steps")).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });
});
