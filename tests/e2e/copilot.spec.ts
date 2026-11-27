import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type Route } from "@playwright/test";

/**
 * Phase 3.7 — the Copilot (`OD-3.12`–`OD-3.15`).
 *
 * What must hold in a real browser:
 *  - the screen opens with a real composer, the scope it will use and three fixed
 *    suggested questions, and it posts **nothing** on first paint;
 *  - one JSON response is read in full before anything renders: an unknown shape
 *    leaves the deterministic fallback, never a half-answer;
 *  - only user-role history is sent, at most six entries, and nothing is written to
 *    local or session storage;
 *  - `?scope=indoors` and `?scope=journeys` explain themselves, offer the two real
 *    scopes and keep the composer disabled until a choice is made;
 *  - a `429` shows a countdown and disables the field; Stop cancels the browser
 *    request and says only that;
 *  - the Settings preview makes zero requests (R-66);
 *  - axe is clean at 390 and 1440, and nothing overflows a 360 px viewport.
 *
 * Every AI response is mocked with `page.route`. Nothing here contacts a provider:
 * this build cannot, and the tests never pretend the mocks are model output.
 */

const ORIGIN = `http://127.0.0.1:${Number(process.env.PLAYWRIGHT_PORT ?? 3201)}`;
const CONSENT_KEY = "bw.v1.consent";
const MODEL = "gemini-3.5-flash-lite";

const ANSWER = {
  directAnswer:
    "The cleanest window is before the evening rise, so ventilate the rooms early rather than after 18:00.",
  why: ["The forecast rises after 15:00 and peaks in the evening.", "Today's band is moderate."],
  limitation: "A regional model grid value describes an area, not a monitor on your street.",
  evidenceIds: ["aq.current", "band.current"],
};

function envelope(over: Record<string, unknown> = {}) {
  return {
    workflow: "copilot",
    scope: "today",
    generated: true,
    fallbackUsed: false,
    meta: { generated: true, fallback: false, model: MODEL, promptVersion: "v2" },
    answer: ANSWER,
    fallback: null,
    failureCode: null,
    code: null,
    retryable: false,
    bundleId: "0123456789abcdef0123456789abcdef",
    ...over,
  };
}

function disabledEnvelope() {
  return {
    workflow: "copilot",
    scope: "today",
    generated: false,
    fallbackUsed: true,
    meta: { generated: false, fallback: true, model: null, promptVersion: "v2" },
    answer: null,
    fallback: {
      kind: "fallback",
      code: "AI_DISABLED",
      workflow: "copilot",
      language: "en",
      reason:
        "The AI narrator is switched off in this build, so this is the plain-language version.",
      body: "The answer below is drawn from the current today view and the cited guidance.",
      limitation: "Deterministic text written by this app's own rules. No model output was used.",
      evidenceIds: ["aq.current", "band.current"],
      generated: false,
      promptVersion: "v2",
    },
    failureCode: "AI_DISABLED",
    code: "AI_DISABLED",
    retryable: false,
    bundleId: "0123456789abcdef0123456789abcdef",
  };
}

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
            shareHouseholdContext: true,
          })
        : "",
    ] as const,
  );
}

async function mockReady(page: Page, configured = false) {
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

async function hydrate(page: Page, path = "/copilot") {
  await page.goto(path);
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === "true", null, {
    timeout: 60_000,
  });
}

function collectPosts(page: Page, match = "/api/ai/copilot") {
  const posts: Record<string, unknown>[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().includes(match)) {
      try {
        posts.push(JSON.parse(request.postData() ?? "{}") as Record<string, unknown>);
      } catch {
        posts.push({});
      }
    }
  });
  return posts;
}

const input = (page: Page) => page.getByTestId("copilot-input");
const send = (page: Page) => page.getByTestId("copilot-send");

