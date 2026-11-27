import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * A guard on the product, not on one file: `/community` is a brief, not a social
 * network. This test walks `app/api` and fails if anyone adds a posting, commenting,
 * reacting, reporting, ranking, profile or submission endpoint — the exclusions in
 * docs/PHASE_3_PLAN.md §8 made mechanical.
 */

const API_ROOT = path.join(process.cwd(), "app", "api");

function routeFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) return routeFiles(full);
    return entry === "route.ts" ? [full] : [];
  });
}

function routePath(file: string): string {
  const relative = path.relative(path.join(process.cwd(), "app"), path.dirname(file));
  return `/${relative.split(path.sep).join("/")}`;
}

const ROUTES = routeFiles(API_ROOT).map((file) => ({
  file,
  path: routePath(file),
  source: readFileSync(file, "utf8"),
}));

const FORBIDDEN = [
  "posts",
  "post",
  "comments",
  "comment",
  "likes",
  "like",
  "reactions",
  "reaction",
  "reports",
  "report",
  "rankings",
  "ranking",
  "leaderboard",
  "profiles",
  "profile",
  "submissions",
  "submit",
  "feed",
  "uploads",
  "upload",
  "flags",
];

describe("community route inventory", () => {
  it("exposes exactly one community endpoint", () => {
    const community = ROUTES.filter((route) => route.path.startsWith("/api/community"));
    expect(community.map((route) => route.path)).toEqual(["/api/community/brief"]);
  });

  it("has no submission, reporting, reaction or profile endpoint anywhere", () => {
    for (const route of ROUTES) {
      const segments = route.path.split("/").filter(Boolean);
      for (const segment of segments) {
        expect(FORBIDDEN, `${route.path} contains "${segment}"`).not.toContain(segment);
      }
    }
  });

  it("accepts no request body on the community route", () => {
    const community = ROUTES.find((route) => route.path === "/api/community/brief");
    expect(community).toBeDefined();
    const source = community!.source;
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      expect(source).not.toContain(`export async function ${method}`);
    }
    expect(source).not.toContain("request.json(");
    expect(source).not.toContain("formData(");
    expect(source).toContain("export async function GET");
  });

  it("ships only fallback-only AI routes, with no generation path", () => {
    // Phase 3.4 added the Copilot foundation and Phase 3.6 the Daily Briefing. Both
    // return the deterministic fallback with `generated:false` while AI is disabled,
    // and neither can reach a model: no client is constructed and no content is
    // generated inside a route handler.
    const ai = ROUTES.filter((route) => /^\/api\/ai(\/|$)/.test(route.path));
    expect(ai.map((route) => route.path).sort()).toEqual([
      "/api/ai/briefing",
      "/api/ai/copilot",
      "/api/ai/indoor-coach",
      "/api/ai/what-if",
    ]);
    for (const route of ai) {
      expect(route.source).not.toContain("new GoogleGenAI");
      expect(route.source).not.toContain("generateContent");
      expect(route.source).toMatch(
        /answerWithAi|requestBriefing|requestCopilot|requestIndoorCoach|requestWhatIf/,
      );
    }
  });

  it("has no map, geocoder or location-picker endpoint", () => {
    for (const route of ROUTES) {
      expect(route.path).not.toMatch(/map|geo|location|ward|station/);
    }
  });
});
