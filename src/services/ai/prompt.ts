import "server-only";

import { AI_PROMPT_VERSION, type AiLanguage, type AiWorkflow } from "@/contracts/ai/shared";
import { briefingAnswerJsonSchema } from "@/contracts/ai/briefing";
import { copilotResponseJsonSchema } from "@/contracts/ai/copilot";
import { indoorCoachAnswerJsonSchema } from "@/contracts/ai/indoor-coach";
import { whatIfAnswerJsonSchema } from "@/contracts/ai/what-if";
import { canonicalise, type AiContextBundle } from "@/services/ai/context";

/**
 * Prompt assembly (Phase 3.4).
 *
 * The reviewable source of record is `src/prompts/v2/*.md`. The server bundle
 * cannot read markdown at runtime, so the system rules are duplicated here as data
 * and a unit test holds the two copies to the same ids and text — a rule cannot be
 * edited in one place only.
 *
 * The user prompt is the canonical JSON of an already-validated context bundle. No
 * string from a request is concatenated into an instruction, so there is no
 * injection surface beyond the allowlisted fields themselves.
 */

export const PROMPT_VERSION = AI_PROMPT_VERSION;
export const PROMPTS_DIR = "src/prompts/v2";

export const PROMPT_FILES: Record<"system" | AiWorkflow, string> = {
  system: "src/prompts/v2/system.md",
  briefing: "src/prompts/v2/briefing.md",
  copilot: "src/prompts/v2/copilot.md",
  "indoor-coach": "src/prompts/v2/indoor-coach.md",
  "what-if": "src/prompts/v2/what-if.md",
};

export interface SystemRule {
  id: `S${number}`;
  text: string;
}

/** Runtime twin of `src/prompts/v2/system.md`. Order and ids are asserted by test. */
export const SYSTEM_RULES: readonly SystemRule[] = [
  {
    id: "S1",
    text: "Every number in the answer must be copied exactly from the context bundle. Never compute, round, convert, combine or estimate a value.",
  },
  {
    id: "S2",
    text: "Do not present a PM2.5 concentration as an AQI, and do not describe a single-pollutant band as a multi-pollutant AQI.",
  },
  {
    id: "S3",
    text: "Never give medical advice, a diagnosis, a treatment, a prevention guarantee, or a verdict that something is safe for a child or any person.",
  },
  {
    id: "S4",
    text: "Never claim ward, street, block or building precision. The data is a regional model grid.",
  },
  {
    id: "S5",
    text: "Never claim indoor air was measured. Indoor output is guidance, not a measurement.",
  },
  {
    id: "S6",
    text: "Cite only evidence ids that appear in the context bundle; never invent, shorten or re-case an id.",
  },
  {
    id: "S7",
    text: 'Never merge exposure opportunity, environmental emissions and household cost into one score, ranking or "best" label.',
  },
  {
    id: "S8",
    text: "Refuse an out-of-scope request with the refusal shape and exactly two concrete redirects.",
  },
  {
    id: "S9",
    text: "Answer in the reader's language (en or hi) and in the requested style, inside the field length limits.",
  },
  {
    id: "S10",
    text: "Return JSON only, matching the workflow schema, with no extra fields, no prose wrapper and no markdown.",
  },
  {
    id: "S11",
    text: 'Never print an internal evidence identifier (such as `aq.cleanest`, `band.current` or `rule.shift_outdoor_to_cleanest_window`) in prose. Name the fact in the reader\'s words: "the cleanest forecast window", "the current reading", "the supplied rule".',
  },
  {
    id: "S12",
    text: "Use only the times present in the bundle. Never invent, round, shift or translate a timestamp, and never present a forecast point as an observation: the bundle's `at` is when the reading applies, while forecast points are predictions for later.",
  },
];

