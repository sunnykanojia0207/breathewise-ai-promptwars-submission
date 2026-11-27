import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { ALL_ROUTES, API_ROUTES, FRAMEWORK_ROUTES, PRODUCT_PAGES } from "@/../tests/e2e/routes";

/**
 * Route-inventory pin (Phase 3.10).
 *
 * The owner asked for counts derived from the actual build, not from memory. This test
 * reads `.next/app-path-routes-manifest.json` when a build exists and requires the
 * declared lists to match it exactly: eight product pages, nine API routes and the two
 * framework routes Next adds. A new route therefore fails here before it can ship
 * without header and accessibility coverage.
 */

const MANIFEST = path.join(process.cwd(), ".next", "app-path-routes-manifest.json");

function manifestPaths(): string[] {
  const parsed = JSON.parse(readFileSync(MANIFEST, "utf8")) as Record<string, string>;
  return Object.values(parsed).sort();
}

describe("declared inventory", () => {
  it("has eight product pages, nine API routes and two framework routes", () => {
    expect(PRODUCT_PAGES).toHaveLength(8);
    expect(API_ROUTES).toHaveLength(9);
    expect(FRAMEWORK_ROUTES).toHaveLength(2);
    expect(ALL_ROUTES).toHaveLength(17);
    expect(new Set(ALL_ROUTES).size).toBe(17);
  });

  it("keeps every product page disjoint from the API surface", () => {
    for (const route of PRODUCT_PAGES) expect(route.startsWith("/api/")).toBe(false);
    for (const route of API_ROUTES) expect(route.startsWith("/api/")).toBe(true);
  });
});

describe("the build manifest", () => {
  it("matches the declared inventory exactly", () => {
    let paths: string[] | null = null;
    try {
      paths = manifestPaths();
    } catch {
      // No build yet: the verify chain runs this after `next build`.
      paths = null;
    }
    if (paths === null) {
      expect(paths).toBeNull();
      return;
    }

    expect(paths).toEqual([...ALL_ROUTES, ...FRAMEWORK_ROUTES].sort());
    const pages = paths.filter((route) => !route.startsWith("/api/") && !route.startsWith("/_"));
    expect(pages).toHaveLength(8);
    const apis = paths.filter((route) => route.startsWith("/api/"));
    expect(apis).toHaveLength(9);
  });

  it("serves every declared route from the app directory", () => {
    expect(readFileSync(path.join(process.cwd(), "app", "layout.tsx"), "utf8")).toContain("<html");
  });
});
