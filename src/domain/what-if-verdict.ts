/**
 * The universal-verdict gate (Phase 3.9, ADR-038, OD-3.24).
 *
 * `whatIfAnswerSchema` makes a *score*, a *rank*, a *winner field* or a *recommended
 * option* impossible to express. It cannot stop a sentence from asserting the same
 * thing in prose — that is R-37, and this module is the narrow gate the roadmap asks
 * for. It is **not** a semantic validator, a sentiment classifier or a safety filter;
 * it is a keyword rule with a listed vocabulary, and it deliberately errs towards the
 * deterministic fallback.
 *
 * The rule, in two lines:
 *
 *  - a **superlative or verdict** word (`best`, `cleanest`, `recommended`, `wins`, …,
 *    and the Hindi list below) rejects the answer wherever it appears, because a
 *    superlative is a verdict about the whole option, not about one dimension;
 *  - an **English comparative** (`better`, `cheaper`, `faster`, …) rejects the answer
 *    unless the same sentence names a comparison dimension (`exposure`, `emissions`,
 *    `cost`, `fare`, …), so "better for exposure" passes and "the later start is
 *    better" does not.
 *
 * Hindi verdict words are always rejected. Devanagari has no word boundary the regex
 * engine can use reliably, and a Hindi comparative tied to a dimension cannot be told
 * apart from a verdict without real language analysis — so the guard takes the
 * conservative branch and the fallback (which never ranks anything) answers instead.
 *
 * Sentences are checked one at a time on purpose: `"Better for exposure. Walk is the
 * best choice."` must still be rejected, and it is.
 */

/** Words that are a verdict on their own. Latin script, matched with boundaries. */
const SUPERLATIVE =
  /\b(best|cleanest|greenest|healthiest|safest|optimal|optimum|ideal|winner|wins|winning|recommend(?:ed|ation|s)?|superior|unbeatable|number\s+one)\b/i;

/** Comparatives that need a named dimension in the same sentence. */
const COMPARATIVE = /\b(better|worse|safer|cheaper|faster|greener|healthier)\b/i;

/** A dimension named in the same sentence, in the reader's English wording. */
const DIMENSION = /\b(exposure|emissions?|cost|costs|fare|fares|price|prices|minutes?|time)\b/i;

/**
 * Hindi verdict vocabulary. Plain substring matching: `बेहतर` appears inside
 * `सबसे बेहतर`, and every one of these is a verdict rather than a dimension claim.
 */
const HINDI_VERDICTS = [
  "बेहतर",
  "सबसे अच्छा",
  "सबसे अच्छी",
  "सबसे साफ़",
  "सबसे साफ",
  "सबसे बेहतर",
  "सर्वोत्तम",
  "विजेता",
  "अनुशंसित",
  "सिफ़ारिश",
  "सिफारिश",
] as const;

const SENTENCE_SPLIT = /[.!?।]+/;

/** `true` when any sentence in `text` asserts a universal verdict. */
export function hasUniversalVerdict(text: string): boolean {
  for (const raw of text.split(SENTENCE_SPLIT)) {
    const sentence = raw.trim();
    if (sentence.length === 0) continue;
    if (SUPERLATIVE.test(sentence)) return true;
    if (HINDI_VERDICTS.some((word) => sentence.includes(word))) return true;
    if (COMPARATIVE.test(sentence) && !DIMENSION.test(sentence)) return true;
  }
  return false;
}

/** Every text field of a what-if answer, in a fixed order. */
export function whatIfVerdictTargets(answer: {
  headline: string;
  tradeoffs: readonly { sentence: string }[];
  caveat: string;
}): string[] {
  return [answer.headline, ...answer.tradeoffs.map((entry) => entry.sentence), answer.caveat];
}

/**
 * The guard's single question. Pure, synchronous and log-free: the caller records
 * only the failure name (`universal_verdict`), never the sentence.
 */
export function answerHasUniversalVerdict(answer: {
  headline: string;
  tradeoffs: readonly { sentence: string }[];
  caveat: string;
}): boolean {
  return whatIfVerdictTargets(answer).some(hasUniversalVerdict);
}
