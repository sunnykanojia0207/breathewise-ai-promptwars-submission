import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Liveness only: the process is running and can answer. It deliberately does not
 * touch the provider, the filesystem or any model, so it cannot fail for a
 * reason that belongs to readiness.
 */
export function GET() {
  return NextResponse.json(
    {
      status: "ok",
      service: "breathewise-ai",
      version: process.env.NEXT_PUBLIC_APP_VERSION ?? "0.1.0",
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    },
    { headers: { "cache-control": "no-store" } },
  );
}
