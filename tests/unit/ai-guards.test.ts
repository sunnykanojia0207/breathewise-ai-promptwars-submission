import { describe, expect, it } from "vitest";
import { guardAnswer, scanNumbers, type GuardBundle } from "@/services/ai/guards";

/**
 * Guards are the last line between a candidate answer and a rendered sentence.
 * Each test names the specific failure the fallback selector will use, because a
 * generic rejection would make the fallback wrong too.
 */

const briefingBundle: GuardBundle = {
  workflow: "briefing",
  items: [
    { id: "aq.current", scope: "aq", value: 86, unit: "µg/m³" },
    { id: "aq.peak", scope: "aq", value: 71, unit: "µg/m³" },
    { id: "band.current", scope: "band" },
    { id: "rule.ventilate_before_peak", scope: "rule" },
    { id: "rule.close_windows_during_peak", scope: "rule" },
  ],
};

function briefingAnswer(over: Record<string, unknown> = {}) {
  return {
    summary: "Air sits in the moderate band this morning and eases later.",
    meaning: "The band is indicative: reference categories on a forecast.",
    actions: [
      { ruleId: "ventilate_before_peak", sentence: "Air the rooms before the evening rise." },
    ],
    limitation: "Regional model grid, not a ward or building measurement.",
    evidenceIds: ["aq.current", "band.current"],
    ...over,
  };
}

describe("scanNumbers", () => {
  it("reads a value with and without a unit", () => {
    expect(scanNumbers("it is 86 today")).toEqual([{ raw: "86", value: 86, unit: null }]);
    expect(scanNumbers("it is 86 µg/m³ today")).toEqual([{ raw: "86", value: 86, unit: "µg/m³" }]);
  });

  it("ignores pollutant names, averaging periods and clock times", () => {
    expect(scanNumbers("PM2.5 over a 24-hour average at 15:00")).toEqual([]);
    expect(scanNumbers("published three-hourly, twelve hours ahead")).toEqual([]);
  });

  it("keeps a comma-grouped value readable", () => {
    expect(scanNumbers("the fare is 1,20,000 INR")).toEqual([
      { raw: "1,20,000", value: 120000, unit: "INR" },
    ]);
  });
});

describe("guardAnswer — evidence", () => {
  it("accepts an answer that cites the bundle", () => {
    const result = guardAnswer(briefingBundle, briefingAnswer());
    expect(result.ok).toBe(true);
  });

  it("rejects an id the bundle does not contain", () => {
    const result = guardAnswer(
      briefingBundle,
      briefingAnswer({ evidenceIds: ["aq.current", "aq.unknown"] }),
    );
    expect(result).toEqual({ ok: false, failures: ["evidence_unknown"] });
  });

  it("rejects a duplicated id (the schema refuses it first; the guard refuses it too)", () => {
    // The contract marks `evidenceIds` unique, so the schema catches this before the
    // guard runs. The guard keeps its own check as defence in depth for any workflow
    // whose schema does not carry that refinement.
    const result = guardAnswer(
      briefingBundle,
      briefingAnswer({ evidenceIds: ["aq.current", "aq.current"] }),
    );
    expect(result).toEqual({ ok: false, failures: ["schema_invalid"] });
    const copilot = guardAnswer(
      { workflow: "copilot", items: [{ id: "aq.current", scope: "aq", value: 86, unit: "µg/m³" }] },
      {
        directAnswer: "The next twelve hours stay in the moderate band across the region.",
        why: [],
        limitation: "This is a forecast on a regional model grid.",
        evidenceIds: ["aq.current", "aq.current"],
      },
    );
    expect(copilot.ok).toBe(false);
  });

  it("rejects an id from a scope this workflow may not cite", () => {
    const bundle: GuardBundle = {
      workflow: "briefing",
      items: [
        ...briefingBundle.items,
        { id: "journey.exposure.a", scope: "journey", value: 240, unit: "µg/m³·min" },
      ],
    };
    const result = guardAnswer(
      bundle,
      briefingAnswer({ evidenceIds: ["aq.current", "journey.exposure.a"] }),
    );
    expect(result).toEqual({ ok: false, failures: ["evidence_foreign_scope"] });
  });

  it("rejects a rule the bundle did not supply", () => {
    const result = guardAnswer(
      briefingBundle,
      briefingAnswer({
        actions: [{ ruleId: "buy_a_purifier_today", sentence: "Buy a purifier today." }],
      }),
    );
    expect(result).toEqual({ ok: false, failures: ["evidence_unknown"] });
  });
});

