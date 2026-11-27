import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * Slice 3.2-b — the /journeys screen and `POST /api/journey/compare`.
 *
 * What must hold:
 *  - the regional reading is journey-level and appears exactly once;
 *  - the category carries its indicative qualification and the 24h/3h disclosure;
 *  - emissions are "not modelled" in every row, with no estimate and no ranking;
 *  - cost is only what the reader typed, and a pair is a difference, never a total;
 *  - every absence the API can return has its own sentence, and no placeholder
 *    number is ever drawn in place of a value.
 */

const ORIGIN = `http://127.0.0.1:${Number(process.env.PLAYWRIGHT_PORT ?? 3100)}`;
const STAMP = "2026-11-24T06:40:00.000Z";

async function seed(page: Page, locale = "en") {
  await page.context().addCookies([{ name: "bw.lang", value: locale, url: ORIGIN }]);
}

async function hydrate(page: Page): Promise<void> {
  await page.goto("/journeys");
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === "true", null, {
    timeout: 60_000,
  });
}

async function fillTrip(
  page: Page,
  options: {
    date?: string;
    time?: string;
    distance?: string;
    minutes?: string;
    modes?: string[];
  } = {},
) {
  const { date = "2026-11-20", time = "14:45", distance = "4.2", minutes = "30" } = options;
  const modes = options.modes ?? ["Walk", "Bus"];

  await page.locator("#journey-date").fill(date);
  await page.locator("#journey-time").fill(time);
  await page.locator("#journey-distance").fill(distance);
  await page.locator("#journey-duration").fill(minutes);
  for (const mode of modes) {
    await page
      .getByTestId("journey-modes")
      .getByRole("button", { name: mode, exact: true })
      .click();
  }
}

async function compare(page: Page) {
  await page.getByTestId("journey-submit").click();
  await expect(page.getByTestId("journey-results")).toHaveAttribute("data-state", "ready");
}

