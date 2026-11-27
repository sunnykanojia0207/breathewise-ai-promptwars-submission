import { test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import path from "node:path";

/**
 * Visual evidence at the five required sizes. Written under `.cache/screenshots`
 * so no build artefact ever lands on the system drive.
 */
const TARGETS = [
  { name: "360x800", width: 360, height: 800 },
  { name: "390x844", width: 390, height: 844 },
  { name: "768x1024", width: 768, height: 1024 },
  { name: "1366x768", width: 1366, height: 768 },
  { name: "1440x900", width: 1440, height: 900 },
];

const OUT = path.join(process.cwd(), ".cache", "screenshots");

/**
 * Windows occasionally reports `UNKNOWN: unknown error, open …png` when the virus
 * scanner or a previous project's worker still holds the file. Retrying the write
 * is the correct fix: the image content is deterministic, the lock is not.
 */
async function shoot(page: Page, name: string, options: { fullPage: boolean }) {
  const target = path.join(OUT, name);
  for (let attempt = 1; ; attempt += 1) {
    try {
      await page.screenshot({ path: target, ...options });
      return;
    } catch (error) {
      if (attempt >= 3) throw error;
      await page.waitForTimeout(300);
    }
  }
}

// Serial: two workers hitting a cold dev server raced on first compile, which made
// `networkidle` flaky. Screenshot capture is cheap; determinism is worth more.
test.describe.configure({ mode: "serial" });

test.describe("screenshots", () => {
  for (const target of TARGETS) {
    test(`shell at ${target.name}`, async ({ page }) => {
      await mkdir(OUT, { recursive: true });
      await page.setViewportSize({ width: target.width, height: target.height });
      await page.goto("/");
      await page.waitForLoadState("load");
      await page.waitForTimeout(150);
      await shoot(page, `today-${target.name}.png`, { fullPage: false });

      await page.goto("/methodology");
      await page.waitForLoadState("load");
      await page.waitForTimeout(150);
      await shoot(page, `methodology-${target.name}.png`, { fullPage: true });

      await page.goto("/copilot?scope=journeys");
      await page.waitForLoadState("load");
      await page.waitForTimeout(150);
      await shoot(page, `copilot-${target.name}.png`, { fullPage: false });
    });
  }
});