describe("guardAnswer — numbers and units", () => {
  it("accepts 86, 86.0 and 86 µg/m³ for a bundle value of 86 µg/m³", () => {
    for (const summary of [
      "The regional value is 86 this morning and eases later.",
      "The regional value is 86.0 this morning and eases later.",
      "The regional value is 86 µg/m³ this morning and eases later.",
      "The regional value is 86 ug/m3 this morning and eases later.",
    ]) {
      expect(guardAnswer(briefingBundle, briefingAnswer({ summary })).ok, summary).toBe(true);
    }
  });

  it("rejects a number that is not in the bundle", () => {
    const result = guardAnswer(
      briefingBundle,
      briefingAnswer({ summary: "The regional value is 92 this morning and eases later." }),
    );
    expect(result).toEqual({ ok: false, failures: ["numeric_not_in_bundle"] });
  });

  it("rejects a bundle number written with the wrong unit", () => {
    const result = guardAnswer(
      briefingBundle,
      briefingAnswer({ summary: "The regional value is 86 ppb this morning and eases later." }),
    );
    expect(result).toEqual({ ok: false, failures: ["unit_mismatch"] });
  });

  it("checks every field, not just the summary", () => {
    const result = guardAnswer(
      briefingBundle,
      briefingAnswer({ limitation: "Regional model grid reading 99, not a measurement." }),
    );
    expect(result).toEqual({ ok: false, failures: ["numeric_not_in_bundle"] });
  });
});

describe("guardAnswer — workflow-specific structure", () => {
  it("rejects an indoor order that is not a permutation of its steps", () => {
    const bundle: GuardBundle = {
      workflow: "indoor-coach",
      items: [
        { id: "rule.no-incense", scope: "rule" },
        { id: "rule.ventilate-when-cleaner", scope: "rule" },
        { id: "indoor.no-incense", scope: "indoor" },
      ],
    };
    const answer = {
      opening: "Start with the sources you control indoors, then ventilate later.",
      priorityOrder: ["no-incense"],
      steps: [
        { ruleId: "no-incense", sentence: "Skip incense this evening." },
        { ruleId: "ventilate-when-cleaner", sentence: "Open the windows in the cleanest window." },
      ],
      limitation: "Guidance only: no indoor sensor reading is used.",
      evidenceIds: ["indoor.no-incense"],
    };
    expect(guardAnswer(bundle, answer)).toEqual({ ok: false, failures: ["priority_mismatch"] });
  });

  it("rejects a what-if answer whose dimensions are not exactly the three", () => {
    const bundle: GuardBundle = {
      workflow: "what-if",
      items: [{ id: "aq.current", scope: "aq", value: 86, unit: "µg/m³" }],
    };
    const answer = {
      headline: "A later start moves both journeys off the evening peak.",
      tradeoffs: [
        { dimension: "exposure", sentence: "The exposure estimate falls with the later window." },
        { dimension: "emissions", sentence: "Not available: no factor is cited for this mode." },
        { dimension: "overall", sentence: "Overall the later option is better." },
      ],
      caveat: "Journey exposure is a model estimate, not a measurement.",
      evidenceIds: ["aq.current"],
    };
    expect(guardAnswer(bundle, answer)).toEqual({ ok: false, failures: ["schema_invalid"] });
  });

  it("accepts a complete copilot refusal", () => {
    const result = guardAnswer(
      { workflow: "copilot", items: [{ id: "aq.current", scope: "aq", value: 86, unit: "µg/m³" }] },
      {
        refusal: {
          reason: "street_level_precision",
          redirects: ["Open the regional coverage note", "Use today's band and its limitation"],
        },
      },
    );
    expect(result.ok).toBe(true);
  });

  it("rejects a refusal with one redirect and a hybrid answer with both shapes", () => {
    const bundle: GuardBundle = {
      workflow: "copilot",
      items: [{ id: "aq.current", scope: "aq", value: 86, unit: "µg/m³" }],
    };
    expect(
      guardAnswer(bundle, {
        refusal: { reason: "outside_scope", redirects: ["Only one redirect"] },
      }),
    ).toEqual({ ok: false, failures: ["schema_invalid"] });
    expect(
      guardAnswer(bundle, {
        directAnswer: "The next twelve hours stay in the moderate band across the region.",
        why: [],
        limitation: "This is a forecast on a regional model grid.",
        evidenceIds: ["aq.current"],
        refusal: {
          reason: "outside_scope",
          redirects: ["Open the indoor plan", "Open the regional note"],
        },
      }),
    ).toEqual({ ok: false, failures: ["schema_invalid"] });
  });

  it("rejects a non-object candidate without throwing", () => {
    expect(guardAnswer(briefingBundle, "not an answer")).toEqual({
      ok: false,
      failures: ["schema_invalid"],
    });
    expect(guardAnswer(briefingBundle, null)).toEqual({ ok: false, failures: ["schema_invalid"] });
  });
});

