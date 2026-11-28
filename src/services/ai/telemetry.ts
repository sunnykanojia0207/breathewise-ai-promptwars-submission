/**
 * AI telemetry (Phase 3.4).
 *
 * One rule: a log event is built from an allowlist, never by deleting fields from
 * a request. `redactAiEvent` copies only known keys, clamps their types, and drops
 * anything else — so a prompt, an answer, a question, a household answer, a consent
 * value, a ledger id, an api key or a stack trace cannot reach a log line even if a
 * caller passes it by mistake or through `as never`.
 *
 * The project has no logging backend. `logAiEvent` keeps a small in-process ring
 * buffer so a test can assert exactly what *would* be written.
 */

export const AI_TELEMETRY_ALLOWED_KEYS = [
  "event",
  "workflow",
  "outcome",
  "failureCode",
  "guardFailure",
  "generated",
  "cacheHit",
  "model",
  "language",
  "promptVersion",
  "evidenceCount",
  /** Field names of a schema rejection — never a value from the model. */
  "issuePaths",
  /** A number the model wrote that no bundle item carries, e.g. "52" or "18%". */
  "numberToken",
  /** A few words around that number. Preview and development only. */
  "numberContext",
  "durationMs",
] as const;

export type AiTelemetryKey = (typeof AI_TELEMETRY_ALLOWED_KEYS)[number];

/** Names that must never appear, kept as data so the test can enumerate them. */
export const AI_TELEMETRY_FORBIDDEN_KEYS = [
  "question",
  "answer",
  "prompt",
  "system",
  "household",
  "consent",
  "ledger",
  "user",
  "userId",
  "name",
  "email",
  "apiKey",
  "key",
  "payload",
  "headers",
  "stack",
] as const;

const STRING_KEYS = new Set<AiTelemetryKey>([
  "event",
  "workflow",
  "outcome",
  "failureCode",
  "guardFailure",
  "model",
  "language",
  "promptVersion",
  "issuePaths",
  "numberToken",
  "numberContext",
]);
const NUMBER_KEYS = new Set<AiTelemetryKey>(["evidenceCount", "durationMs"]);
const BOOLEAN_KEYS = new Set<AiTelemetryKey>(["generated", "cacheHit"]);

export type AiTelemetryEvent = Partial<Record<AiTelemetryKey, string | number | boolean>>;

const RING_SIZE = 50;
const ring: AiTelemetryEvent[] = [];

function clampString(value: string): string {
  // A single token: no newlines, no paragraphs, no prompt text.
  return value.replace(/[\r\n\t]+/g, " ").slice(0, 64);
}

export function redactAiEvent(input: Record<string, unknown>): AiTelemetryEvent {
  const event: AiTelemetryEvent = {};
  for (const key of AI_TELEMETRY_ALLOWED_KEYS) {
    if (!(key in input)) continue;
    const value = input[key];
    if (STRING_KEYS.has(key)) {
      if (typeof value === "string") event[key] = clampString(value);
      continue;
    }
    if (NUMBER_KEYS.has(key)) {
      if (typeof value === "number" && Number.isFinite(value)) event[key] = value;
      continue;
    }
    if (BOOLEAN_KEYS.has(key)) {
      if (typeof value === "boolean") event[key] = value;
    }
  }
  return event;
}

/** Records the redacted event and returns it, so a route can assert in one place. */
export function logAiEvent(input: Record<string, unknown>): AiTelemetryEvent {
  const event = redactAiEvent(input);
  ring.push(event);
  if (ring.length > RING_SIZE) ring.shift();
  // Name-only diagnostics for the platform log (Phase 6). The payload has already
  // been reduced to allowlisted keys — workflow, outcome, failure code, guard
  // observation, counts, duration — so no prompt, question, household answer or key
  // can appear. Emitted for rejections only, so a healthy request stays quiet.
  if (process.env.NODE_ENV === "production" && event.outcome !== "ok") {
    console.error(`[ai] ${JSON.stringify(event)}`);
  }
  return event;
}

export function aiTelemetrySnapshot(): readonly AiTelemetryEvent[] {
  return [...ring];
}

export function resetAiTelemetryForTests(): void {
  ring.length = 0;
}