test.describe("journeys — the trip form and its scope", () => {
  test("states its limits before asking for anything", async ({ page }) => {
    await seed(page);
    await hydrate(page);

    const notice = page.getByTestId("journey-notice");
    await expect(notice).toContainText("regional model grid");
    await expect(notice).toContainText("not modelled");
    await expect(notice).toContainText("exactly the fares you type");

    // The published window is rendered from the server snapshot, before a request.
    await expect(page.getByTestId("journey-coverage")).toContainText("20 Nov");
    await expect(page.getByTestId("journey-coverage")).toContainText("14:30");
    await expect(page.getByTestId("journey-context")).toContainText("1 h mean");

    await expect(page.getByRole("region", { name: "Comparison result" })).toHaveAttribute(
      "data-state",
      "idle",
    );
    await expect(page.getByTestId("journey-exposure")).toHaveCount(0);
  });

  test("prefills a demo trip without inventing any value", async ({ page }) => {
    await seed(page);
    await hydrate(page);

    await page.getByTestId("journey-prefill").click();
    await expect(page.locator("#journey-date")).toHaveValue("2026-11-20");
    await expect(page.locator("#journey-time")).toHaveValue("14:30");
    await expect(page.locator("#journey-distance")).toHaveValue("4");
    await expect(page.locator("#journey-duration")).toHaveValue("30");
    await expect(
      page.getByTestId("journey-modes").getByRole("button", { name: "Walk", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("journey-fare-walk")).toHaveValue("");
  });
});

test.describe("journeys — the comparison", () => {
  test("shows the regional reading once, with its qualification", async ({ page }) => {
    await seed(page);
    await hydrate(page);
    await fillTrip(page);
    await compare(page);

    // Journey-level: exactly one exposure panel, and none inside a mode row.
    await expect(page.getByTestId("journey-exposure")).toHaveCount(1);
    await expect(
      page.getByTestId("journey-mode").locator('[data-testid="journey-exposure"]'),
    ).toHaveCount(0);

    const exposure = page.getByTestId("journey-exposure");
    await expect(exposure).toHaveAttribute("data-band", "2");
    await expect(exposure.getByTestId("journey-exposure-value")).toContainText("58");
    await expect(exposure.getByTestId("journey-exposure-band")).toHaveText("Satisfactory");
    await expect(exposure.getByTestId("journey-exposure-anchor")).toContainText("14:30");
    await expect(exposure).toContainText("15 min from your departure");
    await expect(exposure.getByTestId("journey-exposure-indicative")).toBeVisible();

    // The averaging disclosure is real, visible text, not a tooltip.
    const disclosure = exposure.getByTestId("journey-exposure-disclosure");
    await expect(disclosure).toBeVisible();
    await expect(disclosure).toContainText("24-hour concentration breakpoints");
    await expect(disclosure).toContainText("three-hourly");
    await expect(disclosure).toContainText("not an official CPCB AQI value");

    // Never the words that would make it an official index.
    const text = (await exposure.textContent()) ?? "";
    expect(text.toLowerCase()).not.toContain("official aqi");
    expect(text).not.toContain("%");
    await expect(page.getByTestId("journey-limitations")).toContainText("24-hour averages");
  });

  test("reports emissions as not modelled in every row and ranks nothing", async ({ page }) => {
    await seed(page);
    await hydrate(page);
    await fillTrip(page);
    await compare(page);

    const rows = page.getByTestId("journey-mode");
    await expect(rows).toHaveCount(2);
    for (const row of await rows.all()) {
      await expect(row.getByTestId("journey-emissions")).toContainText("Not modelled");
      await expect(row.getByTestId("journey-cost")).toContainText("Not modelled");
    }

    // No judgement anywhere: no winner, no "greenest", no percentage.
    for (const row of await rows.all()) {
      const text = ((await row.textContent()) ?? "").toLowerCase();
      for (const banned of ["best", "cheapest", "greenest", "score", "%"]) {
        expect(text).not.toContain(banned);
      }
    }
    const results = (await page.getByTestId("journey-results").textContent()) ?? "";
    for (const banned of ["best", "cheapest", "greenest", "%"]) {
      expect(results.toLowerCase()).not.toContain(banned);
    }
    await expect(page.getByTestId("journey-limitations")).toContainText(
      "no verified India-specific factor",
    );
  });

  test("shows a fare difference only when both fares were typed", async ({ page }) => {
    await seed(page);
    await hydrate(page);
    await fillTrip(page);
    await page.getByTestId("journey-fare-bus").fill("15");
    await compare(page);

    await expect(page.getByTestId("journey-pairs-none")).toBeVisible();
    await expect(page.getByTestId("journey-pairs")).toContainText("not a total trip cost");
    await expect(page.getByTestId("journey-mode").nth(1)).toContainText("₹15");

    await page.getByTestId("journey-fare-walk").fill("0");
    await page.getByTestId("journey-submit").click();
    await expect(page.getByTestId("journey-results")).toHaveAttribute("data-state", "ready");

    await expect(page.getByTestId("journey-pair")).toHaveCount(1);
    await expect(page.getByTestId("journey-pair")).toContainText("Walk − Bus");
    await expect(page.getByTestId("journey-pair")).toContainText("15");
    await expect(page.getByTestId("journey-mode").first()).toContainText("you entered this");
  });

  test("sends only the contract fields, never the household profile", async ({ page }) => {
    await seed(page);
    await page.addInitScript(() => {
      window.localStorage.setItem(
        "bw.v1.household",
        JSON.stringify({
          v: 1,
          savedAt: "2026-11-24T06:40:00.000Z",
          kitchenExhaust: "sometimes",
          hasPurifier: false,
          indoorSources: ["incense"],
          sensitiveMember: "SENSITIVE-MARKER",
        }),
      );
    });
    await hydrate(page);

    const bodies: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST" && request.url().includes("/api/journey/compare")) {
        bodies.push(request.postData() ?? "");
      }
    });

    await fillTrip(page);
    await compare(page);

    expect(bodies).toHaveLength(1);
    const body = JSON.parse(bodies[0] ?? "{}") as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(["departureAt", "distanceKm", "minutes", "modes"]);
    expect(body.departureAt).toBe("2026-11-20T14:45:00+05:30");
    expect(bodies[0]).not.toContain("SENSITIVE-MARKER");
    expect(bodies[0]).not.toContain("household");
    expect(bodies[0]).not.toContain("forecast");
  });

  test("asks the server for an uncached comparison", async ({ page }) => {
    await seed(page);
    await hydrate(page);
    await fillTrip(page);

    const responsePromise = page.waitForResponse((response) =>
      response.url().includes("/api/journey/compare"),
    );
    await page.getByTestId("journey-submit").click();
    const response = await responsePromise;
    expect(response.status()).toBe(200);
    expect(response.headers()["cache-control"]).toBe("no-store");
    await expect(page.getByTestId("journey-results")).toHaveAttribute("data-state", "ready");
  });
});

