import { z } from "zod";
import { isPlanItemId } from "@/domain/plan";

/**
 * Plan check-state contract (docs/DATABASE.md §3, ADR-027).
 *
 * The record stores the minimum needed to restore a check-in and nothing else:
 * no forecast point, no AQI, no band, no evidence, no confidence, no copy, no
 * household answer, no note. Strict and versioned, so an unknown shape is
 * discarded rather than half-read.
 *
 * "done" means the reader reported doing it. It is not a measurement and it does
 * not assert that anything improved.
 */

export const PLAN_LEDGER_VERSION = 1;
export const PLAN_LEDGER_TIME_ZONE = "Asia/Kolkata";
export const PLAN_ITEM_STATUSES = ["done", "not-done"] as const;

export type PlanItemStatus = (typeof PLAN_ITEM_STATUSES)[number];

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** `YYYY-MM-DD` plus a real calendar day: `2026-02-30` is rejected. */
export const planDateSchema = z
  .string()
  .regex(DATE_ONLY, "must be a YYYY-MM-DD date")
  .refine((value) => {
    const [year, month, day] = value.split("-").map(Number) as [number, number, number];
    const stamp = Date.UTC(year, month - 1, day);
    const round = new Date(stamp);
    return (
      round.getUTCFullYear() === year &&
      round.getUTCMonth() === month - 1 &&
      round.getUTCDate() === day
    );
  }, "must be a real calendar date");

const timestamp = z
  .string()
  .refine((value) => !Number.isNaN(Date.parse(value)), "must be a valid ISO timestamp");

export const planLedgerEntrySchema = z
  .object({
    itemId: z.string().refine(isPlanItemId, "must be a known plan action"),
    status: z.enum(PLAN_ITEM_STATUSES),
    updatedAt: timestamp,
  })
  .strict();

export const planLedgerSchema = z
  .object({
    v: z.literal(PLAN_LEDGER_VERSION),
    date: planDateSchema,
    timeZone: z.literal(PLAN_LEDGER_TIME_ZONE),
    entries: z
      .array(planLedgerEntrySchema)
      .max(12)
      .refine(
        (entries) => new Set(entries.map((entry) => entry.itemId)).size === entries.length,
        "one entry per plan action",
      ),
  })
  .strict();

export type PlanLedgerEntry = z.infer<typeof planLedgerEntrySchema>;
export type PlanLedger = z.infer<typeof planLedgerSchema>;

export function parsePlanLedger(raw: unknown): PlanLedger | null {
  const parsed = planLedgerSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}
