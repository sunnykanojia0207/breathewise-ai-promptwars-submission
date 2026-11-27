import { z } from "zod";

/**
 * AI consent contract (Phase 3.4, OD-3.5, ADR-030).
 *
 * Two independent answers, both `false` until the reader says otherwise:
 *
 *  - `aiNarration` — may an AI narrator write the explanation at all?
 *  - `shareHouseholdContext` — may the closed household answers (never a name, an
 *    address, a diagnosis or an account) be included in the context bundle?
 *
 * They are separate because a reader can reasonably want one without the other,
 * and the context builder attaches household facts only when **both** are true.
 * The record is browser-local, versioned and strictly validated; an unknown shape
 * is discarded rather than repaired.
 */

export const CONSENT_VERSION = 1;
export const CONSENT_KEY = "bw.v1.consent";

const isoDateTime = z.string().min(20).max(32);

export const consentSchema = z
  .object({
    v: z.literal(CONSENT_VERSION),
    savedAt: isoDateTime,
    aiNarration: z.boolean(),
    shareHouseholdContext: z.boolean(),
  })
  .strict();

export type Consent = z.infer<typeof consentSchema>;

export interface ConsentDraft {
  aiNarration: boolean;
  shareHouseholdContext: boolean;
}

export const DEFAULT_CONSENT_DRAFT: ConsentDraft = {
  aiNarration: false,
  shareHouseholdContext: false,
};

export function parseConsent(value: unknown): Consent | null {
  if (!value || typeof value !== "object") return null;
  const parsed = consentSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** True only when both answers are on — the single condition for household context. */
export function mayShareHouseholdContext(consent: ConsentDraft): boolean {
  return consent.aiNarration && consent.shareHouseholdContext;
}
