/**
 * Output guards (Phase 3.4).
 *
 * A model answer is untrusted input. These functions are the only place a
 * candidate answer turns into a type this application will render, and they check
 * the things a schema cannot:
 *
 *  - every cited evidence id exists in *this* bundle and belongs to a scope the
 *    workflow may cite (`evidence_unknown`, `evidence_foreign_scope`);
 *  - no id is cited twice (`evidence_duplicate`);
 *  - every number in the prose comes from the bundle, and a number written with a
 *    unit must come from a bundle value that carries that unit (`numeric_not_in_
 *    bundle`, `unit_mismatch`) — `86`, `86.0` and `86 µg/m³` all match a bundle
 *    value of `86 µg/m³`, while `92` and `86 ppb` do not;
 *  - a briefing may only restate rules that exist (`evidence_unknown`), an indoor
 *    coach's `priorityOrder` is a permutation of its steps (`priority_mismatch`),
 *    a what-if answer has exactly one sentence per impact dimension, and a what-if
 *    sentence that asserts a universal verdict is rejected (`universal_verdict`,
 *    Phase 3.9 / OD-3.24 — the schema cannot see prose).
 *
 * Guards are pure and never log. The caller maps a failure to a fallback template.
 */

import { briefingAnswerSchema, type BriefingAnswer } from "@/contracts/ai/briefing";
import { copilotResponseSchema, type CopilotResponse } from "@/contracts/ai/copilot";
import { indoorCoachAnswerSchema, type IndoorCoachAnswer } from "@/contracts/ai/indoor-coach";
import type { AiWorkflow } from "@/contracts/ai/shared";
import { IMPACT_DIMENSIONS, whatIfAnswerSchema, type WhatIfAnswer } from "@/contracts/ai/what-if";
import type { GuardFailure } from "@/contracts/errors";
import { answerHasUniversalVerdict } from "@/domain/what-if-verdict";

export interface GuardItem {
  id: string;
  scope: string;
  value?: number;
  unit?: string;
}

export interface GuardBundle {
  workflow: AiWorkflow;
  items: readonly GuardItem[];
}

const SCOPE_BY_WORKFLOW: Record<AiWorkflow, readonly string[]> = {
  briefing: ["aq", "band", "rule"],
  copilot: ["aq", "band", "rule", "indoor", "journey", "community"],
  "indoor-coach": ["indoor", "band", "rule"],
  "what-if": ["aq", "band", "journey"],
};

export type WorkflowAnswer = BriefingAnswer | CopilotResponse | IndoorCoachAnswer | WhatIfAnswer;

export type GuardResult =
  { ok: true; answer: WorkflowAnswer } | { ok: false; failures: GuardFailure[] };

const SCHEMAS = {
  briefing: briefingAnswerSchema,
  copilot: copilotResponseSchema,
  "indoor-coach": indoorCoachAnswerSchema,
  "what-if": whatIfAnswerSchema,
} as const;

// --- number scanning -------------------------------------------------------

/**
 * Constants that may appear in prose without being a bundle value, because they
 * are names or averaging definitions rather than readings. Everything else has to
 * exist in the bundle.
 */
