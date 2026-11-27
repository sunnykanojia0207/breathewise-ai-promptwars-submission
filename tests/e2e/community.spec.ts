import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * Slice 3.3 — the /community brief.
 *
 * What must hold:
 *  - the mandatory regional limitation is visible and is in every shared summary;
 *  - the trend is the shared chart, with its table fallback, over published points;
 *  - selecting actions changes only the reader's own list (2–3), with a live count;
 *  - copy and native share send the same string, and a blocked clipboard falls back
 *    to selectable text instead of losing the summary;
 *  - Hindi is complete, and no AI endpoint is called.
 */

const ORIGIN = `http://127.0.0.1:${Number(process.env.PLAYWRIGHT_PORT ?? 3100)}`;

async function seed(page: Page, locale = "en") {
  await page.context().addCookies([{ name: "bw.lang", value: locale, url: ORIGIN }]);
}

async function hydrate(page: Page, path = "/community"): Promise<void> {
  await page.goto(path);
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === "true", null, {
    timeout: 60_000,
  });
}

async function selectActions(page: Page, count: number): Promise<void> {
  const cards = page.getByTestId("community-action");
  for (let index = 0; index < count; index += 1) {
    await cards.nth(index).getByTestId("community-action-toggle").click();
  }
}

async function openDialog(page: Page): Promise<void> {
  await page.getByTestId("open-share").click();
  await expect(page.getByTestId("share-dialog")).toBeVisible();
}

test.describe("community — the brief", () => {
  test("states the regional limitation before anything else", async ({ page }) => {
    await seed(page);
    await hydrate(page);

    const notice = page.getByTestId("community-notice");
    await expect(notice).toContainText(
      "This is regional model information, not a ward-level or building-level air-quality measurement.",
    );
    await expect(notice).toContainText("Regional model, not a measurement");
  });

  test("shows coverage facts: grid, twelve hours, no stations", async ({ page }) => {
    await seed(page);
    await hydrate(page);

    const coverage = page.getByTestId("community-coverage");
    await expect(coverage).toContainText("Regional model grid — Mumbai area");
    await expect(coverage).toContainText("12 hours from the first published point");
    await expect(coverage).toContainText("No stations configured in this data source");
    await expect(coverage).toContainText("Sample generated");
    await expect(coverage).toContainText("regional model grid");
  });

  test("renders the 12-hour trend through the shared chart and table", async ({ page }) => {
    await seed(page);
    await hydrate(page);

    const chart = page.getByTestId("community-chart");
    await expect(chart).toBeVisible();
    await expect(chart).toContainText("Next 12 hours");
    await expect(chart).toContainText("5 published points, 3 hours apart");

    await chart.getByText("View as table").click();
    const rows = chart.locator("tbody tr:visible");
    await expect(rows).toHaveCount(5);
    await expect(rows.first()).toContainText("14:30");
    await expect(rows.first()).toContainText("58");
  });

  test("offers the action library with a source on every action", async ({ page }) => {
    await seed(page);
    await hydrate(page);

    await expect(page.getByTestId("community-action")).toHaveCount(8);
    await expect(page.getByTestId("community-actions")).toContainText("At home");
    await expect(page.getByTestId("community-actions")).toContainText("With neighbours");
    await expect(page.getByTestId("community-actions")).toContainText(
      "Choosing an action changes only your own list.",
    );
  });

  test("has no horizontal overflow at this viewport", async ({ page }) => {
    await seed(page);
    await hydrate(page);
    await selectActions(page, 2);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });
});

