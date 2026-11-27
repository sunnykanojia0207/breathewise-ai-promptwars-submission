import "server-only";

import { createHash } from "node:crypto";
import {
  AI_PROMPT_VERSION,
  type AiLanguage,
  type AiStyle,
  type AiWorkflow,
} from "@/contracts/ai/shared";

/**
 * Answer cache (Phase 3.4).
 *
 * The key is a hash of the *context bundle id* plus the request options. It never
 * contains the raw question, a user id, a consent value, a household answer or a
 * ledger entry, and nothing reversible is stored: a cache row is a bundle id and a
 * validated answer. Household answers can still change the outcome — they change
 * the bundle id — but they are not written into the key itself.
 *
 * An entry lives for ten minutes. That is short enough that a stale model sentence
 * cannot outlive the freshness of the numbers it describes, and the cache is only
 * ever consulted after the same bundle has been built, so a changed value misses.
 */

export const AI_CACHE_TTL_MS = 10 * 60 * 1000;

export interface CacheKeyInput {
  workflow: AiWorkflow;
  bundleId: string;
  language: AiLanguage;
  style: AiStyle;
}

export function answerCacheKey(input: CacheKeyInput): string {
  return createHash("sha256")
    .update(
      [AI_PROMPT_VERSION, input.workflow, input.bundleId, input.language, input.style].join("|"),
    )
    .digest("hex")
    .slice(0, 40);
}

interface Entry {
  value: unknown;
  expiresAt: number;
}

const entries = new Map<string, Entry>();

export const aiCacheStats = { hits: 0, misses: 0, writes: 0 };

export function getCachedAnswer<T>(key: string, nowMs: number = Date.now()): T | null {
  const entry = entries.get(key);
  if (!entry) {
    aiCacheStats.misses += 1;
    return null;
  }
  if (entry.expiresAt <= nowMs) {
    entries.delete(key);
    aiCacheStats.misses += 1;
    return null;
  }
  aiCacheStats.hits += 1;
  return entry.value as T;
}

export function setCachedAnswer(key: string, value: unknown, nowMs: number = Date.now()): void {
  entries.set(key, { value, expiresAt: nowMs + AI_CACHE_TTL_MS });
  aiCacheStats.writes += 1;
}

export function resetAiCacheForTests(): void {
  entries.clear();
  aiCacheStats.hits = 0;
  aiCacheStats.misses = 0;
  aiCacheStats.writes = 0;
}

export function aiCacheSize(): number {
  return entries.size;
}