describe("clock expressions are time, not concentrations (Phase 2A)", () => {
  // A legitimate sentence about when to go outside was rejected because "5 am" was
  // scanned as the number 5 and 5 is not in the bundle. Times are stripped; values
  // are not.
  const accepted = [
    "Go out around 5 am, before the traffic rises.",
    "Go out around 5 a.m. tomorrow.",
    "Go out around 5 PM if you can.",
    "The cleanest window is at 05:00.",
    "The cleanest window is at 5:30.",
    "Go out by 5 o'clock.",
    "सुबह 5 बजे बाहर निकलें।",
    "The forecast for 27 November looks calmer.",
  ];

  for (const sentence of accepted) {
    it(`does not treat a time as a value: ${sentence}`, () => {
      expect(scanNumbers(sentence)).toEqual([]);
    });
  }

  it("still rejects an invented concentration in the same sentence", () => {
    const answer = briefingAnswer({
      summary: "Air is moderate at 5 am, well below 1234 µg/m³ later.",
    });
    const result = guardAnswer(briefingBundle, answer);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.failures).toContain("numeric_not_in_bundle");
  });

  it("accepts a bundle value written beside a clock time", () => {
    const answer = briefingAnswer({
      summary: "Air is 86 µg/m³ now and eases by 5 pm, before the evening rise.",
    });
    expect(guardAnswer(briefingBundle, answer).ok).toBe(true);
  });
});

describe("evidence identifiers stay out of prose (Phase 3)", () => {
  it("rejects an answer whose sentence prints an evidence id", () => {
    const answer = briefingAnswer({
      meaning: "The cleanest window is modeled with an id of aq.peak inside the bundle.",
    });
    const result = guardAnswer(briefingBundle, answer);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.failures).toContain("identifier_leak");
  });

  it("rejects a rule id printed in a sentence", () => {
    const answer = briefingAnswer({
      limitation: "See rule.ventilate_before_peak for the timing.",
    });
    const result = guardAnswer(briefingBundle, answer);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.failures).toContain("identifier_leak");
  });

  it("accepts ids where they belong: evidenceIds and actions[].ruleId", () => {
    expect(guardAnswer(briefingBundle, briefingAnswer()).ok).toBe(true);
  });

  it("rejects a raw ISO timestamp in a sentence", () => {
    // The bundle carries display times, so a timestamp in prose was invented.
    const answer = briefingAnswer({
      meaning: "The reading applies at 2026-11-28T15:30:00.000Z.",
    });
    const result = guardAnswer(briefingBundle, answer);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.failures).toContain("identifier_leak");
  });

  it("accepts the display time the bundle actually carries", () => {
    const answer = briefingAnswer({ meaning: "The reading applies at 21:00 IST today." });
    expect(guardAnswer(briefingBundle, answer).ok).toBe(true);
  });

  it("does not mistake a pollutant name for an identifier", () => {
    const answer = briefingAnswer({
      meaning: "PM2.5 is the pollutant behind the band, and PM10 is reported beside it.",
    });
    expect(guardAnswer(briefingBundle, answer).ok).toBe(true);
  });
});

describe("identifiers are not values (Phase 6)", () => {
  // "aq.pm2_5" carries the digit 2 and "aq.o3" the digit 3. Scanning the whole
  // answer object made citing a PM2.5 or ozone item fail numeric_not_in_bundle.
  const bundle: GuardBundle = {
    workflow: "briefing",
    items: [
      { id: "aq.current", scope: "aq", value: 86, unit: "µg/m³" },
      { id: "aq.pm2_5", scope: "aq", value: 86, unit: "µg/m³" },
      { id: "aq.o3", scope: "aq", value: 121, unit: "µg/m³" },
      { id: "band.current", scope: "band" },
      { id: "rule.ventilate_before_peak", scope: "rule" },
    ],
  };

  it("accepts an answer that cites an id containing a digit", () => {
    const answer = {
      summary: "Fine particles and ozone are both described in the supplied evidence.",
      meaning: "The band is indicative, and the grid is regional.",
      actions: [{ ruleId: "ventilate_before_peak", sentence: "Air the rooms before the rise." }],
      limitation: "Regional model grid, not a ward measurement.",
      evidenceIds: ["aq.pm2_5", "aq.o3", "band.current"],
    };
    expect(guardAnswer(bundle, answer).ok).toBe(true);
  });

  it("still rejects a number in the prose", () => {
    const answer = {
      summary: "Fine particles sit near 92 µg/m³ this morning across the area.",
      meaning: "The band is indicative, and the grid is regional.",
      actions: [{ ruleId: "ventilate_before_peak", sentence: "Air the rooms before the rise." }],
      limitation: "Regional model grid, not a ward measurement.",
      evidenceIds: ["aq.pm2_5"],
    };
    const result = guardAnswer(bundle, answer);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.failures).toContain("numeric_not_in_bundle");
  });
});