test.describe("copilot — empty state and first paint", () => {
  test("offers the scope, three suggested questions and a usable composer, and posts nothing", async ({
    page,
  }) => {
    await seed(page);
    await mockReady(page);
    const posts = collectPosts(page);
    await hydrate(page);

    await expect(page.getByTestId("copilot-screen")).toBeVisible();
    await expect(page.getByTestId("copilot-scope-switcher")).toHaveAttribute("data-scope", "today");
    await expect(page.getByTestId("copilot-empty")).toBeVisible();
    await expect(page.getByTestId("copilot-suggestions").getByRole("button")).toHaveCount(3);
    await expect(page.getByTestId("copilot-suggestions")).toContainText(
      /band|forecast peak|reading/i,
    );
    await expect(input(page)).toBeEnabled();
    await expect(page.getByTestId("scope-chip")).toHaveAttribute("data-household", "excluded");
    await expect(page.getByTestId("copilot-thread").getByRole("listitem")).toHaveCount(0);

    await page.waitForTimeout(600);
    expect(posts).toHaveLength(0);
  });

  test("fills the composer from a suggestion instead of sending it", async ({ page }) => {
    await seed(page);
    await mockReady(page);
    const posts = collectPosts(page);
    await hydrate(page);

    await page.getByTestId("copilot-suggestion-0").click();
    await expect(input(page)).not.toHaveValue("");
    await expect(page.getByTestId("copilot-counter")).toContainText("500");
    expect(posts).toHaveLength(0);
  });
});

test.describe("copilot — one request, one complete answer", () => {
  test("answers with the deterministic fallback while AI is disabled", async ({ page }) => {
    await seed(page);
    await mockReady(page, false);
    await page.route("**/api/ai/copilot", (route: Route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(disabledEnvelope()),
      }),
    );
    const posts = collectPosts(page);
    await hydrate(page);

    await input(page).fill("Why is the band moderate this evening?");
    await send(page).click();

    const turn = page.getByTestId("copilot-turn-assistant");
    await expect(turn).toHaveAttribute("data-result", "fallback");
    await expect(turn.getByTestId("ai-surface")).toHaveAttribute("data-ai", "fallback");
    await expect(turn).toContainText("BreatheWise explanation (not AI)");
    await expect(page.getByTestId("copilot-turn-user")).toContainText(
      "Why is the band moderate this evening?",
    );
    // No model badge anywhere, because no model answered.
    await expect(page.getByText(MODEL)).toHaveCount(0);
    await expect(page.getByTestId("ai-badge")).toHaveAttribute("data-ai", "fallback");

    expect(posts).toHaveLength(1);
    expect(posts[0]).toMatchObject({ scope: "today", language: "en", history: [] });
  });

  test("renders a validated answer (mocked) with the model badge and in-scope chips only", async ({
    page,
  }) => {
    await seed(page);
    await mockReady(page, true);
    await page.route("**/api/ai/copilot", (route: Route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(
          envelope({
            answer: {
              ...ANSWER,
              evidenceIds: ["aq.current", "band.current", "indoor.plan"],
            },
          }),
        ),
      }),
    );
    await hydrate(page);

    await input(page).fill("When should we ventilate?");
    await send(page).click();

    const turn = page.getByTestId("copilot-turn-assistant");
    await expect(turn).toHaveAttribute("data-result", "answer");
    await expect(turn.getByTestId("ai-surface")).toHaveAttribute("data-ai", "generated");
    await expect(turn.getByTestId("ai-badge")).toContainText(MODEL);
    await expect(turn.getByTestId("ai-badge")).toContainText("AI-generated");
    const chips = turn.getByTestId("evidence-chips");
    await expect(chips).toContainText("aq.current");
    await expect(chips).not.toContainText("indoor.plan");
  });

  test("discards a malformed answer and keeps the deterministic fallback", async ({ page }) => {
    await seed(page);
    await mockReady(page, true);
    await page.route("**/api/ai/copilot", (route: Route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ...disabledEnvelope(),
          generated: false,
          failureCode: "AI_INVALID_OUTPUT",
          fallback: { ...disabledEnvelope().fallback, code: "AI_INVALID_OUTPUT" },
          answer: { directAnswer: 42 },
        }),
      }),
    );
    await hydrate(page);

    await input(page).fill("When should we ventilate?");
    await send(page).click();

    const turn = page.getByTestId("copilot-turn-assistant");
    await expect(turn).toHaveAttribute("data-result", "fallback");
    await expect(turn.getByTestId("ai-surface")).toHaveAttribute("data-ai", "fallback");
    // The reason code is stated; the malformed draft is nowhere on the page.
    await expect(turn.getByTestId("ai-unavailable")).toContainText("AI_INVALID_OUTPUT");
    await expect(turn).not.toContainText("42");
  });

  test("shows a refusal as a refusal with two working redirects", async ({ page }) => {
    await seed(page);
    await mockReady(page, true);
    await page.route("**/api/ai/copilot", (route: Route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ...disabledEnvelope(),
          fallback: null,
          answer: {
            refusal: {
              reason: "child_safety_verdict",
              redirects: ["See the indoor plan", "Read how limits work"],
            },
          },
        }),
      }),
    );
    await hydrate(page);

    await input(page).fill("Is today safe for my child?");
    await send(page).click();

    const card = page.getByTestId("refusal-card");
    await expect(card).toBeVisible();
    await expect(card.getByRole("link")).toHaveCount(2);
    await expect(page.getByTestId("copilot-turn-assistant")).toHaveAttribute(
      "data-result",
      "refusal",
    );
  });
});

