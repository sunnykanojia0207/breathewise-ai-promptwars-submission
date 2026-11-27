"use client";

import { useEffect, useState } from "react";

/**
 * Which model is configured, asked of the server instead of hardcoded (Phase 3.5).
 *
 * `/api/health/ready` already reports `checks.ai.{configured,model}`, and it is the
 * only place that knows: `getPublicConfig()` returns `model: null` whenever
 * `AI_ENABLED` is false. The UI therefore cannot claim a model exists in a build
 * that cannot call one, and it cannot drift when a model id changes.
 *
 * One request per page load, cached in module scope: a badge in five places still
 * asks once. Nothing here sends user data — it is a GET with no parameters.
 */

export interface AiRuntimeStatus {
  state: "loading" | "ready" | "error";
  configured: boolean;
  model: string | null;
}

const LOADING: AiRuntimeStatus = { state: "loading", configured: false, model: null };
const UNKNOWN: AiRuntimeStatus = { state: "error", configured: false, model: null };

let cached: Promise<AiRuntimeStatus> | null = null;

interface ReadyBody {
  checks?: { ai?: { configured?: unknown; model?: unknown } };
}

/** Parsed defensively: an unexpected shape is `error`, never a guessed model id. */
export function parseAiStatus(body: unknown): AiRuntimeStatus {
  const ai = (body as ReadyBody | null)?.checks?.ai;
  const configured = ai?.configured === true;
  const model = typeof ai?.model === "string" && ai.model.length > 0 ? ai.model : null;
  return { state: "ready", configured: configured && model !== null, model };
}

async function loadAiStatus(): Promise<AiRuntimeStatus> {
  try {
    const response = await fetch("/api/health/ready", {
      method: "GET",
      headers: { accept: "application/json" },
      cache: "no-store",
    });
    if (!response.ok) return UNKNOWN;
    return parseAiStatus(await response.json());
  } catch {
    return UNKNOWN;
  }
}

export function fetchAiStatus(): Promise<AiRuntimeStatus> {
  cached ??= loadAiStatus();
  return cached;
}

/** Test hook: forget the cached probe between cases. */
export function resetAiStatusForTests(): void {
  cached = null;
}

export function useAiStatus(): AiRuntimeStatus {
  const [status, setStatus] = useState<AiRuntimeStatus>(LOADING);

  useEffect(() => {
    let alive = true;
    void fetchAiStatus().then((next) => {
      if (alive) setStatus(next);
    });
    return () => {
      alive = false;
    };
  }, []);

  return status;
}
