import { createHash } from "node:crypto";

/**
 * Canonical JSON and content ids.
 *
 * Keys are sorted and `undefined` is dropped, so two structurally equal inputs
 * always produce one string — which is what lets a context bundle, a cache key and
 * an eval recording agree on identity without ever comparing raw user input.
 *
 * Deliberately free of `server-only`: the eval harness and the tests use it, and
 * nothing here is sensitive on its own. It exposes a hash, never a reversible key.
 */

export function canonicalise(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map(canonicalise).join(",") + "]";
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record)
    .filter((key) => record[key] !== undefined)
    .sort();
  return (
    "{" + keys.map((key) => JSON.stringify(key) + ":" + canonicalise(record[key])).join(",") + "}"
  );
}

/** Short, stable content id. Never reversible and never a credential. */
export function contentId(value: unknown, length = 32): string {
  return createHash("sha256").update(canonicalise(value)).digest("hex").slice(0, length);
}
