/**
 * The verified route inventory (Phase 3.10).
 *
 * Kept as one list so the header test, the a11y matrix and the readiness report cannot
 * drift from each other. `tests/unit/route-inventory.test.ts` compares this list with
 * `.next/app-path-routes-manifest.json`, so a new route fails the suite until it is
 * added here — and therefore until its headers are asserted too.
 */

/** Eight product pages a reader can open. */
export const PRODUCT_PAGES = [
  "/",
  "/indoors",
  "/journeys",
  "/community",
  "/copilot",
  "/settings",
  "/methodology",
  "/onboarding",
] as const;

/** Nine API routes. */
export const API_ROUTES = [
  "/api/air-quality",
  "/api/community/brief",
  "/api/health",
  "/api/health/ready",
  "/api/journey/compare",
  "/api/ai/briefing",
  "/api/ai/copilot",
  "/api/ai/indoor-coach",
  "/api/ai/what-if",
] as const;

/** Framework routes Next owns; they are served with the same header set. */
export const FRAMEWORK_ROUTES = ["/_not-found", "/_global-error"] as const;

/** `GET` routes that must answer with `cache-control: no-store`. */
export const NO_STORE_GET_ROUTES = ["/api/air-quality", "/api/community/brief"] as const;

/**
 * `POST`-only routes. `no-store` is set by the handler, so it is asserted on a handled
 * response (`{}` → 400) rather than on Next's own 405, which the handler never sees.
 */
export const NO_STORE_POST_ROUTES = [
  "/api/journey/compare",
  "/api/ai/briefing",
  "/api/ai/copilot",
  "/api/ai/indoor-coach",
  "/api/ai/what-if",
] as const;

export const ALL_ROUTES = [...PRODUCT_PAGES, ...API_ROUTES] as const;
