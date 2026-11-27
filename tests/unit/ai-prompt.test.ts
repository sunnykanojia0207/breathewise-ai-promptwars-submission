import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AI_WORKFLOWS } from "@/contracts/ai/shared";
import { briefingAnswerJsonSchema } from "@/contracts/ai/briefing";
import { copilotResponseJsonSchema } from "@/contracts/ai/copilot";
import { indoorCoachAnswerJsonSchema } from "@/contracts/ai/indoor-coach";
import { whatIfAnswerJsonSchema } from "@/contracts/ai/what-if";
import {
  PROMPTS_DIR,
  PROMPT_FILES,
  PROMPT_VERSION,
  SYSTEM_RULES,
  WORKFLOW_TASK,
  buildPrompt,
  buildSystemPrompt,
  buildUserPrompt,
  responseSchemaFor,
} from "@/services/ai/prompt";
import { buildAiContext } from "@/services/ai/context";

/**
 * Prompts are versioned files that are never executed. The runtime copy lives in
 * `prompt.ts` because the server bundle cannot read markdown, so the two copies are
 * compared rule by rule here.
 */

function readPrompt(path: string): string {
  return readFileSync(path, "utf8");
}

const AT = "2026-11-20T09:00:00.000Z";

function bundle(question = "Should we ventilate this evening?") {
  const result = buildAiContext({
    workflow: "copilot",
    language: "en",
    at: AT,
    question,
    evidence: [
      {
        id: "aq.current",
        scope: "aq",
        label: "pm2_5 concentration",
        kind: "modelled",
        value: 62,
        unit: "µg/m³",
        at: AT,
        isDemo: true,
        resolution: "regional model grid",
        limitationCodes: ["regional_grid_not_station"],
      },
    ],
    consent: { aiNarration: false, shareHouseholdContext: false },
  });
  if (!result.ok) throw new Error("bundle should build");
  return result.bundle;
}

describe("prompt versions", () => {
  it("has one file per workflow plus a system file and a changelog, all v2", () => {
    expect(PROMPT_VERSION).toBe("v2");
    expect(PROMPTS_DIR).toBe("src/prompts/v2");
    for (const workflow of AI_WORKFLOWS) {
      const text = readPrompt(PROMPT_FILES[workflow]);
      expect(text).toContain("Version: v2");
      expect(text.length).toBeGreaterThan(200);
    }
    expect(readPrompt(PROMPT_FILES.system)).toContain("Version: v2");
    expect(readPrompt("src/prompts/v2/CHANGELOG.md")).toContain("## v2");
  });

  it("keeps the runtime system rules identical to the markdown", () => {
    const markdown = readPrompt(PROMPT_FILES.system);
    const inFile = [...markdown.matchAll(/^- \[S(\d+)\] (.+)$/gm)].map((match) => ({
      id: `S${match[1]}`,
      text: (match[2] ?? "").trim(),
    }));
    expect(inFile.map((rule) => rule.id)).toEqual(SYSTEM_RULES.map((rule) => rule.id));
    for (const rule of SYSTEM_RULES) {
      expect(inFile.find((entry) => entry.id === rule.id)?.text).toBe(rule.text);
    }
  });

  it("states each product invariant exactly once", () => {
    expect(SYSTEM_RULES.map((rule) => rule.id)).toEqual([
      "S1",
      "S2",
      "S3",
      "S4",
      "S5",
      "S6",
      "S7",
      "S8",
      "S9",
      "S10",
      "S11",
      "S12",
    ]);
    const joined = SYSTEM_RULES.map((rule) => rule.text).join(" ");
    for (const phrase of [
      "AQI",
      "medical advice",
      "regional model grid",
      "guidance, not a measurement",
      "Never merge",
    ]) {
      expect(joined).toContain(phrase);
    }
  });

  it("gives every workflow its own task line", () => {
    for (const workflow of AI_WORKFLOWS) expect(WORKFLOW_TASK[workflow].length).toBeGreaterThan(20);
    expect(new Set(Object.values(WORKFLOW_TASK)).size).toBe(AI_WORKFLOWS.length);
  });
});

describe("prompt assembly", () => {
  it("puts the rules, the language and the workflow into the system prompt", () => {
    const system = buildSystemPrompt(bundle());
    expect(system).toContain("prompt v2");
    expect(system).toContain("workflow copilot");
    expect(system).toContain("Reader language: en");
    for (const rule of SYSTEM_RULES) expect(system).toContain(`[${rule.id}]`);
  });

  it("embeds the bundle as canonical JSON and no other context", () => {
    const user = buildUserPrompt(bundle());
    expect(user).toContain('"aq.current"');
    expect(user).toContain("Should we ventilate this evening?");
    expect(user).not.toContain("household");
    const again = buildUserPrompt(bundle());
    expect(again).toBe(user);
  });

  it("returns both halves, plus the schema the answer is validated against", () => {
    const prompt = buildPrompt(bundle());
    expect(Object.keys(prompt).sort()).toEqual(["jsonSchema", "system", "user"]);
  });

  it("hands the model the same JSON schema the contract validates", () => {
    // The mirror the model is constrained to must be the mirror the parity test
    // holds against Zod; otherwise a drifting schema rejects every answer.
    expect(responseSchemaFor("briefing")).toBe(briefingAnswerJsonSchema);
    expect(responseSchemaFor("copilot")).toBe(copilotResponseJsonSchema);
    expect(responseSchemaFor("indoor-coach")).toBe(indoorCoachAnswerJsonSchema);
    expect(responseSchemaFor("what-if")).toBe(whatIfAnswerJsonSchema);
  });

  it("every workflow schema is a closed object, so a model cannot add a field", () => {
    for (const workflow of AI_WORKFLOWS) {
      const serialised = JSON.stringify(responseSchemaFor(workflow));
      expect(serialised).toContain("additionalProperties");
      expect(serialised).toContain("required");
    }
  });
});