test.describe("copilot — controls", () => {
  test("retries a failed request when the reader asks", async ({ page }) => {
    await seed(page);
    await mockReady(page, false);
    let calls = 0;
    await page.route("**/api/ai/copilot", (route: Route) => {
      calls += 1;
      if (calls === 1) return route.abort("failed");
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(disabledEnvelope()),
      });
    });
    await hydrate(page);

    await input(page).fill("When should we ventilate?");
    await send(page).click();

    const unavailable = page.getByTestId("ai-unavailable");
    await expect(unavailable).toBeVisible();
    await unavailable.getByRole("button").click();

    await expect(page.getByTestId("copilot-turn-assistant")).toHaveAttribute(
      "data-result",
      "fallback",
    );
    expect(calls).toBe(2);
  });

  test("stops an in-flight request and says only that it stopped", async ({ page }) => {
    await seed(page);
    await mockReady(page, false);
    await page.route("**/api/ai/copilot", async (route: Route) => {
      await new Promise((resolve) => setTimeout(resolve, 8_000));
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(disabledEnvelope()),
      });
    });
    await hydrate(page);

    await input(page).fill("When should we ventilate?");
    await send(page).click();
    await page.getByTestId("copilot-stop").click();

    await expect(page.getByTestId("copilot-stopped")).toContainText("Stopped");
    await expect(page.getByTestId("copilot-turn-assistant")).toHaveCount(0);
    await expect(page.getByTestId("copilot-stopped")).not.toContainText(/provider|model stopped/i);
  });

  test("shows a countdown on 429 and disables the composer", async ({ page }) => {
    await seed(page);
    await mockReady(page, false);
    await page.route("**/api/ai/copilot", (route: Route) =>
      route.fulfill({
        status: 429,
        contentType: "application/json",
        headers: { "retry-after": "12" },
        body: JSON.stringify({
          code: "RATE_LIMITED",
          status: 429,
          title: "Too many requests",
          retryable: true,
        }),
      }),
    );
    await hydrate(page);

    await input(page).fill("Why is the band moderate?");
    await send(page).click();

    const notice = page.getByTestId("copilot-rate-notice");
    await expect(notice).toBeVisible();
    await expect(notice).toContainText("12 seconds");
    await expect(input(page)).toBeDisabled();
  });

  test("clears the conversation and writes nothing to storage", async ({ page }) => {
    await seed(page);
    await mockReady(page, false);
    await page.route("**/api/ai/copilot", (route: Route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(disabledEnvelope()),
      }),
    );
    await hydrate(page);

    await input(page).fill("Why is the band moderate?");
    await send(page).click();
    await expect(page.getByTestId("copilot-turn-assistant")).toBeVisible();

    const keys = await page.evaluate(() => ({
      local: Object.keys(window.localStorage),
      session: Object.keys(window.sessionStorage),
    }));
    expect(keys.local.every((key) => key.startsWith("bw.v1."))).toBe(true);
    expect(keys.session).toHaveLength(0);

    await page.getByTestId("copilot-clear").click();
    await expect(page.getByTestId("copilot-turn-assistant")).toHaveCount(0);
    await expect(page.getByTestId("copilot-empty")).toBeVisible();
    await expect(input(page)).toHaveValue("");
  });

  test("reloading starts an empty conversation", async ({ page }) => {
    await seed(page);
    await mockReady(page, false);
    await page.route("**/api/ai/copilot", (route: Route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(disabledEnvelope()),
      }),
    );
    await hydrate(page);
    await input(page).fill("Why is the band moderate?");
    await send(page).click();
    await expect(page.getByTestId("copilot-turn-user")).toBeVisible();

    await hydrate(page);
    await expect(page.getByTestId("copilot-turn-user")).toHaveCount(0);
    await expect(page.getByTestId("copilot-empty")).toBeVisible();
  });

  test("sends only user-role history, at most six entries", async ({ page }) => {
    await seed(page);
    await mockReady(page, false);
    await page.route("**/api/ai/copilot", (route: Route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(disabledEnvelope()),
      }),
    );
    const posts = collectPosts(page);
    await hydrate(page);

    for (let index = 0; index < 7; index += 1) {
      await input(page).fill(`Question ${index}?`);
      await send(page).click();
      await expect(page.getByTestId("copilot-turn-assistant")).toHaveCount(index + 1);
    }

    const last = posts[posts.length - 1] as { history?: { role: string; text: string }[] };
    expect(last.history).toHaveLength(6);
    expect(last.history?.every((entry) => entry.role === "user")).toBe(true);
    expect(last.history?.[5]?.text).toBe("Question 5?");
    expect(JSON.stringify(posts)).not.toContain('"assistant"');
  });

  test("can be completed keyboard-only", async ({ page }) => {
    await seed(page);
    await mockReady(page, false);
    await page.route("**/api/ai/copilot", (route: Route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(disabledEnvelope()),
      }),
    );
    await hydrate(page);

    await input(page).focus();
    await page.keyboard.type("Why is the band moderate?");
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("copilot-turn-assistant")).toBeVisible();
  });
});

