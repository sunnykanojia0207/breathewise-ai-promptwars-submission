import "server-only";
import { z } from "zod";

/**
 * Supported areas and their coordinates.
 *
 * **Why a table and not request parameters.** The provider builds a URL that it
 * fetches server-side. If a caller could choose latitude/longitude, the route
 * would become a general-purpose SSRF/URL-fetch primitive with a fixed host. It
 * therefore accepts an *area id* from a closed list and nothing else; the
 * coordinates are constants in this file and are validated like any other input
 * (AGENTS.md §5.3: coarse location only, never a coordinate from the browser).
 */

export const areaCoordinatesSchema = z
  .object({
    id: z.string().regex(/^[a-z][a-z0-9-]{1,30}$/),
    label: z.string().min(2).max(40),
    latitude: z.number().finite().min(-90).max(90),
    longitude: z.number().finite().min(-180).max(180),
    timezone: z.string().min(3).max(64),
  })
  .strict();

export type AreaCoordinates = z.infer<typeof areaCoordinatesSchema>;

/** One coarse city centre. A ~0.4° model grid cell, never a ward or a street. */
export const SUPPORTED_AREAS: Readonly<Record<string, AreaCoordinates>> = {
  mumbai: Object.freeze(
    areaCoordinatesSchema.parse({
      id: "mumbai",
      label: "Mumbai",
      latitude: 19.076,
      longitude: 72.8777,
      timezone: "Asia/Kolkata",
    }),
  ),
};

export const SUPPORTED_AREA_IDS = Object.keys(SUPPORTED_AREAS);

/** Returns `null` for anything outside the closed list — no synthesis on request. */
export function resolveArea(areaId: string): AreaCoordinates | null {
  return Object.prototype.hasOwnProperty.call(SUPPORTED_AREAS, areaId)
    ? (SUPPORTED_AREAS[areaId] ?? null)
    : null;
}
