import "server-only";
import { z } from "zod";

/**
 * Environment contract (docs/ARCHITECTURE.md §8).
 *
 * Rules encoded here, not just documented:
 *  - nothing is `NEXT_PUBLIC_*` except the version string, so no key can leak to the client;
 *  - no coordinate, address or child detail is configurable;
 *  - a live air-quality provider is rejected until O-4 approval exists;
 *  - an AI-enabled deploy must carry a model id from the allowlist (ADR-010).
 */

export const MODEL_ALLOWLIST = [
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-3.1-flash-lite",
] as const;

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

  AIR_QUALITY_PROVIDER: z.enum(PROVIDERS).default("demo"),
  DEMO_AREA: z
    .string()
    .regex(/^[a-z][a-z0-9-]{1,30}$/, "must be a coarse area slug, never a coordinate")
    .default("mumbai"),

  AI_ENABLED: booleanish.default(false),
  GEMINI_API_KEY: z.string().min(20).optional(),
  GEMINI_MODEL: z.enum(MODEL_ALLOWLIST).default("gemini-3.8-flash"),
  AI_TIMEOUT_MS: z.coerce.number().int().min(1_000).max(30_000).default(8_000),
  AI_RATE_LIMIT_PER_MIN: z.coerce.number().int().min(1).max(60).default(6),
});

export type Env = z.infer<typeof envSchema>;

/** Provider mode is rejected, not silently downgraded, so no request is ever "accidentally live". */
export function assertProviderIsSafe(env: Env): void {
  if (env.AIR_QUALITY_PROVIDER !== "demo") {
    throw new Error(
      `AIR_QUALITY_PROVIDER="${env.AIR_QUALITY_PROVIDER}" is not enabled in this build: ` +
        "live provider calls are unapproved (decision O-4). Use AIR_QUALITY_PROVIDER=demo.",
    );
  }
}

export function assertAiConfigIsComplete(env: Env): void {
  if (env.AI_ENABLED && !env.GEMINI_API_KEY) {
    throw new Error("AI_ENABLED=true requires GEMINI_API_KEY. No AI call can start without it.");
  }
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
  return {
    area: env.DEMO_AREA,
    provider: env.AIR_QUALITY_PROVIDER,
    aiConfigured: env.AI_ENABLED && Boolean(env.GEMINI_API_KEY),
    model: env.AI_ENABLED ? env.GEMINI_MODEL : null,
    version: env.NEXT_PUBLIC_APP_VERSION,
  };
}