test.describe("journeys — absences and refusals", () => {
  test("keeps the modes when the duration is missing", async ({ page }) => {
    await seed(page);
    await hydrate(page);
    await fillTrip(page, { minutes: "" });
    await compare(page);

    const absence = page.getByTestId("journey-absence");
    await expect(absence).toHaveAttribute("data-reason", "insufficient_input");
    await expect(absence).toContainText("No journey duration yet");
    await expect(absence).toContainText("does not need it");
    await expect(page.getByTestId("journey-mode")).toHaveCount(2);
    await expect(page.getByTestId("journey-exposure-value")).toHaveCount(0);
  });

  test("says when the departure is outside the forecast window", async ({ page }) => {
    await seed(page);
    await hydrate(page);
    await fillTrip(page, { date: "2026-11-24" });
    await compare(page);

    const absence = page.getByTestId("journey-absence");
    await expect(absence).toHaveAttribute("data-reason", "outside_forecast_coverage");
    await expect(absence).toContainText("no value is extrapolated to the edge");
    await expect(page.getByTestId("journey-mode")).toHaveCount(2);
  });

  test("validates the trip locally and never posts a rejected form", async ({ page }) => {
    await seed(page);
    await hydrate(page);

    let posts = 0;
    page.on("request", (request) => {
      if (request.method() === "POST" && request.url().includes("/api/journey/compare")) posts += 1;
    });

    // The date and time arrive prefilled from the published window; the distance
    // and the mode choice are still missing, so they are named and no request is
    // made.
    await page.getByTestId("journey-submit").click();
    const errors = page.getByTestId("journey-form-errors");
    await expect(errors).toBeVisible();
    await expect(errors).toContainText("Enter a distance in kilometres.");
    await expect(errors).toContainText("Choose at least two modes.");
    await expect(page.getByTestId("journey-results")).toHaveAttribute("data-state", "idle");

    // One mode only: still local, still no request.
    await fillTrip(page, { modes: ["Walk"] });
    await page.getByTestId("journey-submit").click();
    await expect(errors).toContainText("Choose at least two modes.");
    expect(posts).toBe(0);
  });

  test("renders a server refusal and a retry that returns to idle", async ({ page }) => {
    await seed(page);
    await page.route("**/api/journey/compare", async (route) => {
      await route.fulfill({
        status: 503,
        contentType: "application/problem+json",
        body: JSON.stringify({
          type: "about:blank",
          title: "Forecast unavailable",
          status: 503,
          code: "JOURNEY_SOURCE_UNAVAILABLE",
          detail: "nothing",
          retryable: true,
          exposureUsable: false,
        }),
      });
    });
    await hydrate(page);
    await fillTrip(page);
    await page.getByTestId("journey-submit").click();

    await expect(page.getByTestId("journey-results")).toHaveAttribute("data-state", "source");
    await expect(page.getByTestId("journey-results").getByRole("alert")).toContainText(
      "Forecast unavailable",
    );
    await expect(page.getByTestId("journey-exposure-value")).toHaveCount(0);

    await page.getByTestId("journey-results").getByRole("button", { name: "Try again" }).click();
    await expect(page.getByTestId("journey-results")).toHaveAttribute("data-state", "idle");
  });

  test("reports a rejected body as a refusal, not as a number", async ({ page }) => {
    await seed(page);
    await page.route("**/api/journey/compare", async (route) => {
      await route.fulfill({
        status: 400,
        contentType: "application/problem+json",
        body: JSON.stringify({ status: 400, code: "INVALID_INPUT", title: "Invalid journey" }),
      });
    });
    await hydrate(page);
    await fillTrip(page);
    await page.getByTestId("journey-submit").click();

    await expect(page.getByTestId("journey-results")).toHaveAttribute("data-state", "rejected");
    await expect(page.getByTestId("journey-exposure-value")).toHaveCount(0);
  });
});