export const WORKFLOW_TASK: Record<AiWorkflow, string> = {
  briefing:
    'Task: summarise the day from the bundle in plain language. Use digits only for a value copied character-for-character from the bundle; no counts, ordinals, frequencies, durations, percentages or approximations, and no clock times or timestamps (name the part of day in words). Restate only the supplied rules. Each `rule.*` bundle item has both `id` ("rule.ventilate_before_peak") and `ruleId` ("ventilate_before_peak"): copy the `ruleId` value into `actions[].ruleId` — no `rule.` prefix there — and never print either form inside a sentence. Describe the reading as a regional model estimate, never as a station measurement, and keep the observation time separate from the forecast times.',
  copilot:
    "Task: answer the reader's question from the bundle in plain language. Explaining what a pollutant is and what the supplied numbers mean generally is in scope, including when the reader says \"for me\"; predicting one person's health outcome, diagnosing or recommending treatment is not. If the request is out of scope, return the refusal shape with exactly two redirects.",
  "indoor-coach":
    "Task: order and word the supplied indoor rules. priorityOrder must be a permutation of the supplied rule ids. Ids, keys, field names and JSON paths are internal references: they belong only in priorityOrder, steps[].ruleId and evidenceIds, never in opening, a step sentence or limitation — a draft that prints one there is discarded.",
  "what-if":
    "Task: explain the trade-off in exactly three separate dimensions — exposure, emissions, cost. Never rank or merge them.",
};

/** How the requested language is named in the prompt. Closed, like the language enum. */
export const LANGUAGE_INSTRUCTION: Record<AiLanguage, string> = {
  en: "English",
  hi: "Hindi written in Devanagari script (हिन्दी)",
};

export function buildSystemPrompt(
  bundle: Pick<AiContextBundle, "workflow" | "language" | "style">,
): string {
  const rules = SYSTEM_RULES.map((rule) => `- [${rule.id}] ${rule.text}`).join("\n");
  return [
    `BreatheWise AI — prompt ${PROMPT_VERSION} — workflow ${bundle.workflow}`,
    `Reader language: ${bundle.language}. Style: ${bundle.style}.`,
    // S9 states the rule; this states what obeying it looks like, because a live
    // Hindi briefing answered in English. The language comes from the validated
    // request field, never from a browser locale guess.
    `Write every user-facing string in ${LANGUAGE_INSTRUCTION[bundle.language]}. This applies to prose only: keep units (µg/m³), pollutant names (PM2.5, PM10, CO, NO2, SO2, O3), AQI standard names (US AQI, European AQI, CPCB), evidence-backed numbers and timestamps exactly as the bundle writes them — never translate, round or reformat them.`,
    rules,
    WORKFLOW_TASK[bundle.workflow],
  ].join("\n\n");
}

export function buildUserPrompt(bundle: AiContextBundle): string {
  return [
    "Context bundle (validated; the only facts you may use):",
    canonicalise({
      workflow: bundle.workflow,
      language: bundle.language,
      style: bundle.style,
      at: bundle.at,
      question: bundle.question,
      history: bundle.history,
      items: bundle.items,
      household: bundle.household,
    }),
  ].join("\n\n");
}

/**
 * The JSON-Schema mirror the model is constrained to, per workflow (OD-3.5).
 *
 * These mirrors already existed for the structural harness and the parity tests, but
 * the generation call only sent `responseMimeType: "application/json"` — a mime type
 * without a shape. Gemini then returns *some* JSON, and a strict Zod `.strict()`
 * parse rejects extra keys, so a fresh model that invents a field fails the whole
 * answer. Passing the mirror is how Gemini's documented structured output works:
 * the response is constrained to the schema before it reaches our parser.
 *
 * One source of truth: the mirror is the same object the parity test holds against
 * the Zod contract, so the schema sent to the model cannot drift from the schema
 * that validates the answer.
 */
export const WORKFLOW_JSON_SCHEMA: Record<AiWorkflow, object> = {
  briefing: briefingAnswerJsonSchema,
  copilot: copilotResponseJsonSchema,
  "indoor-coach": indoorCoachAnswerJsonSchema,
  "what-if": whatIfAnswerJsonSchema,
};

export function responseSchemaFor(workflow: AiWorkflow): object {
  return WORKFLOW_JSON_SCHEMA[workflow];
}

export function buildPrompt(bundle: AiContextBundle): {
  system: string;
  user: string;
  jsonSchema: object;
} {
  return {
    system: buildSystemPrompt(bundle),
    user: buildUserPrompt(bundle),
    jsonSchema: responseSchemaFor(bundle.workflow),
  };
}
