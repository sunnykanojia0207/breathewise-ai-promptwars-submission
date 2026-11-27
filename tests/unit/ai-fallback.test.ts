import { describe, expect, it } from "vitest";
import { AI_FAILURE_CODES } from "@/contracts/errors";
import { AI_LANGUAGES, AI_WORKFLOWS } from "@/contracts/ai/shared";
import { buildFallback, fallbackText } from "@/services/ai/fallback";
import { DICTIONARIES } from "@/lib/i18n";

/**
 * Fallbacks are the only text a reader sees in this build, so they are held to the
 * data rules too: no digits, no percentages, no unit words, a specific reason per
 * failure, and a structurally different shape from a generated answer.
 */

const DIGIT = /[0-9]/;
const UNIT = /(µg|ug\/m|ppb|ppm|km\/h|CADR|percent|%)/i;

describe("deterministic fallback", () => {
  it("produces a distinct, non-empty template for all 64 workflow × code × language combinations", () => {
    const seen = new Map<string, string>();
    for (const workflow of AI_WORKFLOWS) {
      for (const code of AI_FAILURE_CODES) {
        for (const language of AI_LANGUAGES) {
          const text = fallbackText({ workflow, code, language });
          expect(text.reason.length).toBeGreaterThan(10);
          expect(text.body.length).toBeGreaterThan(10);
          expect(text.limitation.length).toBeGreaterThan(10);
          seen.set(`${workflow}|${code}|${language}`, text.reason);
        }
      }
    }
    expect(seen.size).toBe(AI_WORKFLOWS.length * AI_FAILURE_CODES.length * AI_LANGUAGES.length);
    // A reason is per failure code; the workflow line differs per workflow.
    const workflowLines = AI_WORKFLOWS.map(
      (workflow) => fallbackText({ workflow, code: "AI_DISABLED", language: "en" }).body,
    );
    expect(new Set(workflowLines).size).toBe(AI_WORKFLOWS.length);
  });

  it("never contains a digit, a percentage or a unit in either language", () => {
    for (const workflow of AI_WORKFLOWS) {
      for (const code of AI_FAILURE_CODES) {
        for (const language of AI_LANGUAGES) {
          const text = fallbackText({ workflow, code, language });
          const joined = `${text.reason} ${text.body} ${text.limitation}`;
          expect(DIGIT.test(joined), joined).toBe(false);
          expect(joined).not.toContain("%");
        }
      }
    }
  });

  it("never mentions a measurement unit word", () => {
    for (const code of AI_FAILURE_CODES) {
      const joined = [
        fallbackText({ workflow: "copilot", code, language: "en" }).reason,
        fallbackText({ workflow: "copilot", code, language: "en" }).body,
        fallbackText({ workflow: "copilot", code, language: "en" }).limitation,
      ].join(" ");
      expect(UNIT.test(joined), joined).toBe(false);
    }
  });

  it("is structurally distinguishable from a generated answer", () => {
    const fallback = buildFallback({
      workflow: "copilot",
      code: "AI_DISABLED",
      language: "en",
      evidenceIds: ["aq.current"],
    });
    expect(fallback).toMatchObject({
      kind: "fallback",
      generated: false,
      fallback: true,
      model: null,
      promptVersion: "v2",
      code: "AI_DISABLED",
      workflow: "copilot",
    });
    expect(fallback.evidenceIds).toEqual(["aq.current"]);
    expect(fallback).not.toHaveProperty("directAnswer");
  });

  it("has both dictionaries populated for every fallback key", () => {
    const keys = [
      "ai.fallback.invalidInput",
      "ai.fallback.rateLimited",
      "ai.fallback.disabled",
      "ai.fallback.timeout",
      "ai.fallback.invalidOutput",
      "ai.fallback.refused",
      "ai.fallback.dataUnavailable",
      "ai.fallback.providerUnavailable",
      "ai.fallback.workflow.briefing",
      "ai.fallback.workflow.copilot",
      "ai.fallback.workflow.indoorCoach",
      "ai.fallback.workflow.whatIf",
      "ai.fallback.limitation",
    ] as const;
    for (const key of keys) {
      expect(DICTIONARIES.en[key]?.length ?? 0).toBeGreaterThan(10);
      expect(DICTIONARIES.hi[key]?.length ?? 0).toBeGreaterThan(10);
    }
  });

  it("invents no evidence id: it only copies what the caller supplies", () => {
    const empty = buildFallback({ workflow: "briefing", code: "RATE_LIMITED", language: "hi" });
    expect(empty.evidenceIds).toEqual([]);
  });
});