test.describe("journeys — Hindi", () => {
  test("renders the screen, its disclosure and its absences in Hindi", async ({ page }) => {
    await seed(page, "hi");
    await hydrate(page);

    await expect(page.getByRole("heading", { level: 1 })).toContainText("यात्रा");
    await expect(page.getByTestId("journey-notice")).toContainText("क्षेत्रीय मॉडल ग्रिड");
    await expect(page.getByTestId("journey-form")).toContainText("निकलने की तारीख");

    await fillTripHindi(page);
    await compare(page);

    await expect(page.getByTestId("journey-exposure-band")).toHaveText("संतोषजनक");
    await expect(page.getByTestId("journey-exposure-disclosure")).toContainText("24-घंटे");
    await expect(page.getByTestId("journey-exposure-disclosure")).toContainText("तीन-घंटे");
    await expect(page.getByTestId("journey-mode").first()).toContainText("मॉडल नहीं");
  });
});

/** The Hindi UI keeps the same input ids and mode buttons; only the labels change. */
async function fillTripHindi(page: Page) {
  await page.locator("#journey-date").fill("2026-11-20");
  await page.locator("#journey-time").fill("14:45");
  await page.locator("#journey-distance").fill("4.2");
  await page.locator("#journey-duration").fill("30");
  await page.getByTestId("journey-modes").getByRole("button", { name: "पैदल", exact: true }).click();
  await page.getByTestId("journey-modes").getByRole("button", { name: "बस", exact: true }).click();
}

