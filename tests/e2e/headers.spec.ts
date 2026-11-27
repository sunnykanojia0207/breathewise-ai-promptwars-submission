import { expect, test, type Page } from "@playwright/test";
import { ALL_ROUTES, NO_STORE_GET_ROUTES, NO_STORE_POST_ROUTES, PRODUCT_PAGES } from "./routes";

/**
 * Security headers on the real responses (Phase 3.10, SECURITY.md §7).
 *
 * Two environments, stated rather than blurred:
 *
 *  - **development** (`next dev`, plain HTTP): the six headers are present, and **HSTS
 *    is legitimately absent** — asserting it there would be a false claim about a
 *    server that is not HTTPS.
 *  - **production** (`next start`, `PRODUCTION_SERVER=1`): HSTS is present, and the CSP
 *    must be the strict one (`script-src 'self'`), not the dev variant.
 *
 * Nothing here weakens the CSP: the test reads what the app sends.
 */

const PORT = Number(process.env.PLAYWRIGHT_PORT ?? 3201);
const BASE = process.env.PLAYWRIGHT_BASE_URL ?? `http://127.0.0.1:${PORT}`;
const PRODUCTION = process.env.PRODUCTION_SERVER === "1";

const REQUIRED_HEADERS = [
  "content-security-policy",
  "x-content-type-options",
  "referrer-policy",
  "x-frame-options",
  "cross-origin-opener-policy",
  "permissions-policy",
] as const;

async function headersOf(page: Page, route: string): Promise<Headers> {
  const response = await page.request.get(`${BASE}${route}`, { failOnStatusCode: false });
  return response.headers();
}

test.describe("security headers — every declared route", () => {
  for (const route of ALL_ROUTES) {
    test(`${route} carries the header set`, async ({ page }) => {
      const headers = await headersOf(page, route);
      for (const name of REQUIRED_HEADERS) {
        expect(headers[name], `${route} ${name}`).toBeTruthy();
      }
      expect(headers["x-powered-by"]).toBeUndefined();
      expect(headers["x-content-type-options"]).toBe("nosniff");
      expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
      expect(headers["x-frame-options"]).toBe("DENY");
      expect(headers["cross-origin-opener-policy"]).toBe("same-origin");
      expect(headers["permissions-policy"]).toBe("geolocation=(), camera=(), microphone=()");
    });
  }

  test("HSTS matches the serving environment, and is never claimed without HTTPS", async ({
    page,
  }) => {
    const headers = await headersOf(page, "/");
    if (PRODUCTION) {
      expect(headers["strict-transport-security"]).toBe(
        "max-age=63072000; includeSubDomains; preload",
      );
    } else {
      // Development is plain HTTP: the header must be absent rather than aspirational.
      expect(headers["strict-transport-security"]).toBeUndefined();
    }
  });

  test("CSP is strict in production and dev-only relaxations stay in dev", async ({ page }) => {
    const csp = (await headersOf(page, "/"))["content-security-policy"] ?? "";
    for (const directive of [
      "default-src 'self'",
      "base-uri 'none'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      "object-src 'none'",
      "connect-src 'self'",
      "img-src 'self' data:",
      "font-src 'self'",
    ]) {
      expect(csp, directive).toContain(directive);
    }
    if (PRODUCTION) {
      expect(csp).toContain("script-src 'self'");
      expect(csp).not.toContain("unsafe-eval");
      expect(csp).not.toContain("script-src 'self' 'unsafe-inline'");
    } else {
      expect(csp).toContain("unsafe-eval");
    }
  });

  test("GET data routes are no-store", async ({ page }) => {
    for (const route of NO_STORE_GET_ROUTES) {
      const headers = await headersOf(page, route);
      expect(headers["cache-control"], route).toBe("no-store");
    }
  });

  test("POST routes set no-store on their own handled responses", async ({ page }) => {
    for (const route of NO_STORE_POST_ROUTES) {
      const response = await page.request.post(`${BASE}${route}`, {
        data: {},
        failOnStatusCode: false,
      });
      // An empty body is a rejection, not a crash: the handler answers, and it says
      // not to store the answer.
      expect(response.status(), route).toBe(400);
      expect(response.headers()["cache-control"], route).toBe("no-store");
    }
  });
});

test.describe("CSP violations", () => {
  test("no violation fires while the product pages load and interact", async ({ page }) => {
    test.setTimeout(120_000);
    await page.addInitScript(() => {
      (window as unknown as { __csp: string[] }).__csp = [];
      document.addEventListener("securitypolicyviolation", (event) => {
        (window as unknown as { __csp: string[] }).__csp.push(
          `${event.violatedDirective} ${event.blockedURI}`,
        );
      });
    });

    for (const route of PRODUCT_PAGES) {
      await page.goto(route);
      await page.waitForFunction(() => document.documentElement.dataset.hydrated === "true", null, {
        timeout: 60_000,
      });
      await page.waitForTimeout(120);
    }

    // One real interaction on a page with a form and an inline SVG chart.
    await page.goto("/journeys");
    await page.waitForFunction(() => document.documentElement.dataset.hydrated === "true", null, {
      timeout: 60_000,
    });
    await page.getByTestId("journey-prefill").click();
    await page.getByTestId("journey-submit").click();
    await expect(page.getByTestId("journey-results")).toHaveAttribute("data-state", "ready");

    const violations = await page.evaluate(() => (window as unknown as { __csp: string[] }).__csp);
    expect(violations).toEqual([]);
  });
});
