import "@testing-library/jest-dom/vitest";

/**
 * Deterministic data source for the whole suite.
 *
 * The product defaults to the live Open-Meteo provider, but a test must never
 * depend on a network response: unit and integration suites pin `demo` here and
 * the provider suite stubs `fetch` explicitly. Nothing in this file affects a
 * production build.
 */
process.env.AIR_QUALITY_PROVIDER ??= "demo";