test.describe("journeys — accessibility", () => {
  test("has no serious or critical axe violations, before and after a comparison", async ({
    page,
  }) => {
    await seed(page);
    await hydrate(page);

    const analyse = async () => {
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      return results.violations.filter(
        (violation) => violation.impact === "serious" || violation.impact === "critical",
      );
    };

    expect(await analyse()).toEqual([]);

    await fillTrip(page);
    await compare(page);
    expect(await analyse()).toEqual([]);
  });

  test("keeps the result region announced and the mode group labelled", async ({ page }) => {
    await seed(page);
    await hydrate(page);

    const region = page.getByRole("region", { name: "Comparison result" });
    await expect(region).toHaveAttribute("aria-live", "polite");
    await expect(
      page.getByRole("group", { name: "Travel modes, choose two to four" }),
    ).toBeVisible();

    // Selecting four modes disables the rest instead of dropping an earlier choice.
    await page.locator("#journey-date").fill("2026-11-20");
    await page.locator("#journey-time").fill("14:45");
    await page.locator("#journey-distance").fill("4");
    for (const mode of ["Walk", "Cycle", "Bus", "Local train"]) {
      await page
        .getByTestId("journey-modes")
        .getByRole("button", { name: mode, exact: true })
        .click();
    }
    await expect(
      page.getByTestId("journey-modes").getByRole("button", { name: "Metro", exact: true }),
    ).toBeDisabled();
    await expect(
      page.getByTestId("journey-modes").getByRole("button", { name: "Walk", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
  });
});

test.describe("journeys — no leak of stored facts", () => {
  test("leaves localStorage untouched while comparing", async ({ page }) => {
    await seed(page);
    await hydrate(page);
    await fillTrip(page);
    await compare(page);

    const keys = await page.evaluate(() => Object.keys(window.localStorage).sort());
    expect(keys).toEqual([]);
  });

  test("never prints the sample timestamp as a journey measurement", async ({ page }) => {
    await seed(page);
    await hydrate(page);
    await fillTrip(page);
    await compare(page);

    const provenance = page.getByTestId("journey-provenance");
    await expect(provenance).toContainText("Demo sample generated");
    await expect(provenance).toContainText("sample data only");
    await expect(provenance).not.toContainText(STAMP);
  });
});

// ---------------------------------------------------------------------------
// Phase 3.9 — the What-if card (ADR-038)
// ---------------------------------------------------------------------------

const WHAT_IF_MODEL = "gemini-3.5-flash-lite";

/** The two-state expectations the card renders: 14:45 then 17:15. */
const WHAT_IF_SUMMARY = {
  sameDistance: true,
  changed: ["departureAt"],
  previous: {
    departureLocalDate: "2026-11-20",
    departureLocalTime: "14:45",
    minutes: 30,
    exposure: {
      state: "present",
      bandNameKey: "satisfactory",
      bandOrdinal: 2,
      anchorValue: 58,
      anchorUnit: "µg/m³",
      anchorLocalTime: "14:30",
      minutesFromDeparture: 15,
    },
    emissions: { state: "unavailable", reason: "no_verified_factor" },
    costs: [
      { mode: "walk", state: "not-modelled" },
      { mode: "bus", state: "not-modelled" },
    ],
  },
  current: {
    departureLocalDate: "2026-11-20",
    departureLocalTime: "17:15",
    minutes: 30,
    exposure: {
      state: "present",
      bandNameKey: "moderate",
      bandOrdinal: 3,
      anchorValue: 71,
      anchorUnit: "µg/m³",
      anchorLocalTime: "18:00",
      minutesFromDeparture: 45,
    },
    emissions: { state: "unavailable", reason: "no_verified_factor" },
    costs: [
      { mode: "walk", state: "not-modelled" },
      { mode: "bus", state: "not-modelled" },
    ],
  },
  forecast: {
    effectiveAt: "2026-11-20T09:00:00.000Z",
    interval: "1 h mean",
    isDemo: true,
    fixtureId: "mumbai-synthetic-2026-11-20T09Z",
  },
};

const WHAT_IF_FALLBACK = {
  kind: "fallback",
  code: "AI_DISABLED",
  workflow: "what-if",
  language: "en",
  reason: "The AI narrator is switched off in this build, so this is the plain-language version.",
  body: "Below, the three impacts stay separate: exposure opportunity, environmental emissions and household cost. An emissions comparison is not available because no verified emissions factor is used in this build.",
  limitation: "Deterministic text written by this app's own rules. No model output was used.",
  evidenceIds: ["journey.departure.a", "journey.exposure.b"],
  generated: false,
  promptVersion: "v2",
};

function whatIfGeneratedEnvelope() {
  return {
    workflow: "what-if",
    generated: true,
    fallbackUsed: false,
    meta: { generated: true, fallback: false, model: WHAT_IF_MODEL, promptVersion: "v2" },
    answer: {
      headline: "The later departure sits in a higher exposure category.",
      tradeoffs: [
        {
          dimension: "exposure",
          sentence: "The journey-level category is higher at the later hour.",
        },
        {
          dimension: "emissions",
          sentence: "An emissions comparison is not available in this build.",
        },
        { dimension: "cost", sentence: "Cost is only the fares you typed for each mode." },
      ],
      caveat: "Both journeys are read from the same regional forecast, not a measurement.",
      evidenceIds: ["journey.departure.b", "journey.cost.bus.b", "journey.invented.x"],
    },
    failureCode: null,
    code: null,
    retryable: false,
    bundleId: "1".repeat(32),
    comparisonSummary: WHAT_IF_SUMMARY,
  };
}

function whatIfDisabledEnvelope() {
  return {
    workflow: "what-if",
    generated: false,
    fallbackUsed: true,
    meta: { generated: false, fallback: true, model: null, promptVersion: "v2" },
    answer: null,
    fallback: WHAT_IF_FALLBACK,
    failureCode: "AI_DISABLED",
    code: "AI_DISABLED",
    retryable: false,
    bundleId: "0".repeat(32),
    comparisonSummary: WHAT_IF_SUMMARY,
  };
}

async function mockReady(page: Page, configured: boolean): Promise<void> {
  await page.route("**/api/health/ready", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        status: "ready",
        checks: { ai: { configured, model: configured ? WHAT_IF_MODEL : null } },
      }),
    }),
  );
}

function collectWhatIfPosts(page: Page): Record<string, unknown>[] {
  const posts: Record<string, unknown>[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().includes("/api/ai/what-if")) {
      try {
        posts.push(JSON.parse(request.postData() ?? "{}") as Record<string, unknown>);
      } catch {
        posts.push({});
      }
    }
  });
  return posts;
}

