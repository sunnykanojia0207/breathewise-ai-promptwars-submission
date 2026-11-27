import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Boundary gates (OD-3.1). These are static checks, not unit tests of behaviour:
 * they fail if a second module starts importing the SDK, if a route constructs a
 * client, or if a request can influence the enabled flag.
 */

const ROOT = process.cwd();

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (/\.(ts|tsx)$/.test(entry)) out.push(path);
  }
  return out;
}

const SOURCE_FILES = [...walk("src"), ...walk("app"), ...walk("scripts")];
const ROUTE_FILES = walk("app/api");

function read(path: string): string {
  return readFileSync(path, "utf8");
}

function id(path: string): string {
  return relative(ROOT, path).replace(/\\/g, "/");
}

/** Comments may *mention* the flag; only code that reads it counts. */
function stripComments(source: string): string {
  const withoutBlocks = source.replace(/\/\*[\s\S]*?\*\//g, " ");
  return withoutBlocks
    .split("\n")
    .filter((line) => !line.trim().startsWith("//"))
    .join("\n");
}

describe("@google/genai boundary", () => {
  it("is imported by exactly one module", () => {
    const importers = SOURCE_FILES.filter((path) =>
      read(path).includes('from "@google/genai"'),
    ).map(id);
    expect(importers).toEqual(["src/services/ai/client.ts"]);
  });

  it("never appears in a route, a component or an eval script", () => {
    const forbidden = [...walk("app"), ...walk("src/components"), ...walk("scripts")];
    for (const path of forbidden) expect(read(path), id(path)).not.toContain("@google/genai");
    for (const path of ["messages/en.json", "messages/hi.json"]) {
      expect(read(path), path).not.toContain("@google/genai");
    }
  });

  it("is never constructed inside a route handler", () => {
    for (const path of ROUTE_FILES) {
      expect(read(path), id(path)).not.toContain("new GoogleGenAI");
      expect(read(path), id(path)).not.toContain("generateContent");
    }
  });

  it("is not mentioned in any feature component", () => {
    for (const path of walk("src/features"))
      expect(read(path), id(path)).not.toContain("GoogleGenAI");
  });
});

describe("feature-flag boundary", () => {
  it("reads AI_ENABLED only on the server: the validated environment and its client", () => {
    const readers = SOURCE_FILES.filter((path) =>
      stripComments(read(path)).includes("AI_ENABLED"),
    ).map(id);
    // Phase 3.5 removed the settings page from this list: the trust surfaces ask
    // `/api/health/ready` instead of reading the flag, so no rendered file can
    // know the answer before the server does.
    expect(readers.sort()).toEqual(["src/lib/env.ts", "src/services/ai/client.ts"]);
  });

  it("keeps every UI file away from the flag", () => {
    const ui = [...walk("src/features"), ...walk("src/components"), ...walk("app/(app)")];
    expect(ui.length).toBeGreaterThan(20);
    for (const path of ui) {
      expect(stripComments(read(path)), id(path)).not.toContain("AI_ENABLED");
    }
  });

  it("keeps client components away from process.env entirely", () => {
    // `app/(app)/*` pages are server components and legitimately read
    // NODE_ENV for the dev-only scenario hooks (R-9). Components are client
    // code and must not reach for the environment at all.
    const client = [...walk("src/features"), ...walk("src/components")];
    for (const path of client) {
      expect(stripComments(read(path)), id(path)).not.toContain("process.env");
    }
  });

  it("asks the readiness probe for the narrator state, once per page", () => {
    const status = read("src/features/ai/ai-status.ts");
    expect(status).toContain("/api/health/ready");
    expect(status).toContain("checks.ai");
    const consumers = walk("src/features/ai").filter((path) => read(path).includes("useAiStatus"));
    expect(consumers.length).toBeGreaterThan(0);
  });

  it("does not read AI_ENABLED from a request body, query or header", () => {
    for (const path of ROUTE_FILES) {
      const source = read(path);
      expect(source, id(path)).not.toMatch(/searchParams[\s\S]{0,40}AI_ENABLED/);
      expect(source, id(path)).not.toMatch(/headers[\s\S]{0,40}AI_ENABLED/);
      expect(source, id(path)).not.toMatch(/body[\s\S]{0,40}AI_ENABLED/);
    }
  });

  it("ships exactly four AI routes, and all are fallback-only in this build", () => {
    // Phase 3.4 shipped the Copilot foundation; Phase 3.6 adds the Daily Briefing,
    // Phase 3.8 the Indoor Coach and Phase 3.9 the What-if Planner. All four go through
    // `answerWithAi`, which returns the deterministic fallback while `AI_ENABLED=false`,
    // and none of them can construct a client of its own.
    const routes = ROUTE_FILES.map(id).filter((path) => path.includes("/api/ai/"));
    expect(routes.sort()).toEqual([
      "app/api/ai/briefing/route.ts",
      "app/api/ai/copilot/route.ts",
      "app/api/ai/indoor-coach/route.ts",
      "app/api/ai/what-if/route.ts",
    ]);
    for (const path of routes) {
      const source = read(path);
      // Each route goes through the shared pipeline: either directly or via its
      // workflow service, which calls `answerWithAi`.
      expect(source, path).toMatch(
        /answerWithAi|requestBriefing|requestCopilot|requestIndoorCoach|requestWhatIf/,
      );
      expect(source, path).not.toContain("new GoogleGenAI");
      expect(source, path).not.toContain("generateContent");
      expect(source, path).toContain('"no-store"');
    }
    expect(read("app/api/ai/copilot/route.ts")).toContain("requestCopilot");
  });
});