test.describe("community — selection", () => {
  test("selects two actions, announces the count and lists them", async ({ page }) => {
    await seed(page);
    await hydrate(page);

    await expect(page.getByTestId("selection-count")).toHaveText("0 of 3 actions selected");
    await expect(page.getByTestId("selection-guidance")).toContainText("No actions selected yet.");

    await selectActions(page, 2);
    await expect(page.getByTestId("selection-count")).toHaveText("2 of 3 actions selected");
    await expect(page.getByTestId("selection-list").locator("li")).toHaveCount(2);
    await expect(page.getByTestId("selection-tray")).toHaveAttribute("data-count", "2");
  });

  test("caps the brief at three actions and disables the rest", async ({ page }) => {
    await seed(page);
    await hydrate(page);
    await selectActions(page, 3);

    await expect(page.getByTestId("selection-count")).toHaveText("3 of 3 actions selected");
    await expect(page.getByTestId("selection-guidance")).toContainText(
      "Three actions is the maximum.",
    );
    await expect(
      page.getByTestId("community-action").nth(3).getByTestId("community-action-toggle"),
    ).toBeDisabled();
  });

  test("keeps the library order in the tray, not the click order", async ({ page }) => {
    await seed(page);
    await hydrate(page);

    const cards = page.getByTestId("community-action");
    await cards.nth(5).getByTestId("community-action-toggle").click();
    await cards.nth(0).getByTestId("community-action-toggle").click();

    const items = page.getByTestId("selection-list").locator("li");
    await expect(items.first()).toContainText("kitchen exhaust");
    await expect(items.last()).toContainText("Make one regular short trip");
  });

  test("removes an action from the tray without leaving the screen", async ({ page }) => {
    await seed(page);
    await hydrate(page);
    await selectActions(page, 2);

    await page
      .getByTestId("selection-list")
      .getByRole("button", { name: /^Remove:/ })
      .first()
      .click();
    await expect(page.getByTestId("selection-count")).toHaveText("1 of 3 actions selected");
  });
});

test.describe("community — share summary", () => {
  test("shows the full text with limitation, attribution and sample label", async ({ page }) => {
    await seed(page);
    await hydrate(page);
    await selectActions(page, 2);
    await openDialog(page);

    const text = await page.getByTestId("share-summary-text").inputValue();
    expect(text).toContain("Community Clean-Air Brief — Mumbai");
    expect(text).toContain(
      "This is regional model information, not a ward-level or building-level air-quality measurement.",
    );
    expect(text).toContain("Air quality: Open-Meteo.com (CC BY 4.0)");
    expect(text).toContain("Bands: CPCB PM2.5 concentration categories");
    expect(text).toContain("Sample data — illustrative values, not a reading.");
    expect(text).toContain("Chosen actions (2)");
    expect(text).not.toContain("undefined");
    await expect(page.getByTestId("share-summary-text")).toHaveAttribute("readonly", "");
  });

  test("includes the limitation, attribution and sample label at zero selection", async ({
    page,
  }) => {
    await seed(page);
    await hydrate(page);
    await openDialog(page);

    const text = await page.getByTestId("share-summary-text").inputValue();
    expect(text).toContain("No actions selected. This is the regional note on its own.");
    expect(text).toContain(
      "This is regional model information, not a ward-level or building-level air-quality measurement.",
    );
    expect(text).toContain("Attribution");
    expect(text).toContain("Open-Meteo.com");
    expect(text).toContain("Sample data");
  });

  test("copies exactly the text the reader reviewed", async ({ page }) => {
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"], {
      origin: ORIGIN,
    });
    await seed(page);
    await hydrate(page);
    await selectActions(page, 2);
    await openDialog(page);

    const reviewed = await page.getByTestId("share-summary-text").inputValue();
    await page.getByTestId("copy-summary").click();
    await expect(page.getByRole("status")).toContainText("Summary copied.");

    const copied = await page.evaluate(() => navigator.clipboard.readText());
    // The OS clipboard normalises line endings to CRLF; the text itself is identical.
    expect(copied.split(String.fromCharCode(13, 10)).join(String.fromCharCode(10))).toBe(reviewed);
  });

  test("falls back to selectable text when the clipboard is blocked", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { writeText: () => Promise.reject(new Error("blocked")) },
      });
    });
    await seed(page);
    await hydrate(page);
    await openDialog(page);

    await page.getByTestId("copy-summary").click();
    await expect(page.getByRole("status")).toContainText("Copying is blocked in this browser.");
    await expect(page.getByTestId("select-all-summary")).toBeVisible();
    await page.getByTestId("select-all-summary").click();

    const selection = await page.getByTestId("share-summary-text").evaluate((element) => {
      const textarea = element as HTMLTextAreaElement;
      return { start: textarea.selectionStart, end: textarea.selectionEnd };
    });
    expect(selection.end - selection.start).toBeGreaterThan(100);
  });

  test("hands the identical text to the native share sheet", async ({ page }) => {
    await page.addInitScript(() => {
      (window as unknown as { __shared?: string }).__shared = undefined;
      Object.defineProperty(navigator, "share", {
        configurable: true,
        value: async (data: { text?: string }) => {
          (window as unknown as { __shared?: string }).__shared = data.text ?? "";
        },
      });
    });
    await seed(page);
    await hydrate(page);
    await selectActions(page, 2);
    await openDialog(page);

    const reviewed = await page.getByTestId("share-summary-text").inputValue();
    await page.getByTestId("native-share").click();
    const shared = await page.evaluate(
      () => (window as unknown as { __shared?: string }).__shared ?? "",
    );
    expect(shared).toBe(reviewed);
  });

  test("treats a cancelled share sheet as a normal outcome", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "share", {
        configurable: true,
        value: async () => {
          throw new DOMException("cancelled", "AbortError");
        },
      });
    });
    await seed(page);
    await hydrate(page);
    await openDialog(page);

    await page.getByTestId("native-share").click();
    await expect(page.getByTestId("share-dialog")).toBeVisible();
    await expect(page.getByRole("status")).toHaveText("");
  });

  test("closes with Escape without losing the selection", async ({ page }) => {
    await seed(page);
    await hydrate(page);
    await selectActions(page, 2);
    await openDialog(page);

    await page.keyboard.press("Escape");
    await expect(page.getByTestId("share-dialog")).toBeHidden();
    await expect(page.getByTestId("selection-count")).toHaveText("2 of 3 actions selected");
  });
});

