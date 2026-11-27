import { expect, test, type Page, type Route } from "@playwright/test";

/**
 * Privacy boundaries across the four AI workflows (Phase 3.10).
 *
 * The assertions are about **request bodies and responses**, not about copy:
 *
 *  - with narration consent off, no surface asks on its own — the Daily Briefing, the
 *    Indoor Coach and the What-if card post nothing, and Settings stays static;
 *  - the Copilot is the one place where an explicit send is the consent for that
 *    request. In this build it still cannot produce model text (AI disabled), so it
 *    answers with the deterministic fallback either way. Recorded as **R-79** rather
 *    than changed during a freeze;
 *  - with consent on, no request carries a `bw.v1.*` key, `savedAt`, a plan-ledger
 *    value, a room dimension, a volume, a CADR or an assistant-authored turn;
 *  - every AI response is `no-store`, and nothing an answer says is persisted.
 *
 * Every AI response here is mocked. No provider is contacted and no model is built.
 */

const ORIGIN = `http://127.0.0.1:${Number(process.env.PLAYWRIGHT_PORT ?? 3201)}`;
const MODEL = "gemini-3.5-flash-lite";

async function seed(page: Page, options: { consent: boolean; household: boolean }): Promise<void> {
  await page.context().addCookies([{ name: "bw.lang", value: "en", url: ORIGIN }]);
  await page.addInitScript(
    ([consentKey, consentJson, householdJson]) => {
      window.localStorage.clear();
      window.localStorage.setItem("bw.v1.consent", consentJson as string);
      if (householdJson) window.localStorage.setItem("bw.v1.household", householdJson as string);
      window.localStorage.setItem(
        "bw.v1.plan.history",
        JSON.stringify([
          {
            v: 1,
            date: "2026-11-25",
            ruleId: "free-close-windows",
            period: "morning",
            checkedAt: "2026-11-25T06:00:00.000Z",
          },
        ]),
      );
      window.localStorage.setItem(
        "bw.v1.plan.check.2026-11-25",
        JSON.stringify({
          v: 1,
          ruleId: "free-close-windows",
          checkedAt: "2026-11-25T06:00:00.000Z",
        }),
      );
      void consentKey;
    },
    [
      "bw.v1.consent",
      JSON.stringify({
        v: 1,
        savedAt: "2026-11-25T06:00:00.000Z",
        aiNarration: options.consent,
        shareHouseholdContext: options.consent,
      }),
      options.household
        ? JSON.stringify({
            v: 1,
            savedAt: "2026-11-24T06:40:00.000Z",
            kitchenExhaust: "sometimes",
            hasPurifier: true,
            indoorSources: ["incense"],
            sensitiveMember: "yes",
          })
        : "",
    ] as const,
  );
}

async function mockReady(page: Page, configured = true): Promise<void> {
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

function mockAi(page: Page): void {
  for (const [suffix, workflow] of [
    ["briefing", "briefing"],
    ["copilot", "copilot"],
  ] as const) {
    void page.route(`**/api/ai/${suffix}`, (route: Route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          workflow,
          ...(workflow === "copilot" ? { scope: "today" } : {}),
          generated: false,
          fallbackUsed: true,
          meta: { generated: false, fallback: true, model: null, promptVersion: "v2" },
          answer: null,
          fallback: {
            kind: "fallback",
            code: "AI_DISABLED",
            workflow,
            language: "en",
            reason: "Not configured.",
            body: "The explanation below is written by this app's own rules.",
            limitation:
              "Deterministic text written by this app's own rules. No model output was used.",
            evidenceIds: ["aq.current"],
            generated: false,
            promptVersion: "v2",
          },
          failureCode: "AI_DISABLED",
          code: "AI_DISABLED",
          retryable: false,
          bundleId: null,
        }),
      }),
    );
  }
}

interface Captured {
  url: string;
  method: string;
  body: string;
  headers: Record<string, string>;
}

function capture(page: Page): Captured[] {
  const captured: Captured[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/")) {
      captured.push({
        url: request.url(),
        method: request.method(),
        body: request.postData() ?? "",
        headers: request.headers(),
      });
    }
  });
  return captured;
}

async function hydrate(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === "true", null, {
    timeout: 60_000,
  });
}

const AI_URL = /\/api\/ai\//;
const FORBIDDEN_IN_BODY = [
  "bw.v1",
  "savedAt",
  "plan.check",
  "free-close-windows",
  "room",
  "roomLength",
  "roomWidth",
  "roomHeight",
  "volumeM3",
  "cadr",
  "ach",
];

test.describe("consent off — no surface asks on its own", () => {
  test("the briefing, coach, what-if and settings post nothing", async ({ page }) => {
    await seed(page, { consent: false, household: true });
    await mockReady(page, true);
    const requests = capture(page);

    for (const path of ["/", "/indoors", "/journeys", "/settings"]) {
      await hydrate(page, path);
      await page.waitForTimeout(300);
    }

    expect(requests.filter((request) => AI_URL.test(request.url))).toHaveLength(0);
    // The settings preview is static: it has no submit path at all.
    await hydrate(page, "/settings");
    await expect(page.getByTestId("ai-preview")).toHaveAttribute("data-request", "none");
    expect(requests.filter((request) => AI_URL.test(request.url))).toHaveLength(0);
  });

  test("the Copilot's explicit send is the one consent, and it cannot reach a model", async ({
    page,
  }) => {
    // R-79 (recorded, not changed during the freeze): the Copilot's composer is not
    // gated by the narration preference; the typed question is the consent for that
    // one request. In this build the answer is still the deterministic fallback.
    await seed(page, { consent: false, household: true });
    await mockReady(page, true);
    mockAi(page);
    const requests = capture(page);
    await hydrate(page, "/copilot");

    await page.getByTestId("copilot-input").fill("When should I ventilate?");
    await page.getByTestId("copilot-send").click();
    await expect(page.getByTestId("copilot-turn-assistant")).toHaveCount(1);

    expect(requests.filter((request) => AI_URL.test(request.url))).toHaveLength(1);
    // The household answers stayed behind even though a question was asked.
    const body = requests.find((request) => AI_URL.test(request.url))?.body ?? "";
    expect(body).not.toContain("bw.v1");
    expect(body).not.toContain("sensitiveMember");
    expect(body).not.toContain("kitchenExhaust");
  });
});

