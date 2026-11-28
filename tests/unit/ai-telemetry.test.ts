import { afterEach, describe, expect, it } from "vitest";
import {
  AI_TELEMETRY_ALLOWED_KEYS,
  AI_TELEMETRY_FORBIDDEN_KEYS,
  aiTelemetrySnapshot,
  logAiEvent,
  redactAiEvent,
  resetAiTelemetryForTests,
} from "@/services/ai/telemetry";

/**
 * Telemetry is built from an allowlist, never by deleting fields from a request.
 * The tests pass the forbidden values *in* and assert they never come out.
 */

afterEach(() => resetAiTelemetryForTests());

describe("AI telemetry", () => {
  it("keeps only the allowlisted keys", () => {
    const event = redactAiEvent({
      event: "ai.request",
      workflow: "copilot",
      outcome: "disabled",
      failureCode: "AI_DISABLED",
      generated: false,
      cacheHit: false,
      promptVersion: "v1",
      language: "en",
      evidenceCount: 5,
      durationMs: 12,
    });
    expect(Object.keys(event).sort()).toEqual(
      [...AI_TELEMETRY_ALLOWED_KEYS]
        .sort()
        .filter(
          (key) =>
            key !== "model" &&
            key !== "guardFailure" &&
            key !== "issuePaths" &&
            key !== "numberToken" &&
            key !== "numberContext",
        ),
    );
  });

  it("drops every forbidden field, even when a caller passes one deliberately", () => {
    const event = redactAiEvent({
      event: "ai.request",
      question: "My child has asthma, what should I do?",
      answer: "A long generated answer",
      prompt: "system instructions",
      system: "system instructions",
      household: { sensitiveMember: true },
      consent: { aiNarration: true },
      ledger: "2026-11-20:evening:close_windows",
      user: "someone",
      userId: "u_1",
      name: "Aarav",
      email: "a@b.c",
      apiKey: "AIza-not-a-real-key",
      key: "secret",
      payload: { any: "thing" },
      headers: { authorization: "Bearer" },
      stack: "Error: boom",
    } as unknown as Record<string, unknown>);
    const serialised = JSON.stringify(event);
    for (const forbidden of AI_TELEMETRY_FORBIDDEN_KEYS) {
      expect(serialised).not.toContain(`"${forbidden}"`);
    }
    expect(serialised).not.toContain("asthma");
    expect(serialised).not.toContain("AIza");
    expect(serialised).not.toContain("Bearer");
    expect(Object.keys(event)).toEqual(["event"]);
  });

  it("clamps a free-text value to a single short token", () => {
    const event = redactAiEvent({ event: "line one\nline two", workflow: "copilot" });
    expect(event.event).toBe("line one line two");
    expect(String(event.event).length).toBeLessThanOrEqual(64);
  });

  it("drops values of the wrong type instead of stringifying them", () => {
    const event = redactAiEvent({ event: 1, evidenceCount: "5", generated: "false" });
    expect(event).toEqual({});
  });

  it("records only redacted events in the ring buffer", () => {
    logAiEvent({ event: "ai.request", workflow: "briefing", question: "secret question" });
    const snapshot = aiTelemetrySnapshot();
    expect(snapshot).toHaveLength(1);
    expect(JSON.stringify(snapshot)).not.toContain("secret question");
  });
});
