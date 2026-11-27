import { describe, expect, it } from "vitest";
import {
  AI_FAILURE_CODES,
  AI_FAILURE_META,
  GUARD_FAILURES,
  GUARD_TO_FAILURE,
  buildProblem,
  isFailureError,
} from "@/contracts/errors";
import {
  briefingAnswerSchema,
  briefingAnswerJsonSchema,
  briefingParityFixture,
} from "@/contracts/ai/briefing";
import {
  copilotResponseSchema,
  copilotResponseJsonSchema,
  copilotParityFixture,
} from "@/contracts/ai/copilot";
import {
  indoorCoachAnswerSchema,
  indoorCoachAnswerJsonSchema,
  indoorCoachParityFixture,
} from "@/contracts/ai/indoor-coach";
import {
  whatIfAnswerSchema,
  whatIfAnswerJsonSchema,
  whatIfParityFixture,
} from "@/contracts/ai/what-if";
import {
  aiMetaJsonSchema,
  aiMetaSchema,
  refusalJsonSchema,
  refusalSchema,
  sharedParityFixture,
} from "@/contracts/ai/shared";
import { fallbackText } from "@/services/ai/fallback";
import { validate } from "../ai/json-schema-lite";

import type { ZodType } from "zod";

/**
 * Contract parity (Phase 3.4).
 *
 * The Zod schema is what the server runs; the JSON-Schema mirror is the document a
 * reviewer reads. Each fixture is validated against both and the verdicts must
 * match for every accept and every reject case — so neither copy can drift.
 */
function assertParity(
  schema: ZodType,
  jsonSchema: unknown,
  fixture: { accept: readonly unknown[]; reject: readonly unknown[] },
  label: string,
) {
  for (const value of fixture.accept) {
    expect(schema.safeParse(value).success, `${label} accept zod`).toBe(true);
    expect(validate(jsonSchema, value), `${label} accept mirror`).toEqual([]);
  }
  for (const value of fixture.reject) {
    expect(schema.safeParse(value).success, `${label} reject zod`).toBe(false);
    expect(validate(jsonSchema, value).length > 0, `${label} reject mirror`).toBe(true);
  }
}

describe("AI answer contracts — Zod and JSON-Schema mirrors agree", () => {
  it("shared refusal", () =>
    assertParity(refusalSchema, refusalJsonSchema, sharedParityFixture.refusal, "refusal"));
  it("shared meta", () =>
    assertParity(aiMetaSchema, aiMetaJsonSchema, sharedParityFixture.meta, "meta"));
  it("briefing", () =>
    assertParity(
      briefingAnswerSchema,
      briefingAnswerJsonSchema,
      briefingParityFixture,
      "briefing",
    ));
  it("copilot", () =>
    assertParity(
      copilotResponseSchema,
      copilotResponseJsonSchema,
      copilotParityFixture,
      "copilot",
    ));
  it("indoor coach", () =>
    assertParity(
      indoorCoachAnswerSchema,
      indoorCoachAnswerJsonSchema,
      indoorCoachParityFixture,
      "indoor",
    ));
  it("what-if", () =>
    assertParity(whatIfAnswerSchema, whatIfAnswerJsonSchema, whatIfParityFixture, "what-if"));

  it("rejects an unknown field on every answer shape", () => {
    const cases = [
      [briefingAnswerSchema, { ...(briefingParityFixture.accept[0] as object), rank: 1 }],
      [copilotResponseSchema, { ...(copilotParityFixture.accept[0] as object), score: 1 }],
      [indoorCoachAnswerSchema, { ...(indoorCoachParityFixture.accept[0] as object), cadence: 1 }],
      [whatIfAnswerSchema, { ...(whatIfParityFixture.accept[0] as object), winner: "a" }],
    ] as const;
    for (const [schema, value] of cases) expect(schema.safeParse(value).success).toBe(false);
  });

  it("has no field anywhere that could carry a merged score, ranking or measurement", () => {
    const forbidden = [
      "score",
      "rank",
      "ranking",
      "best",
      "winner",
      "percent",
      "saving",
      "safe",
      "measurement",
      "effect",
    ];
    const mirrors = [
      briefingAnswerJsonSchema,
      copilotResponseJsonSchema,
      indoorCoachAnswerJsonSchema,
      whatIfAnswerJsonSchema,
    ];
    const keys = new Set<string>();
    const walk = (node: unknown): void => {
      if (node === null || typeof node !== "object") return;
      if (Array.isArray(node)) return node.forEach(walk);
      const record = node as Record<string, unknown>;
      for (const [key, value] of Object.entries(record)) {
        if (key === "properties" && value && typeof value === "object") {
          for (const name of Object.keys(value as Record<string, unknown>)) keys.add(name);
        }
        walk(value);
      }
    };
    mirrors.forEach(walk);
    expect([...keys].sort()).toEqual(
      [
        "actions",
        "caveat",
        "directAnswer",
        "dimension",
        "evidenceIds",
        "headline",
        "limitation",
        "meaning",
        "opening",
        "priorityOrder",
        "reason",
        "redirects",
        "refusal",
        "ruleId",
        "sentence",
        "steps",
        "summary",
        "tradeoffs",
        "why",
      ].sort(),
    );
    for (const name of keys) {
      expect(
        forbidden.some((word) => name.toLowerCase().includes(word)),
        name,
      ).toBe(false);
    }
  });
});

describe("AI failure contract", () => {
  it("gives every failure code one status, one retryability and a fallback", () => {
    for (const code of AI_FAILURE_CODES) {
      const meta = AI_FAILURE_META[code];
      expect(meta.status).toBeTypeOf("number");
      expect(meta.retryable).toBeTypeOf("boolean");
      expect(typeof isFailureError(code)).toBe("boolean");
      const text = fallbackText({ workflow: "copilot", code, language: "en" });
      expect(text.reason.length).toBeGreaterThan(10);
      expect(text.body.length).toBeGreaterThan(10);
    }
  });

  it("treats refusals and the disabled state as non-errors with HTTP 200", () => {
    expect(AI_FAILURE_META.AI_REFUSED).toEqual({ status: 200, retryable: false, isError: false });
    expect(AI_FAILURE_META.AI_DISABLED).toEqual({ status: 200, retryable: false, isError: false });
    expect(isFailureError("RATE_LIMITED")).toBe(true);
    expect(isFailureError("AI_REFUSED")).toBe(false);
  });

  it("maps every guard failure to the invalid-output fallback", () => {
    for (const failure of GUARD_FAILURES) {
      expect(GUARD_TO_FAILURE[failure]).toBe("AI_INVALID_OUTPUT");
    }
  });

  it("builds a problem body with the shared envelope", () => {
    const body = buildProblem("RATE_LIMITED", "Too many");
    expect(body).toMatchObject({
      type: "about:blank",
      status: 429,
      code: "RATE_LIMITED",
      retryable: true,
    });
    expect(JSON.stringify(body)).not.toContain("prompt");
  });
});
