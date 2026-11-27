import "server-only";
import {
  openMeteoErrorSchema,
  openMeteoResponseSchema,
  OPEN_METEO_ENDPOINT,
  OPEN_METEO_INDICES,
  OPEN_METEO_POLLUTANTS,
  type OpenMeteoResponse,
} from "@/contracts/open-meteo";
import type { AreaCoordinates } from "@/services/air-quality/locations";

/**
 * The one place that talks to Open-Meteo.
 *
 * Everything a network boundary needs is here and nowhere else:
 * a URL built from a fixed host plus the validated area's coordinates, a hard
 * timeout, no redirects, an allowlist check on the host we actually reached, and
 * a Zod parse of the body before any of it can become a number the product shows.
 *
 * Failure is typed and total: timeout, rate limit, provider error, HTTP error,
 * unparseable JSON and a schema mismatch are five different facts, and the caller
 * must be able to tell them apart (docs/SECURITY.md §3, AGENTS.md §5.11).
 */

export const OPEN_METEO_TIMEOUT_MS = 8_000;
export const OPEN_METEO_FORECAST_DAYS = 3;

export type OpenMeteoFailureCode =
  | "timeout"
  | "network"
  | "rate_limited"
  | "provider_error"
  | "http_client_error"
  | "http_server_error"
  | "invalid_json"
  | "invalid_payload";

export interface OpenMeteoFetchSuccess {
  ok: true;
  payload: OpenMeteoResponse;
  /** ISO 8601 — when *we* fetched it, not when the model produced it. */
  retrievedAt: string;
}

export interface OpenMeteoFetchFailure {
  ok: false;
  code: OpenMeteoFailureCode;
  /** Developer-facing; never rendered raw (docs/SECURITY.md §3). */
  detail: string;
  retryable: boolean;
  status: number | null;
}

export type OpenMeteoFetchResult = OpenMeteoFetchSuccess | OpenMeteoFetchFailure;

/** Fields requested from the provider, exactly as the challenge scope specifies. */
export const OPEN_METEO_CURRENT_FIELDS = [...OPEN_METEO_POLLUTANTS, ...OPEN_METEO_INDICES];
export const OPEN_METEO_HOURLY_FIELDS = ["pm2_5", "pm10", ...OPEN_METEO_INDICES] as const;

/**
 * Builds the request URL from constants only.
 *
 * `URL` + `URLSearchParams` do the encoding, so nothing the caller supplies can
 * reach the query string unescaped, and the host is a compile-time constant.
 */
export function buildAirQualityUrl(area: AreaCoordinates): URL {
  const url = new URL(OPEN_METEO_ENDPOINT);
  url.search = new URLSearchParams({
    latitude: area.latitude.toFixed(4),
    longitude: area.longitude.toFixed(4),
    current: OPEN_METEO_CURRENT_FIELDS.join(","),
    // The hourly block the product charts: PM2.5, PM10 and the two provider indices.
    hourly: [...OPEN_METEO_HOURLY_FIELDS].join(","),
    timezone: area.timezone,
    forecast_days: String(OPEN_METEO_FORECAST_DAYS),
  }).toString();
  return url;
}

function failure(
  code: OpenMeteoFailureCode,
  detail: string,
  retryable: boolean,
  status: number | null = null,
): OpenMeteoFetchFailure {
  return { ok: false, code, detail, retryable, status };
}

export interface FetchOpenMeteoOptions {
  now?: () => Date;
  timeoutMs?: number;
  /** Injectable for tests; production uses the platform `fetch`. */
  fetchImpl?: typeof fetch;
}

export async function fetchOpenMeteo(
  area: AreaCoordinates,
  options: FetchOpenMeteoOptions = {},
): Promise<OpenMeteoFetchResult> {
  const { now = () => new Date(), timeoutMs = OPEN_METEO_TIMEOUT_MS, fetchImpl = fetch } = options;
  const url = buildAirQualityUrl(area);

  let response: Response;
  try {
    response = await fetchImpl(url, {
      headers: { accept: "application/json" },
      // A redirect could move the request to a host we did not choose.
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    if (name === "TimeoutError" || name === "AbortError") {
      return failure("timeout", `Open-Meteo did not answer within ${timeoutMs} ms.`, true);
    }
    return failure(
      "network",
      `The air-quality provider could not be reached (${name || "network error"}).`,
      true,
    );
  }

  // Defence in depth: never accept a body from a host we did not ask for.
  let finalHost = "";
  try {
    finalHost = new URL(response.url || url.toString()).hostname;
  } catch {
    finalHost = "";
  }
  if (finalHost && finalHost !== url.hostname) {
    return failure("network", `Unexpected response host "${finalHost}".`, false);
  }

  const status = response.status;
  if (status === 429) {
    return failure(
      "rate_limited",
      "The provider rate-limited this request (HTTP 429).",
      true,
      status,
    );
  }
  if (status >= 500) {
    return failure("http_server_error", `The provider returned HTTP ${status}.`, true, status);
  }
  if (status >= 400) {
    // Open-Meteo answers 400 with `{ error: true, reason }` for a bad parameter.
    const body = await response.text().catch(() => "");
    let reason = "";
    try {
      const parsed = openMeteoErrorSchema.safeParse(JSON.parse(body));
      if (parsed.success) reason = ` ${parsed.data.reason}`;
    } catch {
      reason = "";
    }
    return failure(
      "http_client_error",
      `The provider returned HTTP ${status}.${reason}`,
      false,
      status,
    );
  }
  if (!response.ok) {
    return failure("http_client_error", `The provider returned HTTP ${status}.`, false, status);
  }

  const text = await response.text().catch(() => "");
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return failure("invalid_json", "The provider response was not valid JSON.", true, status);
  }

  const parsed = openMeteoResponseSchema.safeParse(json);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return failure(
      "invalid_payload",
      `The provider response did not match the expected schema (${first?.path.join(".") || "root"}: ${
        first?.message ?? "invalid"
      }).`,
      false,
      status,
    );
  }

  return { ok: true, payload: parsed.data, retrievedAt: now().toISOString() };
}
