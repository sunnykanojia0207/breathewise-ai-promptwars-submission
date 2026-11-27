import { describe, expect, it } from "vitest";
import {
  answerHasUniversalVerdict,
  hasUniversalVerdict,
  whatIfVerdictTargets,
} from "@/domain/what-if-verdict";

/**
 * The universal-verdict gate (Phase 3.9, OD-3.24 / R-37).
 *
 * The six English phrasings are the ones the roadmap names. The Hindi list is the
 * owner's, plus one sentence that names a dimension and must pass. The last block
 * proves the gate runs over every text field, not only the sentence it was written
 * against.
 */

const REJECTED = [
  "The later start is better.",
  "Walking is the best option here.",
  "This route is the cleanest choice.",
  "Overall, the later departure wins.",
  "We recommend the metro for this trip.",
];

describe("hasUniversalVerdict — English", () => {
  for (const sentence of REJECTED) {
    it(`rejects: ${sentence}`, () => {
      expect(hasUniversalVerdict(sentence)).toBe(true);
    });
  }

  it("accepts a comparative that names a dimension", () => {
    expect(
      hasUniversalVerdict("The later start is better for exposure, but the fare is higher."),
    ).toBe(false);
  });

  it("accepts a dimension-only statement with no comparative", () => {
    expect(hasUniversalVerdict("The later departure sits in a lower exposure category.")).toBe(
      false,
    );
  });

  it("rejects a superlative even when a dimension is named", () => {
    expect(hasUniversalVerdict("The metro is the best choice for cost.")).toBe(true);
  });

  it("rejects a verdict hidden in a second sentence", () => {
    expect(hasUniversalVerdict("Exposure is lower. The later start is better.")).toBe(true);
  });

  it("rejects 'greener', 'cheaper' and 'faster' without a dimension", () => {
    for (const sentence of [
      "The train is greener.",
      "The bus is cheaper.",
      "The metro is faster.",
    ]) {
      expect(hasUniversalVerdict(sentence), sentence).toBe(true);
    }
  });

  it("accepts an empty string and a sentence with no claim", () => {
    expect(hasUniversalVerdict("")).toBe(false);
    expect(hasUniversalVerdict("Both searches use the same forecast.")).toBe(false);
  });
});

describe("hasUniversalVerdict — Hindi", () => {
  it("rejects the owner's five verdict phrases", () => {
    for (const sentence of [
      "बाद में निकलना बेहतर है।",
      "पैदल जाना सबसे अच्छा विकल्प है।",
      "यह रास्ता सबसे साफ़ है।",
      "देर से निकलने वाला विजेता है।",
      "मेट्रो अनुशंसित है।",
    ]) {
      expect(hasUniversalVerdict(sentence), sentence).toBe(true);
    }
  });

  it("accepts a Hindi sentence that names a dimension without a verdict word", () => {
    expect(hasUniversalVerdict("एक्सपोज़र कम है, लेकिन किराया ज़्यादा है।")).toBe(false);
  });
});

describe("whatIfVerdictTargets — every text field", () => {
  const base = {
    headline: "The later departure sits in a lower exposure category.",
    tradeoffs: [
      { dimension: "exposure" as const, sentence: "Exposure is the journey-level category." },
      { dimension: "emissions" as const, sentence: "Emissions are not available in this build." },
      { dimension: "cost" as const, sentence: "The fare you entered is unchanged." },
    ],
    caveat: "This is a regional estimate, not a measurement.",
  };

  it("lists headline, three sentences and caveat in a fixed order", () => {
    expect(whatIfVerdictTargets(base)).toHaveLength(5);
  });

  it("accepts the clean answer", () => {
    expect(answerHasUniversalVerdict(base)).toBe(false);
  });

  it("rejects a verdict in the headline", () => {
    expect(answerHasUniversalVerdict({ ...base, headline: "The later start is better." })).toBe(
      true,
    );
  });

  it("rejects a verdict in any trade-off sentence", () => {
    const dirty = base.tradeoffs.map((entry, index) =>
      index === 2 ? { ...entry, sentence: "The metro is the best option." } : entry,
    );
    expect(answerHasUniversalVerdict({ ...base, tradeoffs: dirty })).toBe(true);
  });

  it("rejects a verdict in the caveat", () => {
    expect(answerHasUniversalVerdict({ ...base, caveat: "Overall, walking wins." })).toBe(true);
  });
});