const CONSTANT_PATTERNS: readonly RegExp[] = [
  /\bPM\s?2\.5\b/gi,
  /\bPM\s?10\b/gi,
  // The same pollutant named in Devanagari. A Hindi answer that wrote "पीएम2.5"
  // was rejected for the 2.5 inside the name, because only the Latin form was
  // recognised. These are names, so the digits are stripped like PM2.5's.
  /पीएम\s?2\.5/g,
  /पीएम\s?10/g,
  // Provider codes are names, not values: "pm2_5", "no2", "so2", "o3". A model
  // that writes "52.5 µg/m³ of pm2_5" is citing a pollutant, and the digits inside
  // the code must not be scanned as concentrations.
  /\b(?:pm2_5|pm10|no2|so2|o3|co)\b/gi,
  /\b\d{1,2}-hour(?:ly)?\b/gi,
  /\bthree-hourly\b/gi,
  /\b\d{4}-\d{2}-\d{2}T[\d:.]+Z?\b/g,
  // Clock expressions are times, not concentrations. All of the accepted forms are
  // stripped before scanning: "05:00", "5:00", "5 am", "5 a.m.", "5 PM",
  // "5 p.m.", "5 o'clock", Hindi "5 बजे", and "27 November". Stripping them keeps
  // the concentration check strict — every *value* still has to be in the bundle —
  // while stopping a legitimate time from rejecting an otherwise correct answer.
  /\b\d{1,2}:\d{2}(?::\d{2})?\b/g,
  /\b\d{1,2}(?:[.:]\d{2})?\s?(?:a\.?m\.?|p\.?m\.?)\b/gi,
  /\b\d{1,2}\s?o'?clock\b/gi,
  /\d{1,2}\s*बजे/g,
  /\b\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\b/gi,
  // A year is a time, not a reading: the bundle now carries "28 Nov 2026, 21:00 IST",
  // and without this the 2026 inside a display time it handed the model was scanned
  // as an unsupported concentration. No pollutant value is a four-digit year.
  /\b(?:19|20)\d{2}\b/g,
];

const UNIT_ALIASES: readonly (readonly [RegExp, string])[] = [
  [/(?:µg|μg|ug)\s*\/\s*m(?:3|³)/gi, "µg/m³"],
  [/\bppb\b/gi, "ppb"],
  [/\bppm\b/gi, "ppm"],
  [/\bkm\s*\/\s*h\b/gi, "km/h"],
  [/\bkm\b/gi, "km"],
  [/\bmin(?:ute)?s?\b/gi, "min"],
  [/\u00B0\s*C|\bCelsius\b/gi, "°C"],
  [/%/g, "%"],
  [/\u20B9|Rs\.?/gi, "INR"],
];

export interface ScannedNumber {
  raw: string;
  value: number;
  unit: string | null;
}

/** Units this product ever writes. A word that is not on this list is not a unit. */
const KNOWN_UNITS: ReadonlySet<string> = new Set([
  "µg/m³",
  "ppb",
  "ppm",
  "km",
  "min",
  "°C",
  "%",
  "INR",
]);

function normaliseUnit(unit: string): string {
  const trimmed = unit.trim();
  for (const [pattern, canonical] of UNIT_ALIASES) {
    if (new RegExp("^" + pattern.source + "$", "i").test(trimmed)) return canonical;
  }
  if (KNOWN_UNITS.has(trimmed)) return trimmed;
  // "86 this morning" is a bare value, not a value with a unit.
  return "";
}

/** Extracts the numbers that are presented as values, ignoring names and times. */
export function scanNumbers(text: string): ScannedNumber[] {
  let cleaned = text;
  for (const pattern of CONSTANT_PATTERNS) cleaned = cleaned.replace(pattern, " ");
  const found: ScannedNumber[] = [];
  // The suffix must contain a letter or a unit symbol, so "86 ug/m3" is one value
  // with a unit while "86 this morning" is a bare value and "86.0" is one number.
  const token =
    /(\d{1,3}(?:[,.]\d{1,3})+(?:[,.]\d{1,3})*|\d+(?:\.\d+)?)\s*([^\s.,;:()]*[A-Za-zµμ°%³][^\s.,;:()]*)?/g;
  for (const match of cleaned.matchAll(token)) {
    const raw = match[1] ?? "";
    const numeric = Number(raw.replace(/,/g, ""));
    if (!Number.isFinite(numeric)) continue;
    const suffix = match[2] ?? "";
    const unit = suffix.length > 0 ? normaliseUnit(suffix) : "";
    found.push({ raw, value: numeric, unit: unit.length > 0 ? unit : null });
  }
  return found;
}

function matchesBundleValue(item: GuardItem, value: number): boolean {
  return typeof item.value === "number" && Math.abs(item.value - value) < 1e-6;
}

