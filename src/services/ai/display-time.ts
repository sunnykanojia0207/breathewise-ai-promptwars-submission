/**
 * The bundle carries the time a reader could be shown, never a machine timestamp.
 *
 * A live Copilot answer copied the bundle's raw ISO `at` verbatim ("at
 * 2026-11-28T15:30:00.000Z"). A model can only copy what it is given, so the
 * conversion happens once, at the bundle boundary (`src/services/ai/context.ts`),
 * and every workflow inherits it.
 *
 * `Asia/Kolkata` (`DISPLAY_TIME_ZONE`) is a fixed +05:30 offset with no daylight
 * saving, so plain arithmetic is exact and no locale data is needed on the server.
 */

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** `2026-11-28T15:30:00.000Z` → `28 Nov 2026, 21:00 IST`. Idempotent. */
export function displayTime(value: string): string {
  const ms = Date.parse(value);
  // Not a timestamp (already a display time, or malformed): leave it to the schema.
  if (!Number.isFinite(ms)) return value;
  const ist = new Date(ms + IST_OFFSET_MS);
  const hh = String(ist.getUTCHours()).padStart(2, "0");
  const mm = String(ist.getUTCMinutes()).padStart(2, "0");
  return `${ist.getUTCDate()} ${MONTHS[ist.getUTCMonth()]} ${ist.getUTCFullYear()}, ${hh}:${mm} IST`;
}
