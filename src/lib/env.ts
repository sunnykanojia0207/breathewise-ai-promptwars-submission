import "server-only";
import { z } from "zod";

/**
 * Environment contract (docs/ARCHITECTURE.md §8).
 *
 * Rules encoded here, not just documented:
 *  - nothing is `NEXT_PUBLIC_*` except the version string, so no key can leak to the client;
 *  - no coordinate, address or child detail is configurable;
 *  - the air-quality provider is a closed enum, so no unapproved adapter can be
 *    selected by an environment variable;
 *  - an AI-enabled deploy must carry a model id from the allowlist (ADR-010).
 */

export const MODEL_ALLOWLIST = [
  "gemini-3.5-flash-lite",
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-3.1-flash-lite",
] as const;

/**
 * The model this build targets. Requested by the owner for the PromptWars
 * submission: the fastest, lowest-cost model in the Gemini 3.5 family. It is a
 * stable id (Google AI Studio model page, July 2026) and is passed to the SDK
 * verbatim — never rewritten to a different model (that is why the allowlist is
 * closed and the default is explicit).
 */
export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite" as const;

export const PROVIDERS = ["demo", "open-meteo"] as const;

const booleanish = z
  .enum(["true", "false", "1", "0", ""])
  .transform((value) => value === "true" || value === "1");

export const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  NEXT_PUBLIC_APP_VERSION: z
    .string()
    .regex(/^\d+\.\d+\.\d+(?:-[a-z0-9.]+)?$/i, "must be a semver string")
    .default("0.1.0"),

  /**
   * `open-meteo` is the live model provider (owner-approved for this build).
   * `demo` forces the synthetic fixture and is used by the development scenario
   * hooks and by any environment that must not make a network call.
   */
  AIR_QUALITY_PROVIDER: z.enum(PROVIDERS).default("open-meteo"),
  DEMO_AREA: z
    .string()
    .regex(/^[a-z][a-z0-9-]{1,30}$/, "must be a coarse area slug, never a coordinate")
    .default("mumbai"),

  AI_ENABLED: booleanish.default(false),
  GEMINI_API_KEY: z.string().min(20).optional(),
  GEMINI_MODEL: z.enum(MODEL_ALLOWLIST).default(DEFAULT_GEMINI_MODEL),
  AI_TIMEOUT_MS: z.coerce.number().int().min(1_000).max(30_000).default(8_000),
  AI_RATE_LIMIT_PER_MIN: z.coerce.number().int().min(1).max(60).default(6),
});

export type Env = z.infer<typeof envSchema>;

/**
 * Provider selection is a closed set: `demo` and `open-meteo` both have an
 * implementation, and anything else fails Zod before this runs. Kept as a named
 * check so a future provider cannot be added by an environment variable alone.
 */
export function assertProviderIsSafe(env: Env): void {
  if (!PROVIDERS.includes(env.AIR_QUALITY_PROVIDER)) {
    throw new Error(
      `AIR_QUALITY_PROVIDER="${env.AIR_QUALITY_PROVIDER}" has no enabled implementation. ` +
        `Use one of: ${PROVIDERS.join(", ")}.`,
    );
  }
}

/**
 * AI is optional, and a missing key is a **disabled** state, not a broken build.
 *
 * This used to throw, which meant a deployment that had `AI_ENABLED=true` but no
 * `GEMINI_API_KEY` (the window between two saves in a hosting dashboard, or a key
 * removed after an incident) returned 503 on every page. The product rule is
 * "keep Gemini disabled if the key is missing or invalid": fall back to the
 * deterministic text and say so, never take the app down for an absent optional
 * credential. Returns whether a model call is genuinely possible.
 */
export function assertAiConfigIsComplete(env: Env): boolean {
  return env.AI_ENABLED && Boolean(env.GEMINI_API_KEY);
}

export function parseEnv(source: Record<string, string | undefined>): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment: ${issues}`);
  }
  assertProviderIsSafe(parsed.data);
  assertAiConfigIsComplete(parsed.data);
  return parsed.data;
}

let cached: Env | undefined;

/** Parsed once per server process; a bad value fails at boot, never at request time. */
export function getEnv(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}

/**
 * Test seam: drops the parsed environment so a test can prove a branch that needs
 * a different configuration (for example the enabled client path, which no runtime
 * in this build reaches). The application never calls it; there is no route, flag
 * or request field that can reset the cache.
 */
export function resetEnvForTests(): void {
  cached = undefined;
}

/** Public, non-secret view for `/api/health` and the UI footer. */
export function getPublicConfig(env: Env): {
  area: string;
  provider: string;
  aiConfigured: boolean;
  model: string | null;
  version: string;
} {
  const aiConfigured = assertAiConfigIsComplete(env);
  return {
    area: env.DEMO_AREA,
    provider: env.AIR_QUALITY_PROVIDER,
    aiConfigured,
    // A model id is advertised only when a call can actually be made: the flag
    // alone must never make the UI claim a model it has no key for.
    model: aiConfigured ? env.GEMINI_MODEL : null,
    version: env.NEXT_PUBLIC_APP_VERSION,
  };
}