test.describe("copilot — scopes", () => {
  test("community scope is named on the screen and in the request", async ({ page }) => {
    await seed(page);
    await mockReady(page, false);
    await page.route("**/api/ai/copilot", (route: Route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ...disabledEnvelope(), scope: "community" }),
      }),
    );
    const posts = collectPosts(page);
    await hydrate(page, "/copilot?scope=community");

    await expect(page.getByTestId("copilot-scope-switcher")).toHaveAttribute(
      "data-scope",
      "community",
    );
    await expect(page.getByTestId("scope-chip")).toContainText("the community brief");
    await expect(page.getByTestId("copilot-suggestions")).toContainText("trend");

    await page.getByTestId("copilot-suggestion-0").click();
    await send(page).click();
    await expect(page.getByTestId("copilot-turn-assistant")).toBeVisible();
    expect(posts[0]).toMatchObject({ scope: "community" });
  });

  test("an unsupported indoor scope explains itself and offers both real scopes", async ({
    page,
  }) => {
    await seed(page);
    await mockReady(page, false);
    const posts = collectPosts(page);
    await hydrate(page, "/copilot?scope=indoors");

    const panel = page.getByTestId("copilot-unsupported");
    await expect(panel).toBeVisible();
    await expect(panel).toContainText("not available");
    await expect(panel).toContainText("indoors");
    await expect(input(page)).toBeDisabled();
    await expect(page.getByTestId("copilot-suggestions")).toHaveCount(0);
    expect(posts).toHaveLength(0);

    await page.getByTestId("copilot-choose-community").click();
    await expect(page.getByTestId("copilot-scope-switcher")).toHaveAttribute(
      "data-scope",
      "community",
    );
    await expect(input(page)).toBeEnabled();
  });

  test("an unsupported journey scope explains itself in Hindi", async ({ page }) => {
    await seed(page, { locale: "hi" });
    await mockReady(page, false);
    await hydrate(page, "/copilot?scope=journeys");

    const panel = page.getByTestId("copilot-unsupported");
    await expect(panel).toBeVisible();
    await expect(panel).toContainText("उपलब्ध नहीं");
    await expect(page.getByTestId("copilot-choose-today")).toContainText("आज की हवा");
  });

  test("Hindi covers the composer, the suggestions and a fallback answer", async ({ page }) => {
    await seed(page, { locale: "hi" });
    await mockReady(page, false);
    await page.route("**/api/ai/copilot", (route: Route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ...disabledEnvelope(),
          fallback: {
            ...disabledEnvelope().fallback,
            language: "hi",
            reason: "इस बिल्ड में एआई कथावाचक बंद है, इसलिए यह सरल भाषा वाला संस्करण है।",
            body: "नीचे दिया उत्तर मौजूदा आज के दृश्य और उद्धृत मार्गदर्शन से लिया गया है।",
          },
        }),
      }),
    );
    await hydrate(page);

    await expect(page.getByTestId("copilot-suggestions")).toContainText("आज़माएँ");
    await page.getByTestId("copilot-suggestion-1").click();
    await send(page).click();
    await expect(page.getByTestId("copilot-turn-assistant")).toContainText("एआई");
  });
});