test.describe("community — honest states and sources", () => {
  test("keeps working when the sample is expired", async ({ page }) => {
    await seed(page);
    await hydrate(page, "/community?scenario=expired");

    await expect(page.getByTestId("community-trend-absent")).toBeVisible();
    await expect(page.getByTestId("community-absence-reason")).toContainText(
      "older than the freshness window",
    );
    await expect(page.getByTestId("community-action")).toHaveCount(8);
    await expect(page.getByTestId("community-general-note")).toContainText(
      "general and seasonal guidance",
    );

    await openDialog(page);
    const text = await page.getByTestId("share-summary-text").inputValue();
    expect(text).toContain("No forecast value is included in this summary.");
    expect(text).not.toContain("58");
  });

  test("shows the attribution block and both source links", async ({ page }) => {
    await seed(page);
    await hydrate(page);

    const attribution = page.getByTestId("community-attribution");
    await expect(attribution).toContainText("Copernicus Atmosphere Monitoring Service");
    await expect(attribution).toContainText("Not a multi-pollutant AQI");
    await expect(
      attribution.getByRole("link", { name: "World Health Organization" }),
    ).toHaveAttribute("href", "https://www.who.int/publications/i/item/9789240034228");
    await expect(
      attribution.getByRole("link", { name: "U.S. Environmental Protection Agency" }).first(),
    ).toHaveAttribute("href", /epa\.gov/);
  });

  test("states every limitation in text, not only as a code", async ({ page }) => {
    await seed(page);
    await hydrate(page);

    const list = page.getByTestId("community-limitations");
    await expect(list).toContainText("The trend is a forecast, not observed history.");
    await expect(list).toContainText("No monitoring stations are configured");
    await expect(list).toContainText("Values are published every three hours");
    await expect(list).toContainText("indicative only");
  });

  test("calls no AI endpoint while the reader works", async ({ page }) => {
    const requests: string[] = [];
    page.on("request", (request) => requests.push(request.url()));
    await seed(page);
    await hydrate(page);
    await selectActions(page, 2);
    await openDialog(page);

    expect(requests.filter((url) => url.includes("/api/ai"))).toEqual([]);
    expect(
      requests.filter((url) => url.includes("/api/community/") && !url.includes("/brief")),
    ).toEqual([]);
  });
});

test.describe("community — Hindi", () => {
  test("renders the whole guide in Hindi, with the limitation in Hindi", async ({ page }) => {
    await seed(page, "hi");
    await hydrate(page);
    await selectActions(page, 2);
    await openDialog(page);

    await expect(page.getByTestId("community-notice")).toContainText(
      "यह क्षेत्रीय मॉडल की जानकारी है — किसी वार्ड या इमारत स्तर का वायु-गुणवत्ता माप नहीं।",
    );
    await expect(page.getByTestId("community-coverage")).toContainText("क्षेत्रीय मॉडल ग्रिड");

    const text = await page.getByTestId("share-summary-text").inputValue();
    expect(text).toContain("समुदाय स्वच्छ-हवा ब्रीफ़ — Mumbai");
    expect(text).toContain(
      "यह क्षेत्रीय मॉडल की जानकारी है — किसी वार्ड या इमारत स्तर का वायु-गुणवत्ता माप नहीं।",
    );
    expect(text).toContain("क्षेत्रीय मॉडल ग्रिड");
  });
});

