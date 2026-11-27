import { expect, test, type Page } from "@playwright/test";

/**
 * Phase 2.4 plan ledger (docs/PHASE_2_4_REPORT.md §Verification, ADR-027).
 *
 * What must hold in a real browser:
 *  - a plan renders with nothing marked, before storage is touched;
 *  - done / not done / change / reset all persist across a reload;
 *  - the record is one key per India-local day and carries no plan facts;
 *  - a 12 h old answer is gone, another day's answer never applies;
 *  - personalisation keeps answers for unchanged actions and cannot invent one;
 *  - the existing Clear my data removes check-ins and nothing else;
 *  - storage that is blocked or full never breaks the page;
 *  - the controls are keyboard reachable, announced, and never overflow at 360 px.
 */

const DAY = "2026-11-20";
const SCENARIO_NOW = "2026-11-20T09:00:00.000Z";
const HOUR = 60 * 60 * 1000;

const MORNING = "morning:shift_outdoor_to_cleanest_window";
const AFTERNOON = "afternoon:ventilate_before_peak";
const EVENING = "evening:hold_outdoor_time_during_peak";

function isoFromNow(offsetMs: number): string {
  return new Date(Date.parse(SCENARIO_NOW) + offsetMs).toISOString();
}

function ledger(
  entries: { itemId: string; status: "done" | "not-done"; updatedAt: string }[],
  date = DAY,
) {
  return { v: 1, date, timeZone: "Asia/Kolkata", entries };
}

async function seedPlan(page: Page, records: { key: string; value: unknown }[]) {
  await page.addInitScript(
    (payload) => {
      for (const { key, value } of payload) window.localStorage.setItem(key, JSON.stringify(value));
    },
    records as { key: string; value: unknown }[],
  );
}

async function hydrate(page: Page, path = "/"): Promise<void> {
  await page.goto(path);
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === "true", null, {
    timeout: 60_000,
  });
}

function chip(page: Page, itemId: string, state: "done" | "not-done" | "reset") {
  return page.locator(`[data-testid="plan-check-${itemId}-${state}"]`);
}

function statusLine(page: Page, itemId: string) {
  return page.locator(`[data-testid="plan-check-${itemId}-state"]`);
}

async function storedKeys(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    Object.keys(window.localStorage).filter((key) => key.startsWith("bw.v1.plan.")),
  );
}