describe("pollutant codes are names, not values (Phase 6)", () => {
  it("does not scan the digits inside a pollutant code", () => {
    expect(scanNumbers("The current reading is 52.5 µg/m³ of pm2_5 and no2 is low.")).toEqual([
      { raw: "52.5", value: 52.5, unit: "µg/m³" },
    ]);
    expect(scanNumbers("no2, so2 and o3 are reported beside PM10")).toEqual([]);
  });

  it("accepts a prose reading that names its pollutant by code", () => {
    const bundle: GuardBundle = {
      workflow: "briefing",
      items: [
        { id: "aq.current", scope: "aq", value: 52.5, unit: "µg/m³" },
        { id: "aq.pm2_5", scope: "aq", value: 52.5, unit: "µg/m³" },
        { id: "band.current", scope: "band" },
        { id: "rule.ventilate_before_peak", scope: "rule" },
      ],
    };
    const answer = {
      summary: "The current reading is 52.5 µg/m³ of pm2_5 in the regional grid.",
      meaning: "The band is indicative, and the grid is regional.",
      actions: [{ ruleId: "ventilate_before_peak", sentence: "Air the rooms before the rise." }],
      limitation: "Regional model grid, not a ward measurement.",
      evidenceIds: ["aq.pm2_5", "band.current"],
    };
    expect(guardAnswer(bundle, answer).ok).toBe(true);
  });
});

describe("display times scan to nothing (R1)", () => {
  // The bundle now carries "28 Nov 2026, 21:00 IST". The year inside it used to be
  // scanned as a concentration, so an answer quoting the time it was given failed.
  const times = [
    "28 Nov 2026, 21:00 IST",
    "The reading applies at 28 Nov 2026, 21:00 IST.",
    "05:00 IST",
    "5:30 PM",
    "28 Nov 2026",
    "20 Nov 2026",
    "1999 and 2026 are years, not readings",
  ];
  for (const text of times) {
    it(`finds no value in: ${text}`, () => {
      expect(scanNumbers(text)).toEqual([]);
    });
  }

  it("accepts a bundle value written beside a display time", () => {
    const answer = briefingAnswer({
      meaning: "At 28 Nov 2026, 21:00 IST the reading is 86 µg/m³ in the regional grid.",
    });
    expect(guardAnswer(briefingBundle, answer).ok).toBe(true);
  });

  it("still rejects an unsupported concentration next to a display time", () => {
    const answer = briefingAnswer({
      meaning: "At 28 Nov 2026, 21:00 IST the reading is 123 µg/m³ in the regional grid.",
    });
    const result = guardAnswer(briefingBundle, answer);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.failures).toContain("numeric_not_in_bundle");
  });
});