/** Every string in the answer, so numbers cannot hide in one field only. */
/** Strings that are prose. Identifiers live in `evidenceIds`, not in sentences. */
const PROSE_SKIP_KEYS = new Set(["evidenceIds", "priorityOrder", "ruleId", "dimension"]);

/**
 * A machine token must never appear in user-facing prose.
 *
 * A live generation produced "…modeled with an id of aq.cleanest", which is true but
 * unreadable. The prompt now forbids it and this check enforces it: the answer is
 * rejected and the deterministic fallback is shown instead.
 *
 * A raw ISO timestamp is the same leak. The bundle carries display times ("28 Nov
 * 2026, 21:00 IST"), so a timestamp in prose cannot have been copied from it — it was
 * invented, which S12 forbids.
 *
 * Schema field names and JSON paths ("priorityOrder", "ruleId", "steps[0].ruleId") are
 * the same class: internal references a reader never needs. The Indoor Coach printed
 * them often enough to fall back, so they are rejected here as well as forbidden in its
 * prompt.
 */
const IDENTIFIER_IN_PROSE =
  /\b(?:aq|band|rule|indoor|journey|community|cov)\.[a-z0-9_-]+|\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}|\b(?:priorityOrder|evidenceIds|ruleId|bundleId|promptVersion)\b|\b[a-z]+\[\d+\]\./;

function collectProse(value: unknown, out: string[] = [], key?: string): string[] {
  if (typeof value === "string") {
    if (key === undefined || !PROSE_SKIP_KEYS.has(key)) out.push(value);
  } else if (Array.isArray(value)) {
    for (const entry of value) collectProse(entry, out, key);
  } else if (value !== null && typeof value === "object") {
    for (const [entryKey, entry] of Object.entries(value as Record<string, unknown>)) {
      collectProse(entry, out, entryKey);
    }
  }
  return out;
}

/** Evidence ids referenced by an answer are its `evidenceIds` array only. */
function citedIds(answer: WorkflowAnswer | Record<string, unknown>): string[] {
  const ids = (answer as { evidenceIds?: unknown }).evidenceIds;
  return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : [];
}

function isRefusal(answer: unknown): boolean {
  return (
    answer !== null &&
    typeof answer === "object" &&
    "refusal" in (answer as Record<string, unknown>)
  );
}

/**
 * Field paths of a schema rejection, e.g. ["actions.0.ruleId"]. Names only: no value
 * from the model is included, so this can be logged as a diagnostic.
 */
export function schemaIssuePaths(bundle: GuardBundle, candidate: unknown): string[] {
  const parsed = SCHEMAS[bundle.workflow].safeParse(candidate);
  if (parsed.success) return [];
  return [...new Set(parsed.error.issues.map((issue) => issue.path.join(".") || "(root)"))].slice(
    0,
    6,
  );
}

/**
 * The first number in the prose that no bundle item carries, e.g. "52" or "18%".
 *
 * A model-written value, never user content — used only to make a production
 * rejection diagnosable. Returns null when every number matched.
 */
export function firstUnmatchedNumber(
  bundle: GuardBundle,
  candidate: unknown,
): { raw: string; unit: string | null; context: string } | null {
  const parsed = SCHEMAS[bundle.workflow].safeParse(candidate);
  if (!parsed.success) return null;
  for (const text of collectProse(parsed.data)) {
    for (const scanned of scanNumbers(text)) {
      if (bundle.items.every((item) => !matchesBundleValue(item, scanned.value))) {
        const at = text.indexOf(scanned.raw);
        const context = at < 0 ? "" : text.slice(Math.max(0, at - 18), at + 24).trim();
        return { raw: scanned.raw.slice(0, 16), unit: scanned.unit, context };
      }
    }
  }
  return null;
}