async function grantNarration(page: Page): Promise<void> {
  await page.addInitScript(() => {
    window.localStorage.setItem(
      "bw.v1.consent",
      JSON.stringify({
        v: 1,
        savedAt: "2026-11-25T06:00:00.000Z",
        aiNarration: true,
        shareHouseholdContext: false,
      }),
    );
  });
}

/** A second comparison: the start hour alone, leaving the selection untouched. */
async function changeStartTime(page: Page, time: string) {
  await page.locator("#journey-time").fill(time);
  await compare(page);
}

const card = (page: Page) => page.getByTestId("journey-what-if");

test.describe("journeys — the what-if card", () => {
  test("appears only after a second comparison and names what changed", async ({ page }) => {
    await seed(page);
    await hydrate(page);
    await fillTrip(page);
    await compare(page);
    await expect(card(page)).toHaveCount(0);

    await changeStartTime(page, "17:15");
    await expect(card(page)).toBeVisible();
    await expect(card(page)).toHaveAttribute("data-phase", "idle");
    await expect(card(page)).toHaveAttribute("data-same-distance", "true");
    await expect(page.getByTestId("journey-what-if-changed")).toContainText("start time");
    await expect(page.getByTestId("journey-what-if-floor")).toContainText("14:45");
    await expect(page.getByTestId("journey-what-if-floor")).toContainText("17:15");
    await expect(page.getByTestId("journey-what-if-previous")).toContainText("14:45");
    await expect(page.getByTestId("journey-what-if-current")).toContainText("17:15");
  });

  test("appears when the mode set changes instead of the hour", async ({ page }) => {
    await seed(page);
    await hydrate(page);
    await fillTrip(page);
    await compare(page);

    await page
      .getByTestId("journey-modes")
      .getByRole("button", { name: "Metro", exact: true })
      .click();
    await compare(page);

    await expect(card(page)).toBeVisible();
    await expect(page.getByTestId("journey-what-if-changed")).toContainText("modes");
  });

  test("refuses to compare two different trips and offers no button", async ({ page }) => {
    await seed(page);
    await hydrate(page);
    await fillTrip(page);
    await compare(page);

    await page.locator("#journey-distance").fill("9");
    await compare(page);

    await expect(card(page)).toHaveAttribute("data-same-distance", "false");
    await expect(page.getByTestId("journey-what-if-blocked")).toContainText(
      "Not a like-for-like comparison",
    );
    await expect(page.getByTestId("journey-what-if-button")).toHaveCount(0);
  });

  test("names the emissions absence and requests nothing in this build", async ({ page }) => {
    await seed(page);
    await mockReady(page, false);
    const posts = collectWhatIfPosts(page);
    await hydrate(page);
    await fillTrip(page);
    await compare(page);
    await changeStartTime(page, "17:15");

    const block = card(page);
    await expect(block).toHaveAttribute("data-consent", "off");
    await expect(block).toHaveAttribute("data-configured", "false");
    await expect(block).toContainText("no verified emissions factor");
    await expect(page.getByTestId("journey-what-if-status")).toContainText(
      "AI narration is off in Settings",
    );
    await expect(page.getByTestId("journey-what-if-button")).toHaveCount(0);

    // No ranking vocabulary anywhere in the card.
    const text = (await block.innerText()).toLowerCase();
    for (const word of ["best", "cleanest", "greenest", "winner", "recommend", "rank"]) {
      expect(text, word).not.toContain(word);
    }

    await page.waitForTimeout(500);
    expect(posts).toHaveLength(0);
  });

  test("requires an explicit click before any request, then renders three dimensions", async ({
    page,
  }) => {
    await seed(page);
    await mockReady(page, true);
    await grantNarration(page);
    await page.route("**/api/ai/what-if", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(whatIfGeneratedEnvelope()),
      }),
    );
    const posts = collectWhatIfPosts(page);
    await hydrate(page);
    await fillTrip(page);
    await compare(page);
    await changeStartTime(page, "17:15");

    await expect(card(page)).toHaveAttribute("data-configured", "true");
    expect(posts).toHaveLength(0);

    await page.getByTestId("journey-what-if-button").click();
    await expect(card(page)).toHaveAttribute("data-phase", "answered");

    expect(posts).toHaveLength(1);
    const body = posts[0] as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(["current", "language", "previous", "style"]);
    expect(body.previous).toMatchObject({ distanceKm: 4.2 });
    expect(body.previous).not.toHaveProperty("output");
    expect(body).not.toHaveProperty("delta");

    const rows = page.getByTestId("journey-what-if-tradeoffs").getByRole("listitem");
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0)).toContainText("Exposure opportunity");
    await expect(rows.nth(1)).toContainText("Environmental emissions");
    await expect(rows.nth(2)).toContainText("Household cost");
    await expect(page.getByTestId("journey-what-if-headline")).toContainText(
      "higher exposure category",
    );
    await expect(page.getByTestId("evidence-chips")).toContainText("journey.departure.b");
    await expect(page.getByTestId("evidence-chips")).not.toContainText("journey.invented.x");

    // One request per pair: the button is gone once an answer stands.
    await expect(page.getByTestId("journey-what-if-button")).toHaveCount(0);
    expect(posts).toHaveLength(1);
  });

  test("falls back deterministically when the narrator answers with a failure", async ({
    page,
  }) => {
    await seed(page);
    await mockReady(page, true);
    await grantNarration(page);
    await page.route("**/api/ai/what-if", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(whatIfDisabledEnvelope()),
      }),
    );
    await hydrate(page);
    await fillTrip(page);
    await compare(page);
    await changeStartTime(page, "17:15");

    await page.getByTestId("journey-what-if-button").click();
    await expect(card(page)).toHaveAttribute("data-phase", "failed");
    await expect(page.getByTestId("journey-what-if-floor")).toBeVisible();
    await expect(page.getByTestId("ai-surface")).toContainText("three impacts stay separate");
    await expect(page.getByTestId("ai-surface")).toContainText("no verified emissions factor");
  });

  test("starts a fresh card when the pair changes again", async ({ page }) => {
    await seed(page);
    await mockReady(page, true);
    await grantNarration(page);
    await page.route("**/api/ai/what-if", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(whatIfGeneratedEnvelope()),
      }),
    );
    await hydrate(page);
    await fillTrip(page);
    await compare(page);
    await changeStartTime(page, "17:15");
    await page.getByTestId("journey-what-if-button").click();
    await expect(card(page)).toHaveAttribute("data-phase", "answered");

    await changeStartTime(page, "20:15");
    await expect(card(page)).toHaveAttribute("data-phase", "idle");
    await expect(page.getByTestId("journey-what-if-tradeoffs")).toHaveCount(0);
    await expect(page.getByTestId("journey-what-if-button")).toBeVisible();
  });

  test("shows the Hindi card", async ({ page }) => {
    await seed(page, "hi");
    await mockReady(page, false);
    await hydrate(page);
    await fillTripHindi(page);
    await compare(page);
    await changeStartTime(page, "17:15");

    await expect(card(page)).toContainText("दो यात्राओं में क्या बदला");
    await expect(page.getByTestId("journey-what-if-floor")).toContainText("उत्सर्जन");
  });

  test("has no serious axe violations with the card open, at 390 and 1440", async ({ page }) => {
    await seed(page);
    await hydrate(page);
    await fillTrip(page);
    await compare(page);
    await changeStartTime(page, "17:15");

    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      const serious = results.violations.filter(
        (violation) => violation.impact === "serious" || violation.impact === "critical",
      );
      expect(serious, `width ${width}`).toEqual([]);
    }
  });

  test("does not overflow horizontally at 360", async ({ page }) => {
    await seed(page);
    await hydrate(page);
    await fillTrip(page);
    await compare(page);
    await changeStartTime(page, "17:15");

    await page.setViewportSize({ width: 360, height: 800 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("captures the card at 390 and 1440", async ({ page }) => {
    await seed(page);
    await hydrate(page);
    await fillTrip(page);
    await compare(page);
    await changeStartTime(page, "17:15");

    // Full-page shots: an element shot of a card this tall is overlapped by the
    // sticky top bar and the mobile tab bar, which looks like a layout defect.
    await page.setViewportSize({ width: 390, height: 900 });
    await page.screenshot({
      path: "docs/screenshots/phase-3-9/01-what-if-390.png",
      fullPage: true,
    });

    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.screenshot({
      path: "docs/screenshots/phase-3-9/02-what-if-1440.png",
      fullPage: true,
    });
  });
});