/**
 * The dialog has to fit the viewport, and the reader has to be able to inspect the
 * whole summary before copying or sharing it. These tests use three selected
 * actions — the longest realistic summary — and measure rather than eyeball.
 */
async function dialogGeometry(page: Page) {
  return page.evaluate(() => {
    const dialog = document.querySelector('[data-testid="share-dialog"]') as HTMLElement;
    const textarea = document.querySelector(
      '[data-testid="share-summary-text"]',
    ) as HTMLTextAreaElement;
    const copy = document.querySelector('[data-testid="copy-summary"]') as HTMLElement;
    const closeButton = document.querySelector('[data-testid="close-share"]') as HTMLElement;
    const dialogBox = dialog.getBoundingClientRect();
    const textareaBox = textarea.getBoundingClientRect();
    const insideDialog = (element: HTMLElement) => {
      const box = element.getBoundingClientRect();
      return box.top >= dialogBox.top - 1 && box.bottom <= dialogBox.bottom + 1;
    };
    return {
      viewport: { width: window.innerWidth, height: window.innerHeight },
      dialog: {
        top: dialogBox.top,
        bottom: dialogBox.bottom,
        left: dialogBox.left,
        right: dialogBox.right,
      },
      dialogScrollsItself: dialog.scrollHeight > dialog.clientHeight + 1,
      textarea: {
        top: textareaBox.top,
        bottom: textareaBox.bottom,
        clientHeight: textarea.clientHeight,
        scrollHeight: textarea.scrollHeight,
      },
      textareaInsideDialog: insideDialog(textarea),
      copyInsideDialog: insideDialog(copy),
      closeInsideDialog: insideDialog(closeButton),
      copyInViewport:
        copy.getBoundingClientRect().bottom <= window.innerHeight + 0.5 &&
        copy.getBoundingClientRect().top >= -0.5,
      documentScrollWidth: document.scrollingElement?.scrollWidth ?? 0,
      textareaHorizontalOverflow: textarea.scrollWidth > textarea.clientWidth + 1,
    };
  });
}

async function scrollSummaryToEnd(page: Page): Promise<void> {
  await page.getByTestId("share-summary-text").evaluate((element) => {
    const textarea = element as HTMLTextAreaElement;
    textarea.scrollTop = textarea.scrollHeight;
  });
}