test.describe("plan ledger", () => {
  test("starts pending and writes nothing until the reader answers", async ({ page }) => {
    await hydrate(page);

    const plan = page.getByTestId("plan-timeline");
    await expect(plan).toBeVisible();
    await expect(plan.locator("[data-check-state]")).toHaveCount(3);
    for (const id of [MORNING, AFTERNOON, EVENING]) {
      await expect(chip(page, id, "done")).toHaveAttribute("aria-pressed", "false");
      await expect(chip(page, id, "not-done")).toHaveAttribute("aria-pressed", "false");
      await expect(page.locator(`[data-testid="plan-check-${id}-reset"]`)).toHaveCount(0);
      await expect(statusLine(page, id)).toContainText("cleared after 12 hours");
    }
    expect(await storedKeys(page)).toEqual([]);
  });

  test("marks done and survives a reload", async ({ page }) => {
    await hydrate(page);
    await chip(page, AFTERNOON, "done").click();

    await expect(chip(page, AFTERNOON, "done")).toHaveAttribute("aria-pressed", "true");
    await expect(statusLine(page, AFTERNOON)).toHaveText("You reported this done today.");
    await expect(page.locator(`[data-testid="plan-check-${AFTERNOON}-reset"]`)).toBeVisible();

    const raw = await page.evaluate((key) => window.localStorage.getItem(key), `bw.v1.plan.${DAY}`);
    const record = JSON.parse(raw ?? "{}");
    expect(record.v).toBe(1);
    expect(record.date).toBe(DAY);
    expect(record.timeZone).toBe("Asia/Kolkata");
    expect(record.entries).toHaveLength(1);
    expect(Object.keys(record.entries[0]).sort()).toEqual(["itemId", "status", "updatedAt"]);
    expect(record.entries[0].itemId).toBe(AFTERNOON);
    expect(record.entries[0].status).toBe("done");
    expect(JSON.stringify(record)).not.toMatch(/forecast|band|confidence|evidence|indoor/);

    await page.reload();
    await page.waitForFunction(() => document.documentElement.dataset.hydrated === "true");
    await expect(chip(page, AFTERNOON, "done")).toHaveAttribute("aria-pressed", "true");
  });

  test("marks not done, changes the answer, then resets", async ({ page }) => {
    await hydrate(page);
    await chip(page, MORNING, "not-done").click();
    await expect(chip(page, MORNING, "not-done")).toHaveAttribute("aria-pressed", "true");
    await expect(statusLine(page, MORNING)).toHaveText("You reported this as not done today.");

    await chip(page, MORNING, "done").click();
    await expect(chip(page, MORNING, "done")).toHaveAttribute("aria-pressed", "true");
    await expect(chip(page, MORNING, "not-done")).toHaveAttribute("aria-pressed", "false");

    await chip(page, MORNING, "reset").click();
    await expect(chip(page, MORNING, "done")).toHaveAttribute("aria-pressed", "false");
    await expect(chip(page, MORNING, "not-done")).toHaveAttribute("aria-pressed", "false");
    await expect(statusLine(page, MORNING)).toContainText("cleared after 12 hours");
    expect(await storedKeys(page)).toEqual([]);

    await page.reload();
    await page.waitForFunction(() => document.documentElement.dataset.hydrated === "true");
    await expect(chip(page, MORNING, "done")).toHaveAttribute("aria-pressed", "false");
  });

  test("drops an answer older than 12 hours instead of showing it", async ({ page }) => {
    await seedPlan(page, [
      {
        key: `bw.v1.plan.${DAY}`,
        value: ledger([{ itemId: AFTERNOON, status: "done", updatedAt: isoFromNow(-13 * HOUR) }]),
      },
    ]);
    await hydrate(page);

    await expect(chip(page, AFTERNOON, "done")).toHaveAttribute("aria-pressed", "false");
    await expect(statusLine(page, AFTERNOON)).toContainText("cleared after 12 hours");
    // Load-time pruning removes the record rather than leaving dead weight behind.
    expect(await storedKeys(page)).toEqual([]);
  });

  test("keeps an answer that is still inside the window", async ({ page }) => {
    await seedPlan(page, [
      {
        key: `bw.v1.plan.${DAY}`,
        value: ledger([{ itemId: EVENING, status: "not-done", updatedAt: isoFromNow(-11 * HOUR) }]),
      },
    ]);
    await hydrate(page);

    await expect(chip(page, EVENING, "not-done")).toHaveAttribute("aria-pressed", "true");
    expect(await storedKeys(page)).toEqual([`bw.v1.plan.${DAY}`]);
  });

  test("never applies another day's record to today, but keeps it while it is live", async ({
    page,
  }) => {
    await seedPlan(page, [
      {
        key: "bw.v1.plan.2026-11-19",
        value: ledger(
          [{ itemId: MORNING, status: "done", updatedAt: isoFromNow(-2 * HOUR) }],
          "2026-11-19",
        ),
      },
    ]);
    await hydrate(page);

    // Never applied to today's plan...
    await expect(chip(page, MORNING, "done")).toHaveAttribute("aria-pressed", "false");
    await expect(statusLine(page, MORNING)).toContainText("cleared after 12 hours");
    // ...and never deleted just because its date is not today (only the 12 h window deletes).
    expect(await storedKeys(page)).toEqual(["bw.v1.plan.2026-11-19"]);
  });

  test("removes a previous day's record once its own 12 hours have closed", async ({ page }) => {
    await seedPlan(page, [
      {
        key: "bw.v1.plan.2026-11-19",
        value: ledger(
          [{ itemId: MORNING, status: "done", updatedAt: isoFromNow(-13 * HOUR) }],
          "2026-11-19",
        ),
      },
    ]);
    await hydrate(page);

    await expect(chip(page, MORNING, "done")).toHaveAttribute("aria-pressed", "false");
    expect(await storedKeys(page)).toEqual([]);
  });

  test("keeps answers for matching actions when personalisation changes the plan", async ({
    page,
  }) => {
    await page.addInitScript(
      ([ledgerJson, householdJson]) => {
        window.localStorage.setItem(`bw.v1.plan.${"2026-11-20"}`, ledgerJson);
        window.localStorage.setItem("bw.v1.household", householdJson);
      },
      [
        JSON.stringify(
          ledger([{ itemId: AFTERNOON, status: "done", updatedAt: isoFromNow(-HOUR) }]),
        ),
        JSON.stringify({
          v: 1,
          savedAt: "2026-11-20T08:00:00.000Z",
          kitchenExhaust: "sometimes",
          hasPurifier: false,
          indoorSources: ["incense"],
          sensitiveMember: "yes",
        }),
      ] as const,
    );
    await hydrate(page);

    await expect(page.getByTestId("plan-timeline")).toHaveAttribute("data-personalised", "true");
    // Unchanged action keeps its answer.
    await expect(chip(page, AFTERNOON, "done")).toHaveAttribute("aria-pressed", "true");
    // The morning action changed, so the old answer cannot follow it.
    await expect(chip(page, "morning:protect_sensitive_member_window", "done")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    // The plan still shows the same fixture numbers.
    await expect(page.getByTestId("pm25-value")).toHaveText("62");
  });

  test("clears check-ins with the existing clear-data action", async ({ page }) => {
    await hydrate(page);
    await chip(page, AFTERNOON, "done").click();
    await chip(page, EVENING, "not-done").click();
    expect(await storedKeys(page)).toEqual([`bw.v1.plan.${DAY}`]);

    await page.goto("/settings");
    await page.waitForFunction(() => document.documentElement.dataset.hydrated === "true");
    await page.getByTestId("settings-clear").click();
    await page.getByTestId("settings-clear-confirm").click();
    await expect(page.getByTestId("settings-notice")).toContainText(/Removed \d+ saved records/);

    expect(await storedKeys(page)).toEqual([]);
    await page.goto("/");
    await page.waitForFunction(() => document.documentElement.dataset.hydrated === "true");
    for (const id of [MORNING, AFTERNOON, EVENING]) {
      await expect(chip(page, id, "done")).toHaveAttribute("aria-pressed", "false");
      await expect(chip(page, id, "not-done")).toHaveAttribute("aria-pressed", "false");
    }
  });

  test("degrades honestly when storage is blocked", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        configurable: true,
        get() {
          throw new DOMException("denied", "SecurityError");
        },
      });
    });
    await hydrate(page);

    await expect(page.getByTestId("plan-timeline")).toBeVisible();
    await expect(statusLine(page, AFTERNOON)).toContainText("blocked here");
    await expect(chip(page, AFTERNOON, "done")).toBeDisabled();
    await expect(page.getByTestId("pm25-value")).toHaveText("62");
  });

  test("speaks the reader's language", async ({ page, context }) => {
    await context.addCookies([{ name: "bw.lang", value: "hi", domain: "127.0.0.1", path: "/" }]);
    await hydrate(page);

    await expect(chip(page, AFTERNOON, "done")).toHaveText(/किया/);
    await expect(chip(page, AFTERNOON, "not-done")).toHaveText(/नहीं किया/);
    await chip(page, AFTERNOON, "done").click();
    await expect(statusLine(page, AFTERNOON)).toHaveText("आपने आज इसे किया बताया।");
    await expect(chip(page, AFTERNOON, "reset")).toHaveText(/हटाएँ/);
  });

  test("is operable from the keyboard and announces the change", async ({ page }) => {
    await hydrate(page);

    const done = chip(page, AFTERNOON, "done");
    await done.focus();
    await expect(done).toBeFocused();
    const ring = await done.evaluate((node) => getComputedStyle(node).boxShadow);
    expect(ring).toContain("rgb(27, 92, 72)");

    await page.keyboard.press("Enter");
    await expect(done).toHaveAttribute("aria-pressed", "true");
    await expect(statusLine(page, AFTERNOON)).toHaveAttribute("aria-live", "polite");
    await expect(statusLine(page, AFTERNOON)).toHaveText("You reported this done today.");

    // Same key toggles back to pending: no separate undo step is required.
    await done.focus();
    await page.keyboard.press("Space");
    await expect(done).toHaveAttribute("aria-pressed", "false");
  });

  test("keeps the ledger out of every network request", async ({ page }) => {
    const requests: string[] = [];
    page.on("request", (request) => {
      requests.push(`${request.method()} ${request.url()} ${request.postData() ?? ""}`);
    });

    await hydrate(page);
    await chip(page, AFTERNOON, "done").click();
    await page.reload();
    await page.waitForFunction(() => document.documentElement.dataset.hydrated === "true");

    const leaking = requests.filter((entry) => /bw\.v1|plan\.|ventilate_before_peak/.test(entry));
    expect(leaking).toEqual([]);
    const apiCalls = requests.filter((entry) => entry.includes("/api/air-quality"));
    for (const call of apiCalls) expect(call).not.toMatch(/itemId|status|ledger/);
  });

  test("fits the viewport with no horizontal overflow", async ({ page }) => {
    await hydrate(page);
    await chip(page, AFTERNOON, "done").click();

    const overflow = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }));
    expect(overflow.scroll).toBeLessThanOrEqual(overflow.client + 1);

    // Every chip stays inside its tile at this width.
    const widths = await page.evaluate(() =>
      [...document.querySelectorAll('[data-testid^="plan-check-"]')]
        .filter((node) => node.tagName === "DIV")
        .map((node) => {
          const tile = node.closest("li");
          if (!tile) return { overflow: false };
          const tileBox = tile.getBoundingClientRect();
          return [...node.querySelectorAll("button")].map((button) => {
            const box = button.getBoundingClientRect();
            return box.right <= tileBox.right + 1 && box.left >= tileBox.left - 1;
          });
        }),
    );
    for (const entry of widths) {
      if (Array.isArray(entry)) for (const inside of entry) expect(inside).toBe(true);
    }
  });

  test("claims no outcome beyond the reader's own report", async ({ page }) => {
    await hydrate(page);
    await chip(page, EVENING, "done").click();

    const plan = page.getByTestId("plan-timeline");
    await expect(plan).toContainText("Marking one does not measure or guarantee any change");
    const text = (await plan.innerText()).toLowerCase();
    for (const claim of [
      "exposure reduced",
      "improved air",
      "you saved",
      "% cleaner",
      "verified",
    ]) {
      expect(text).not.toContain(claim);
    }
    // No aggregate progress or score appears anywhere in the plan section.
    expect(text).not.toMatch(/\b\d+\s?(of|%)\s?3\b/);
  });
});
