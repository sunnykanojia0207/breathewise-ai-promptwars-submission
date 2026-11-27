import "server-only";

import { GoogleGenAI } from "@google/genai";
import { getEnv } from "@/lib/env";
import type { AiFailureCode } from "@/contracts/errors";

/**
 * The only module in the application that imports `@google/genai` (OD-3.1).
 *
 * This build cannot make a model call. `AI_ENABLED` defaults to `false`, is read
 * fresh from the validated environment on every access, and has no request-level
 * override — there is no body field, query parameter, header or cookie that can
 * flip it. When it is false:
 *
 *   - no client is constructed (the constructor is behind the enabled branch and
 *     is counted, so a test can prove it never ran);
 *   - no request function is called;
 *   - the caller receives `{ status: "disabled" }` and uses the deterministic
 *     fallback with `generated: false`.
 *
 * Routes must never construct a client themselves: `requestGeneration` is the only
 * entry point, and it is also where the timeout and the "no network when disabled"
 * rule live.
 */

export type AiClientState =
  | { status: "disabled"; failureCode: Extract<AiFailureCode, "AI_DISABLED"> }
  | { status: "ready"; client: GoogleGenAI; model: string };

/** In-process counters. Tests read them; the app never renders them. */
export const aiClientStats = {
  constructions: 0,
  requests: 0,
  timeouts: 0,
};

export function resetAiClientStatsForTests(): void {
  aiClientStats.constructions = 0;
  aiClientStats.requests = 0;
  aiClientStats.timeouts = 0;
}

/**
 * Resolves the client for the configured model. `AI_ENABLED=false` is the only
 * supported state (OD-3.1); an enabled build without a key is also refused, so an
 * accidental keyless call cannot surface as a provider error.
 */
export interface AiClientConfig {
  AI_ENABLED: boolean;
  GEMINI_API_KEY?: string | undefined;
  GEMINI_MODEL: string;
}

/**
 * Pure resolution of the client state, so the enabled branch can be tested without
 * an enabled process. The factory is injected for the same reason: a test can prove
 * the constructor is never reached when the flag is off.
 */
export function resolveAiClient(
  env: AiClientConfig,
  factory: (apiKey: string) => GoogleGenAI = (apiKey) => new GoogleGenAI({ apiKey }),
): AiClientState {
  if (!env.AI_ENABLED) return { status: "disabled", failureCode: "AI_DISABLED" };
  if (!env.GEMINI_API_KEY) return { status: "disabled", failureCode: "AI_DISABLED" };
  aiClientStats.constructions += 1;
  return { status: "ready", client: factory(env.GEMINI_API_KEY), model: env.GEMINI_MODEL };
}

/** The only client accessor in the application. */
export function getAiClient(): AiClientState {
  const env = getEnv();
  return resolveAiClient({
    AI_ENABLED: env.AI_ENABLED,
    GEMINI_API_KEY: env.GEMINI_API_KEY,
    GEMINI_MODEL: env.GEMINI_MODEL,
  });
}

export interface GenerationOutcome {
  ok: boolean;
  text: string | null;
  failureCode: AiFailureCode | null;
  durationMs: number;
}

/**
 * One generation attempt with an explicit timeout. Never called while disabled —
 * the caller checks `getAiClient()` first, and this function refuses too, so a
 * future refactor cannot quietly start a request.
 */
export async function requestGeneration(
  prompt: { system: string; user: string; jsonSchema?: object },
  now: () => number = () => Date.now(),
): Promise<GenerationOutcome> {
  const started = now();
  const state = getAiClient();
  if (state.status === "disabled") {
    return { ok: false, text: null, failureCode: state.failureCode, durationMs: 0 };
  }
  const env = getEnv();
  aiClientStats.requests += 1;

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("AI_TIMEOUT")), env.AI_TIMEOUT_MS);
    });
    const answer = await Promise.race([
      state.client.models.generateContent({
        model: state.model,
        contents: prompt.user,
        config: {
          systemInstruction: prompt.system,
          responseMimeType: "application/json",
          // Constrains the model's JSON to the same schema the answer is validated
          // against. Without it the mime type alone guarantees JSON syntax but no
          // shape, and a strict parse rejects the answer (AI_INVALID_OUTPUT).
          ...(prompt.jsonSchema === undefined ? {} : { responseJsonSchema: prompt.jsonSchema }),
        },
      }),
      timeout,
    ]);
    return {
      ok: true,
      text: typeof answer.text === "string" ? answer.text : "",
      failureCode: null,
      durationMs: now() - started,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "AI_TIMEOUT") aiClientStats.timeouts += 1;
    return {
      ok: false,
      text: null,
      failureCode: message === "AI_TIMEOUT" ? "AI_TIMEOUT" : "PROVIDER_UNAVAILABLE",
      durationMs: now() - started,
    };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