describe("pollutant names in Devanagari (R2)", () => {
  const hindiBundle: GuardBundle = {
    workflow: "briefing",
    items: [
      { id: "aq.current", scope: "aq", value: 52.5, unit: "µg/m³" },
      { id: "aq.pm2_5", scope: "aq", value: 52.5, unit: "µg/m³" },
      { id: "band.current", scope: "band" },
      { id: "rule.ventilate_before_peak", scope: "rule" },
    ],
  };

  it("does not scan the digits inside a Devanagari pollutant name", () => {
    expect(scanNumbers("पीएम2.5 का स्तर 52.5 µg/m³ है")).toEqual([
      { raw: "52.5", value: 52.5, unit: "µg/m³" },
    ]);
    expect(scanNumbers("पीएम 2.5 और पीएम10 दोनों बताए गए हैं")).toEqual([]);
    expect(scanNumbers("पीएम 10 भी शामिल है")).toEqual([]);
  });

  it("accepts a valid Hindi answer that names पीएम2.5", () => {
    const answer = {
      summary: "आज पीएम2.5 का स्तर 52.5 µg/m³ है और हवा क्षेत्रीय मॉडल ग्रिड से आँकी गई है।",
      meaning: "यह बैंड सांकेतिक है और ग्रिड क्षेत्रीय है।",
      actions: [{ ruleId: "ventilate_before_peak", sentence: "शिखर से पहले कमरे हवादार करें।" }],
      limitation: "क्षेत्रीय मॉडल ग्रिड, किसी वार्ड का मापन नहीं।",
      evidenceIds: ["aq.pm2_5", "band.current"],
    };
    expect(guardAnswer(hindiBundle, answer).ok).toBe(true);
  });

  it("still rejects an invented concentration in Hindi", () => {
    const answer = {
      summary: "आज पीएम2.5 का स्तर 97 µg/m³ है और हवा क्षेत्रीय मॉडल ग्रिड से आँकी गई है।",
      meaning: "यह बैंड सांकेतिक है और ग्रिड क्षेत्रीय है।",
      actions: [{ ruleId: "ventilate_before_peak", sentence: "शिखर से पहले कमरे हवादार करें।" }],
      limitation: "क्षेत्रीय मॉडल ग्रिड, किसी वार्ड का मापन नहीं।",
      evidenceIds: ["aq.pm2_5", "band.current"],
    };
    const result = guardAnswer(hindiBundle, answer);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.failures).toContain("numeric_not_in_bundle");
  });

  it("keeps the English pollutant forms working", () => {
    expect(scanNumbers("PM2.5 and pm2_5 and PM 10 are names")).toEqual([]);
  });
});

describe("Indoor Coach never prints internals (Fix B)", () => {
  const coachBundle: GuardBundle = {
    workflow: "indoor-coach",
    items: [
      { id: "indoor.ventilate_before_peak", scope: "indoor" },
      { id: "rule.ventilate_before_peak", scope: "rule" },
      { id: "band.current", scope: "band" },
    ],
  };
  const ruleId = "ventilate_before_peak";

  function coachAnswer(over: Record<string, unknown> = {}) {
    return {
      opening: "These steps are guidance for a room this app cannot measure.",
      priorityOrder: [ruleId],
      steps: [{ ruleId, sentence: "Open the windows on both sides before the evening rise." }],
      limitation: "No indoor sensor was used, so nothing here is a measurement.",
      evidenceIds: ["indoor.ventilate_before_peak", "band.current"],
      ...over,
    };
  }

  it("accepts a normal answer", () => {
    expect(guardAnswer(coachBundle, coachAnswer()).ok).toBe(true);
  });

  it("rejects an evidence id printed in the prose", () => {
    const result = guardAnswer(
      coachBundle,
      coachAnswer({ opening: "Apply indoor.ventilate_before_peak to this room today." }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.failures).toContain("identifier_leak");
  });

  it("rejects a JSON path printed in the prose", () => {
    const result = guardAnswer(
      coachBundle,
      coachAnswer({ limitation: "See steps[0].ruleId for the order this plan uses." }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.failures).toContain("identifier_leak");
  });

  it("rejects a schema field name printed in the prose", () => {
    const result = guardAnswer(
      coachBundle,
      coachAnswer({ opening: "The priorityOrder above follows the supplied tier order." }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.failures).toContain("identifier_leak");
  });

  it("still rejects an unsupported numerical claim", () => {
    const result = guardAnswer(
      coachBundle,
      coachAnswer({
        steps: [{ ruleId, sentence: "Open the windows to cut exposure by 45 percent." }],
      }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.failures).toContain("numeric_not_in_bundle");
  });
});

describe("Briefing summary length (Fix C)", () => {
  it("accepts a concise summary", () => {
    const answer = briefingAnswer({ summary: "Air is moderate now and eases by the evening." });
    expect(guardAnswer(briefingBundle, answer).ok).toBe(true);
  });

  it("rejects a summary over 480 characters, which the schema owns", () => {
    const answer = briefingAnswer({
      summary: `${"Air stays moderate across the supplied forecast window. ".repeat(12)}`,
    });
    const result = guardAnswer(briefingBundle, answer);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.failures).toContain("schema_invalid");
  });

  it("accepts exactly 480 characters and rejects 481", () => {
    const at = (n: number) => "Air stays moderate today. ".repeat(30).slice(0, n);
    expect(guardAnswer(briefingBundle, briefingAnswer({ summary: at(480) })).ok).toBe(true);
    const over = guardAnswer(briefingBundle, briefingAnswer({ summary: at(481) }));
    expect(over.ok).toBe(false);
    if (!over.ok) expect(over.failures).toContain("schema_invalid");
  });
});