test.describe("copilot — privacy and honesty", () => {
  test("the Settings preview makes no request at all (R-66)", async ({ page }) => {
    await seed(page, { consent: true });
    await mockReady(page, false);
    const requests: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("/api/ai/")) requests.push(request.url());
    });
    await hydrate(page, "/settings");

    await expect(page.getByTestId("ai-preview")).toHaveAttribute("data-request", "none");
    await expect(page.getByTestId("ai-preview-example")).toContainText(
      "Example — not generated output",
    );
    await expect(page.getByTestId("ai-preview-submit")).toHaveCount(0);
    await page.waitForTimeout(500);
    expect(requests.filter((url) => url.includes("/api/ai/copilot"))).toHaveLength(0);
  });

  test("the disclosure matches the request: household answers only with both consents", async ({
    page,
  }) => {
    await seed(page, { consent: true });
    await mockReady(page, false);
    const posts = collectPosts(page);
    await page.route("**/api/ai/copilot", (route: Route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(disabledEnvelope()),
      }),
    );
    await hydrate(page);

    await page.getByText("What a question sends, and what it never sends").click();
    await expect(page.getByTestId("ai-disclosure")).toBeVisible();
    // No household answers were entered, so the list must not promise them:
    // only the question, the air facts and the plan rules would be sent.
    await expect(page.getByTestId("ai-disclosure")).toContainText("The question you type");
    await expect(page.getByTestId("ai-disclosure")).not.toContainText("Your household answers");

    await input(page).fill("What should we do tonight?");
    await send(page).click();
    await expect(page.getByTestId("copilot-turn-assistant")).toBeVisible();
    // Both consents are on and no household answers were entered, so the key is
    // absent rather than empty — an empty object is never sent.
    expect(Object.keys(posts[0] ?? {})).not.toContain("household");
  });
});

test.describe("copilot — accessibility and layout", () => {
  test("has no serious or critical axe violation", async ({ page }, testInfo) => {
    test.skip(
      !["mobile-390", "desktop-1440"].includes(testInfo.project.name),
      "axe runs at 390 and 1440 only",
    );
    await seed(page);
    await mockReady(page, false);
    await page.route("**/api/ai/copilot", (route: Route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(disabledEnvelope()),
      }),
    );
    await hydrate(page);
    await input(page).fill("Why is the band moderate?");
    await send(page).click();
    await expect(page.getByTestId("copilot-turn-assistant")).toBeVisible();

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
    await seed(page);
    await mockReady(page, false);
    await page.route("**/api/ai/copilot", (route: Route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(envelope()),
      }),
    );
    await hydrate(page);
    await input(page).fill("Why is the band moderate?");
    await send(page).click();
    await expect(page.getByTestId("copilot-turn-assistant")).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test("has exactly one polite answer region on the newest turn", async ({ page }) => {
    await seed(page);
    await mockReady(page, false);
    await page.route("**/api/ai/copilot", (route: Route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(disabledEnvelope()),
      }),
    );
    await hydrate(page);
    await input(page).fill("First question?");
    await send(page).click();
    await expect(page.getByTestId("copilot-turn-assistant")).toHaveCount(1);
    await input(page).fill("Second question?");
    await send(page).click();
    await expect(page.getByTestId("copilot-turn-assistant")).toHaveCount(2);

    await expect(page.locator('[data-testid="ai-answer-region"][aria-live="polite"]')).toHaveCount(
      1,
    );
  });
});
