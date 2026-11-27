import "server-only";
import type { OpenMeteoResponse } from "@/contracts/open-meteo";
import type { AreaCoordinates } from "@/services/air-quality/locations";
import {
  fetchOpenMeteo,
  type FetchOpenMeteoOptions,
  type OpenMeteoFetchFailure,
  type OpenMeteoFetchResult,
} from "@/services/air-quality/open-meteo/client";

/**
 * Bounded server-side cache for the provider response.
 *
 * Purpose: one upstream request per area per window, not one per page view, per
 * interaction or per visitor. Open-Meteo updates its air-quality model hourly, so
 * a 30-minute window is conservative — it never serves a value the provider
 * would not still be serving, and it cuts the call volume by orders of magnitude.
 *
 * Scope: process memory. On a long-lived server this is a real cache; on a
 * serverless platform it is a per-instance cache, which still collapses bursts
 * into one upstream call per instance. Nothing here is persisted, so a cold start
 * simply fetches again — the failure mode is "slightly more requests", never
 * "stale data presented as live".
 *
 * Provenance: the cache stores the payload *and* the retrieval time, and reports
 * `cached` so the snapshot can label a served-from-cache value differently from a
 * fresh one. A cache hit is never reported as a new provider response.
 */

export const OPEN_METEO_CACHE_TTL_MS = 30 * 60 * 1000;

export interface CacheEntry {
  payload: OpenMeteoResponse;
  retrievedAt: string;
}

export interface CacheHit {
  status: "hit";
  entry: CacheEntry;
  ageMs: number;
}

export interface CacheMiss {
  status: "miss";
}

export type CacheLookup = CacheHit | CacheMiss;

interface StoredEntry extends CacheEntry {
  storedAtMs: number;
}

export interface OpenMeteoCache {
  /** Reads a still-valid entry; expired entries are dropped, never served. */
  lookup(areaId: string, nowMs: number): CacheLookup;
  /** Stores a successful payload. A failure never overwrites a good entry. */
  store(areaId: string, entry: CacheEntry, nowMs: number): void;
  clear(): void;
  /** Test/observability hook. */
  size(): number;
}

export function createOpenMeteoCache(ttlMs: number = OPEN_METEO_CACHE_TTL_MS): OpenMeteoCache {
  const entries = new Map<string, StoredEntry>();

  return {
    lookup(areaId, nowMs) {
      const entry = entries.get(areaId);
      if (!entry) return { status: "miss" };
      const ageMs = nowMs - entry.storedAtMs;
      if (ageMs >= ttlMs) {
        entries.delete(areaId);
        return { status: "miss" };
      }
      return {
        status: "hit",
        entry: { payload: entry.payload, retrievedAt: entry.retrievedAt },
        ageMs,
      };
    },
    store(areaId, entry, nowMs) {
      entries.set(areaId, { ...entry, storedAtMs: nowMs });
    },
    clear() {
      entries.clear();
    },
    size() {
      return entries.size;
    },
  };
}

/** The process-wide instance. Tests build their own with a short TTL. */
export const openMeteoCache = createOpenMeteoCache();

export interface CachedFetchSuccess {
  ok: true;
  payload: OpenMeteoResponse;
  retrievedAt: string;
  /** `live` = fetched now; `cached` = served from the bounded cache. */
  origin: "live" | "cached";
  cacheAgeMs: number;
}

export type CachedFetchResult = CachedFetchSuccess | OpenMeteoFetchFailure;

const inFlight = new Map<string, Promise<OpenMeteoFetchResult>>();

/**
 * Cache-aware fetch with single-flight.
 *
 * Concurrent callers for the same area share one upstream request, so a burst of
 * page loads cannot multiply into a burst of provider calls.
 */
export async function getOpenMeteoData(
  area: AreaCoordinates,
  options: FetchOpenMeteoOptions & { cache?: OpenMeteoCache; nowMs?: number } = {},
): Promise<CachedFetchResult> {
  const cache = options.cache ?? openMeteoCache;
  const nowMs = options.nowMs ?? Date.now();

  const cached = cache.lookup(area.id, nowMs);
  if (cached.status === "hit") {
    return {
      ok: true,
      payload: cached.entry.payload,
      retrievedAt: cached.entry.retrievedAt,
      origin: "cached",
      cacheAgeMs: cached.ageMs,
    };
  }

  const key = area.id;
  let pending = inFlight.get(key);
  if (!pending) {
    pending = fetchOpenMeteo(area, options).finally(() => {
      inFlight.delete(key);
    });
    inFlight.set(key, pending);
  }

  const result = await pending;
  if (!result.ok) return result;

  cache.store(area.id, { payload: result.payload, retrievedAt: result.retrievedAt }, nowMs);
  return { ...result, origin: "live", cacheAgeMs: 0 };
}

/** Test hook: forget any in-flight request so suites cannot leak state. */
export function resetOpenMeteoCache(): void {
  openMeteoCache.clear();
  inFlight.clear();
}