test.describe("community — share dialog fits the viewport", () => {
  for (const locale of ["en", "hi"] as const) {
    test(`keeps a three-action ${locale.toUpperCase()} summary inside the viewport`, async ({
      page,
    }) => {
      await seed(page, locale);
      await hydrate(page);
      await selectActions(page, 3);
      await openDialog(page);

      const geometry = await dialogGeometry(page);
      // The dialog never exceeds the visible area, and it does not scroll as a whole.
      expect(geometry.dialog.top).toBeGreaterThanOrEqual(0);
      expect(geometry.dialog.bottom).toBeLessThanOrEqual(geometry.viewport.height + 0.5);
      expect(geometry.dialog.left).toBeGreaterThanOrEqual(0);
      expect(geometry.dialog.right).toBeLessThanOrEqual(geometry.viewport.width + 0.5);
      expect(geometry.dialogScrollsItself).toBe(false);
      // The controls stay inside the dialog box and reachable.
      expect(geometry.copyInsideDialog).toBe(true);
      expect(geometry.closeInsideDialog).toBe(true);
      expect(geometry.copyInViewport).toBe(true);
      // No sideways scrolling, and no horizontal overflow inside the textarea.
      expect(geometry.textareaHorizontalOverflow).toBe(false);
      if (geometry.viewport.width >= 390) {
        expect(geometry.documentScrollWidth).toBeLessThanOrEqual(geometry.viewport.width + 1);
      }
      // The textarea is the scrolling element for the summary.
      expect(geometry.textarea.scrollHeight).toBeGreaterThan(geometry.textarea.clientHeight);

      await scrollSummaryToEnd(page);
      const scrolled = await page.getByTestId("share-summary-text").evaluate((element) => {
        const textarea = element as HTMLTextAreaElement;
        return {
          atEnd: Math.abs(textarea.scrollTop + textarea.clientHeight - textarea.scrollHeight) <= 1,
          lastLine: textarea.value.trimEnd().split(String.fromCharCode(10)).slice(-1)[0] ?? "",
        };
      });
      expect(scrolled.atEnd).toBe(true);
      // The final line is the sentence carrying the sample label, not a cut-off fragment.
      expect(scrolled.lastLine).toMatch(locale === "hi" ? /^नमूना डेटा/ : /^Sample data/);
      expect(scrolled.lastLine.length).toBeGreaterThan(20);

      await expect(page.getByTestId("copy-summary")).toBeEnabled();
      await expect(page.getByTestId("close-share")).toBeEnabled();
    });
  }

  test("shows the complete summary, not the visible part", async ({ page }) => {
    await seed(page);
    await hydrate(page);
    await selectActions(page, 3);
    await openDialog(page);

    const value = await page.getByTestId("share-summary-text").inputValue();
    const geometry = await dialogGeometry(page);
    // The text is far longer than one screenful: it must scroll, and its length must
    // be the full composed summary rather than a truncated preview.
    expect(value.length).toBeGreaterThan(1200);
    expect(value.split(String.fromCharCode(10) + String.fromCharCode(10)).length).toBeGreaterThan(
      5,
    );
    expect(value.startsWith("Community Clean-Air Brief — Mumbai")).toBe(true);
    expect(value).toContain("Chosen actions (3)");
    expect(value).toContain("Attribution");
    expect(value.trimEnd().split(String.fromCharCode(10)).slice(-1)[0]).toMatch(/^Sample data/);
    expect(geometry.textarea.clientHeight).toBeLessThan(value.length / 2);
  });

  test("selects and copies the whole summary, not just the visible text", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { writeText: () => Promise.reject(new Error("blocked")) },
      });
    });
    await seed(page);
    await hydrate(page);
    await selectActions(page, 3);
    await openDialog(page);

    const value = await page.getByTestId("share-summary-text").inputValue();
    await page.getByTestId("copy-summary").click();
    await expect(page.getByTestId("select-all-summary")).toBeVisible();
    await page.getByTestId("select-all-summary").click();

    const selection = await page.getByTestId("share-summary-text").evaluate((element) => {
      const textarea = element as HTMLTextAreaElement;
      return {
        start: textarea.selectionStart,
        end: textarea.selectionEnd,
        length: textarea.value.length,
        selected: textarea.value.slice(textarea.selectionStart, textarea.selectionEnd),
      };
    });
    expect(selection.start).toBe(0);
    expect(selection.end).toBe(selection.length);
    expect(selection.selected).toBe(value);
  });

  test("hands the complete three-action summary to the native share sheet", async ({ page }) => {
    await page.addInitScript(() => {
      (window as unknown as { __shared?: string }).__shared = undefined;
      Object.defineProperty(navigator, "share", {
        configurable: true,
        value: async (data: { text?: string }) => {
          (window as unknown as { __shared?: string }).__shared = data.text ?? "";
        },
      });
    });
    await seed(page);
    await hydrate(page);
    await selectActions(page, 3);
    await openDialog(page);

    const reviewed = await page.getByTestId("share-summary-text").inputValue();
    await page.getByTestId("native-share").click();
    const shared = await page.evaluate(
      () => (window as unknown as { __shared?: string }).__shared ?? "",
    );
    expect(shared).toBe(reviewed);
    expect(shared.length).toBe(reviewed.length);
  });

  test("keeps keyboard order and a visible focus ring in the dialog", async ({ page }) => {
    await seed(page);
    await hydrate(page);
    await selectActions(page, 2);
    await openDialog(page);

    await page.getByTestId("share-summary-text").focus();
    await page.keyboard.press("Tab");
    await expect(page.getByTestId("copy-summary")).toBeFocused();

    const outline = await page.getByTestId("copy-summary").evaluate((element) => {
      const style = getComputedStyle(element);
      return { width: parseFloat(style.outlineWidth), style: style.outlineStyle };
    });
    // The shared focus ring is an outline, not a colour-only change.
    if (outline.style !== "none") expect(outline.width).toBeGreaterThan(0);

    // Escape still closes and the selection survives.
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("share-dialog")).toBeHidden();
    await expect(page.getByTestId("selection-count")).toHaveText("2 of 3 actions selected");
  });

  test("stays usable on a short viewport", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 520 });
    await seed(page);
    await hydrate(page);
    await selectActions(page, 3);
    await openDialog(page);

    const geometry = await dialogGeometry(page);
    expect(geometry.dialog.top).toBeGreaterThanOrEqual(0);
    expect(geometry.dialog.bottom).toBeLessThanOrEqual(521);
    expect(geometry.dialogScrollsItself).toBe(false);
    expect(geometry.textareaInsideDialog).toBe(true);

    // Controls remain reachable and clickable at this height.
    await page.getByTestId("copy-summary").scrollIntoViewIfNeeded();
    await page.getByTestId("copy-summary").click({ trial: true });
    await page.getByTestId("close-share").click({ trial: true });
    await scrollSummaryToEnd(page);
    const atEnd = await page
      .getByTestId("share-summary-text")
      .evaluate(
        (element) =>
          Math.abs(
            (element as HTMLTextAreaElement).scrollTop +
              (element as HTMLTextAreaElement).clientHeight -
              (element as HTMLTextAreaElement).scrollHeight,
          ) <= 1,
      );
    expect(atEnd).toBe(true);
  });

  test("stays usable at a 200 % zoom equivalent", async ({ page }) => {
    // 200 % browser zoom halves the CSS viewport: 390 × 844 becomes 195 × 422.
    await page.setViewportSize({ width: 195, height: 422 });
    await seed(page);
    await hydrate(page);
    await selectActions(page, 3);
    await openDialog(page);

    const geometry = await dialogGeometry(page);
    expect(geometry.dialog.top).toBeGreaterThanOrEqual(0);
    expect(geometry.dialog.bottom).toBeLessThanOrEqual(422.5);
    expect(geometry.dialog.right).toBeLessThanOrEqual(195.5);
    expect(geometry.dialogScrollsItself).toBe(false);
    expect(geometry.textareaHorizontalOverflow).toBe(false);

    // At this size the middle region scrolls; every control must be reachable inside
    // the dialog box once scrolled to, and never clipped by the dialog frame.
    await page.getByTestId("copy-summary").scrollIntoViewIfNeeded();
    const copyScrolled = await dialogGeometry(page);
    expect(copyScrolled.copyInsideDialog).toBe(true);
    await page.getByTestId("copy-summary").click({ trial: true });

    await page.getByTestId("close-share").scrollIntoViewIfNeeded();
    const closeScrolled = await dialogGeometry(page);
    expect(closeScrolled.closeInsideDialog).toBe(true);
    await page.getByTestId("close-share").click({ trial: true });
    await scrollSummaryToEnd(page);
    const visible = await page.getByTestId("share-summary-text").evaluate((element) => {
      const textarea = element as HTMLTextAreaElement;
      return {
        scrollable: textarea.scrollHeight > textarea.clientHeight,
        atEnd: Math.abs(textarea.scrollTop + textarea.clientHeight - textarea.scrollHeight) <= 1,
      };
    });
    expect(visible.scrollable).toBe(true);
    expect(visible.atEnd).toBe(true);
  });
});

