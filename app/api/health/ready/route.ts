import { NextResponse } from "next/server";
import { getEnv, getPublicConfig } from "@/lib/env";

export const dynamic = "force-dynamic";

/**
 * Readiness: can this process serve an honest request?
 *
 * - environment valid (fail fast on a bad provider or model id);
 * - provider mode is `demo` (a live provider needs O-4 approval);
 * - AI is reported, never required: `ai.configured=false` is a healthy Phase 1 state.
 */
export function GET() {
  try {
    const env = getEnv();
    const config = getPublicConfig(env);

    return NextResponse.json(
      {
        status: "ready",
        checks: {
          env: "ok",
          provider: { mode: config.provider, liveCalls: "disabled" },
          ai: {
            configured: config.aiConfigured,
            model: config.model,
            note: config.aiConfigured
              ? "AI phase configuration present; no call is made by this endpoint."
              : "AI phase not configured — expected before the AI phase.",
          },
          dataSource: { kind: "fixtures", area: config.area, demoProvenance: "synthetic" },
        },
        timestamp: new Date().toISOString(),
      },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (error) {
    return NextResponse.json(
      {
        status: "not_ready",
        checks: { env: "invalid" },
        error: error instanceof Error ? error.message : "Unknown environment error",
        timestamp: new Date().toISOString(),
      },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
}