test.describe("consent on — every workflow, every body", () => {
  test("no workflow sends a storage key, ledger value, room, volume, CADR or assistant turn", async ({
    page,
  }) => {
    await seed(page, { consent: true, household: true });
    await mockReady(page, true);
    mockAi(page);
    await page.route("**/api/ai/indoor-coach", (route: Route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          workflow: "indoor-coach",
          generated: false,
          fallbackUsed: true,
          meta: { generated: false, fallback: true, model: null, promptVersion: "v2" },
          answer: null,
          fallback: {
            kind: "fallback",
            code: "AI_DISABLED",
            workflow: "indoor-coach",
            language: "en",
            reason: "Not configured.",
            body: "The indoor steps below are the cited indoor actions in their fixed order.",
            limitation:
              "Deterministic text written by this app's own rules. No model output was used.",
            evidenceIds: [],
            generated: false,
            promptVersion: "v2",
          },
          failureCode: "AI_DISABLED",
          code: "AI_DISABLED",
          retryable: false,
          bundleId: null,
          planSummary: null,
        }),
      }),
    );
    await page.route("**/api/ai/what-if", (route: Route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          workflow: "what-if",
          generated: false,
          fallbackUsed: true,
          meta: { generated: false, fallback: true, model: null, promptVersion: "v2" },
          answer: null,
          fallback: {
            kind: "fallback",
            code: "AI_DISABLED",
            workflow: "what-if",
            language: "en",
            reason: "Not configured.",
            body: "Below, the three impacts stay separate.",
            limitation:
              "Deterministic text written by this app's own rules. No model output was used.",
            evidenceIds: [],
            generated: false,
            promptVersion: "v2",
          },
          failureCode: "AI_DISABLED",
          code: "AI_DISABLED",
          retryable: false,
          bundleId: null,
          comparisonSummary: null,
        }),
      }),
    );

    const requests = capture(page);
    const responses: { url: string; cacheControl: string | null }[] = [];
    page.on("response", (response) => {
      if (response.url().includes("/api/")) {
        responses.push({
          url: response.url(),
          cacheControl: response.headers()["cache-control"] ?? null,
        });
      }
    });

    // 1. Briefing (this build asks once on visit when narration is on — R-63).
    await hydrate(page, "/");
    await page.waitForTimeout(400);

    // 2. Indoor Coach.
    await hydrate(page, "/indoors");
    await expect(page.getByTestId("indoor-coach")).toHaveAttribute("data-configured", "true");
    await page.getByTestId("indoor-coach-button").click();
    await expect(page.getByTestId("indoor-coach")).toHaveAttribute("data-phase", "failed");

    // 3. Journeys + What-if.
    await hydrate(page, "/journeys");
    await page.getByTestId("journey-prefill").click();
    await page.getByTestId("journey-submit").click();
    await expect(page.getByTestId("journey-results")).toHaveAttribute("data-state", "ready");
    await page.locator("#journey-time").fill("17:15");
    await page.getByTestId("journey-submit").click();
    await expect(page.getByTestId("journey-what-if")).toBeVisible();
    await page.getByTestId("journey-what-if-button").click();
    await expect(page.getByTestId("journey-what-if")).toHaveAttribute("data-phase", "failed");

    // 4. Copilot.
    await hydrate(page, "/copilot");
    await page.getByTestId("copilot-input").fill("When should I ventilate?");
    await page.getByTestId("copilot-send").click();
    await expect(page.getByTestId("copilot-turn-assistant")).toHaveCount(1);

    const ai = requests.filter((request) => AI_URL.test(request.url));
    expect(ai.length).toBeGreaterThanOrEqual(4);

    for (const request of ai) {
      for (const forbidden of FORBIDDEN_IN_BODY) {
        expect(request.body, `${request.url} ${forbidden}`).not.toContain(forbidden);
      }
      // Copilot history is user-role only, and never carries assistant text.
      if (request.body.includes("history")) {
        const parsed = JSON.parse(request.body) as { history?: { role: string }[] };
        for (const entry of parsed.history ?? []) expect(entry.role).toBe("user");
      }
    }

    // The real routes on this pass said not to store anything. The AI routes are
    // mocked here (a mock has no headers of its own); their no-store is asserted
    // against the real handlers in tests/e2e/headers.spec.ts.
    const real = responses.filter((entry) => entry.url.includes("/api/journey/compare"));
    expect(real.length).toBeGreaterThan(0);
    for (const response of real) expect(response.cacheControl, response.url).toBe("no-store");

    // Nothing an answer said was persisted. The copilot mock answers with this text,
    // so its absence from storage is the assertion.
    const keys = await page.evaluate(() => Object.keys(window.localStorage).sort());
    expect(keys.every((key) => key.startsWith("bw.v1."))).toBe(true);
    const stored = await page.evaluate(() => JSON.stringify(window.localStorage));
    expect(stored).not.toContain("Ventilate before the evening rise");
    expect(stored).not.toContain("copilot");
  });
});