export function guardAnswer(bundle: GuardBundle, candidate: unknown): GuardResult {
  const failures: GuardFailure[] = [];
  const schema = SCHEMAS[bundle.workflow];
  const parsed = schema.safeParse(candidate);
  if (!parsed.success) return { ok: false, failures: ["schema_invalid"] };
  const answer = parsed.data as WorkflowAnswer;

  const allowedScopes = new Set(SCOPE_BY_WORKFLOW[bundle.workflow]);
  const byId = new Map(bundle.items.map((item) => [item.id, item]));

  const ids = citedIds(answer as Record<string, unknown>);
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) failures.push("evidence_duplicate");
    seen.add(id);
    const item = byId.get(id);
    if (!item) failures.push("evidence_unknown");
    else if (!allowedScopes.has(item.scope)) failures.push("evidence_foreign_scope");
  }

  if (failures.length === 0) {
    for (const text of collectProse(answer)) {
      if (IDENTIFIER_IN_PROSE.test(text)) {
        failures.push("identifier_leak");
        break;
      }
    }
  }

  if (failures.length === 0) {
    // Prose only. Scanning the whole object also scanned `evidenceIds`, so citing
    // "aq.pm2_5" contributed the digit 2 and "aq.o3" the digit 3 — an identifier is
    // not a value, and treating one as a value rejected correct answers.
    for (const text of collectProse(answer)) {
      for (const scanned of scanNumbers(text)) {
        const sameValue = bundle.items.filter((item) => matchesBundleValue(item, scanned.value));
        if (sameValue.length === 0) {
          failures.push("numeric_not_in_bundle");
          continue;
        }
        if (scanned.unit !== null) {
          const sameUnit = sameValue.some(
            (item) => typeof item.unit === "string" && normaliseUnit(item.unit) === scanned.unit,
          );
          if (!sameUnit) failures.push("unit_mismatch");
        }
      }
    }
  }

  if (failures.length === 0 && bundle.workflow === "briefing") {
    const briefing = answer as BriefingAnswer;
    const ruleIds = new Set(
      bundle.items.filter((item) => item.scope === "rule").map((item) => item.id),
    );
    for (const action of briefing.actions) {
      if (!ruleIds.has(`rule.${action.ruleId}`)) failures.push("evidence_unknown");
    }
  }

  if (failures.length === 0 && bundle.workflow === "indoor-coach") {
    const coach = answer as IndoorCoachAnswer;
    const knownRules = new Set(
      bundle.items
        .filter((item) => item.scope === "rule")
        .map((item) => item.id.replace(/^rule\./, "")),
    );
    const stepRules = coach.steps.map((step) => step.ruleId).sort();
    const order = [...coach.priorityOrder].sort();
    if (
      stepRules.length !== order.length ||
      stepRules.some((rule, index) => rule !== order[index])
    ) {
      failures.push("priority_mismatch");
    }
    for (const ruleId of new Set([...stepRules, ...order])) {
      if (!knownRules.has(ruleId)) failures.push("evidence_unknown");
    }
  }

  if (failures.length === 0 && bundle.workflow === "what-if") {
    const whatIf = answer as WhatIfAnswer;
    const dimensions = whatIf.tradeoffs.map((entry) => entry.dimension).sort();
    const expected = [...IMPACT_DIMENSIONS].sort();
    if (dimensions.some((dimension, index) => dimension !== expected[index])) {
      failures.push("schema_invalid");
    }
    // OD-3.24: the shape is fine but the prose ranks or recommends. Rejected here, so
    // the answer never reaches the cache, the DOM or a retry with the same text.
    if (answerHasUniversalVerdict(whatIf)) failures.push("universal_verdict");
  }

  if (failures.length === 0 && bundle.workflow === "copilot" && isRefusal(answer)) {
    // A refusal may not smuggle numbers or evidence; the schema already caps it.
    const refusal = (answer as { refusal: { redirects: string[] } }).refusal;
    if (refusal.redirects.some((redirect) => redirect.trim().length === 0)) {
      failures.push("answer_empty");
    }
  }

  if (failures.length > 0) return { ok: false, failures: [...new Set(failures)] };
  return { ok: true, answer };
}
