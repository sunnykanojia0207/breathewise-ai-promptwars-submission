import "server-only";

/**
 * Server-side entry point for the deterministic fallback (Phase 3.5).
 *
 * The composition itself moved to `src/domain/ai-fallback.ts`, because the trust
 * surfaces render fallback text and UI code may not import a service. This module
 * exists so the route and the pipeline keep one import path, and so the
 * `server-only` guarantee still covers anything server-side that pulls it in.
 */

export {
  buildFallback,
  fallbackText,
  FALLBACK_CODE_KEYS,
  FALLBACK_WORKFLOW_KEYS,
  type FallbackAnswer,
  type FallbackInput,
} from "@/domain/ai-fallback";
