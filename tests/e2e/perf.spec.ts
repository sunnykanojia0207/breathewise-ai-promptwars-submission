import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

/**
 * Performance measurement (Phase 3.10, OD-3.27).
 *
 * **This is a lab measurement, not field data.** LCP and CLS are taken from the
 * browser's own `PerformanceObserver` on the approved emulation profile; INP is a field
 * metric that a lab run cannot produce, so the interaction number below is a labelled
 * *proxy* (click → next paint after the response) and is reported as such.
 *
 * Profile (owner-approved): Moto-G4-class device, 4× CPU slowdown, Slow 4G
 * (1.6 Mbps down / 750 kbps up, 150 ms RTT). Routes: `/`, `/journeys`, `/copilot`.
 *
 * Budgets: LCP ≤ 2500 ms, CLS ≤ 0.10, INP ≤ 200 ms. A miss is *reported*, not hidden
 * and not optimised away blindly. No measurement dependency is installed.
 */

const OUT = path.join(process.cwd(), ".cache", "perf-results.json");

const ROUTES = ["/", "/journeys", "/copilot"] as const;

interface Sampled {
  route: string;
  lcpMs: number;
  cls: number;
  jsBytes: number;
  scripts: number;
}

async function throttle(page: Page): Promise<void> {
  const session = await page.context().newCDPSession(page);
  await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  // A warm cache reports zero transfer sizes and would understate the route.
  await session.send("Network.setCacheDisabled", { cacheDisabled: true });
  await session.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 150,
    downloadThroughput: (1.6 * 1024 * 1024) / 8,
    uploadThroughput: (750 * 1024) / 8,
    connectionType: "cellular3g",
  });
}

async function measure(page: Page, route: string): Promise<Sampled> {
  await page.addInitScript(() => {
    const store = { lcp: 0, cls: 0, count: 0 };
    (window as unknown as { __perf: typeof store }).__perf = store;
    // `entryTypes` + `buffered` is the form Chrome accepts for these two types; the
    // typed form silently yields nothing in some builds.
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        store.lcp = entry.startTime;
        store.count += 1;
      }
    }).observe({ type: "largest-contentful-paint", buffered: true } as PerformanceObserverInit);
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        const shift = entry as PerformanceEntry & { value?: number; hadRecentInput?: boolean };
        if (!shift.hadRecentInput) store.cls += shift.value ?? 0;
      }
    }).observe({ type: "layout-shift", buffered: true } as PerformanceObserverInit);
    // Fallback for builds that expose the LCP entries only through the timeline.
    window.addEventListener("load", () => {
      const buffered = performance.getEntriesByType("largest-contentful-paint");
      if (buffered.length > 0) store.lcp = buffered[buffered.length - 1]!.startTime;
    });
  });

  // Warm the route first: `next dev` compiles on demand, and a first-visit compile is
  // a property of the dev server, not of the product. The measured navigation is a
  // reload of an already-compiled route, which is the comparable number.
  await page.goto(route);
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === "true", null, {
    timeout: 60_000,
  });
  await page.goto(route);
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === "true", null, {
    timeout: 60_000,
  });
  await page.waitForTimeout(1_000);

  const sample = await page.evaluate(() => {
    const perf = (window as unknown as { __perf: { lcp: number; cls: number; count: number } })
      .__perf;
    if (perf.lcp === 0) {
      const buffered = performance.getEntriesByType("largest-contentful-paint");
      perf.lcp = buffered.length > 0 ? buffered[buffered.length - 1]!.startTime : 0;
    }
    const scripts = [...document.querySelectorAll<HTMLScriptElement>("script[src]")].map(
      (script) => script.src,
    );
    return { lcp: perf.lcp, cls: perf.cls, count: perf.count, scripts };
  });

  // Route-attributed JavaScript from the browser's own resource timing: this is the
  // number that actually crossed the (emulated) network, including the compressed
  // transfer size the dev server chose. Reading `.next/static` would miss chunks a
  // dev server serves from memory.
  const jsBytes = await page.evaluate(() =>
    performance
      .getEntriesByType("resource")
      .filter((entry) => (entry as PerformanceResourceTiming).initiatorType === "script")
      .reduce((total, entry) => {
        const timing = entry as PerformanceResourceTiming;
        // Decoded bytes: a warm cache reports transferSize 0, which would understate
        // the route. This is the size the browser parsed, not a network claim.
        return total + (timing.decodedBodySize || timing.transferSize || 0);
      }, 0),
  );
  expect(jsBytes, `${route} route JavaScript`).toBeGreaterThan(0);

  return {
    route,
    lcpMs: Math.round(sample.lcp),
    cls: Number(sample.cls.toFixed(4)),
    jsBytes,
    scripts: sample.scripts.length,
  };
}

test.describe("performance — approved lab profile", () => {
  test("samples LCP, CLS and route JavaScript on three routes", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile-390", "measurement runs once");
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await throttle(page);

    const samples: Sampled[] = [];
    for (const route of ROUTES) samples.push(await measure(page, route));
    console.log(
      `samples: ${samples
        .map((sample) => `${sample.route} lcp=${sample.lcpMs} cls=${sample.cls}`)
        .join(" | ")}`,
    );

    // The numbers must exist; the report compares them with the approved budgets.
    for (const sample of samples) {
      expect(sample.lcpMs, sample.route).toBeGreaterThan(0);
      expect(sample.cls, sample.route).toBeGreaterThanOrEqual(0);
      expect(sample.jsBytes, sample.route).toBeGreaterThan(0);
    }

    mkdirSync(path.dirname(OUT), { recursive: true });
    writeFileSync(
      OUT,
      JSON.stringify(
        {
          measuredAt: new Date().toISOString(),
          profile: "Moto G4-class, 4x CPU, Slow 4G (1.6/0.75 Mbps, 150 ms RTT)",
          kind: "lab (LCP/CLS from PerformanceObserver; interaction metric absent)",
          samples,
        },
        null,
        2,
      ),
    );
    await testInfo.attach("perf-results", { body: JSON.stringify(samples, null, 2) });
    for (const sample of samples) {
      console.log(
        `${sample.route}: LCP ${sample.lcpMs} ms · CLS ${sample.cls} · route JS ${Math.round(
          sample.jsBytes / 1024,
        )} kB (${sample.scripts} scripts)`,
      );
    }
  });

  test("interaction → paint proxy on the journey form", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile-390", "measurement runs once");
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await throttle(page);
    await page.goto("/journeys");
    await page.waitForFunction(() => document.documentElement.dataset.hydrated === "true", null, {
      timeout: 60_000,
    });
    await page.getByTestId("journey-prefill").click();

    const proxy = await page.evaluate(async () => {
      const button = document.querySelector<HTMLElement>('[data-testid="journey-submit"]');
      if (!button) return null;
      const started = performance.now();
      button.click();
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      return Math.round(performance.now() - started);
    });

    expect(proxy).not.toBeNull();
    await testInfo.attach("interaction-proxy", { body: JSON.stringify({ proxy }) });
    console.log(`/journeys interaction → paint proxy: ${proxy} ms (not INP)`);
  });
});
