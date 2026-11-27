import { z } from "zod";

/**
 * Zod runs its own `allowsEval()` capability probe — `new Function("")` — the
 * first time it parses in the browser. A strict `script-src` without
 * `'unsafe-eval'` (docs/SECURITY.md §3) blocks that probe. Zod catches the
 * error and falls back to its non-evaluating parser, so behaviour is already
 * correct, but the browser still reports a `script-src` violation on every
 * page, which contradicts the project's zero-violation standard.
 *
 * Zod documents `jitless` for exactly this environment. It disables only the
 * code-generation fast path and returns identical parse results; it is not a
 * security relaxation, and it removes the probe entirely instead of permitting
 * `eval`.
 *
 * Browser-only on purpose: the server has no CSP to satisfy, and leaving the
 * server on the default path keeps server-side behaviour unchanged.
 */
if (typeof window !== "undefined") {
  z.config({ jitless: true });
}