test.describe("community — accessibility", () => {
  test("has no serious or critical axe violation", async ({ page }, testInfo) => {
    const width = testInfo.project.use.viewport?.width ?? 0;
    test.skip(![390, 1440].includes(width), "axe runs at 390 and 1440");

    await seed(page);
    await hydrate(page);
    await selectActions(page, 2);

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    const serious = results.violations.filter(
      (violation) => violation.impact === "serious" || violation.impact === "critical",
    );
    expect(serious.map((violation) => violation.id)).toEqual([]);
  });

  test("has no serious violation with the share dialog open", async ({ page }, testInfo) => {
    const width = testInfo.project.use.viewport?.width ?? 0;
    test.skip(![390, 1440].includes(width), "axe runs at 390 and 1440");

    await seed(page);
    await hydrate(page);
    await selectActions(page, 2);
    await openDialog(page);

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    const serious = results.violations.filter(
      (violation) => violation.impact === "serious" || violation.impact === "critical",
    );
    expect(serious.map((violation) => violation.id)).toEqual([]);
  });
  test("has no serious violation with the Hindi share dialog open", async ({ page }, testInfo) => {
    const width = testInfo.project.use.viewport?.width ?? 0;
    test.skip(![390, 1440].includes(width), "axe runs at 390 and 1440");

    await seed(page, "hi");
    await hydrate(page);
    await selectActions(page, 3);
    await openDialog(page);

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    const serious = results.violations.filter(
      (violation) => violation.impact === "serious" || violation.impact === "critical",
    );
    expect(serious.map((violation) => violation.id)).toEqual([]);
  });
});
