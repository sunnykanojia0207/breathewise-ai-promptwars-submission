import { describe, expect, it } from "vitest";
import {
  ACH_MAX,
  ACH_MIN,
  DEFAULT_ACH,
  SIZING_FORMULA,
  purifierSizingInputSchema,
  purifierSizingSchema,
  roomSchema,
} from "@/contracts/indoor";
import { INDOOR_SIZING_BASIS, INDOOR_SIZING_SOURCE, clampAch, sizePurifier } from "@/domain/indoor";

const room = { lengthM: 4, widthM: 3, heightM: 2.8 };

function available(result: ReturnType<typeof sizePurifier>) {
  if (result.state !== "available") throw new Error("expected a sizing result");
  return result;
}

function absence(input: unknown) {
  const result = sizePurifier(input as Parameters<typeof sizePurifier>[0]);
  if (result.state !== "unavailable") throw new Error("expected an absence");
  return result;
}

const numbersIn = (value: unknown): number[] =>
  typeof value === "number"
    ? [value]
    : value && typeof value === "object"
      ? Object.values(value).flatMap(numbersIn)
      : [];

describe("clampAch — the documented policy", () => {
  it("keeps a value inside 1–12 unchanged", () => {
    for (const value of [1, 2.5, 4.9, 7.25, 12]) expect(clampAch(value)).toBe(value);
  });

  it("clamps a finite value below 1 up to 1", () => {
    for (const value of [0, 0.5, 0.999, -5]) expect(clampAch(value)).toBe(ACH_MIN);
  });

  it("clamps a finite value above 12 down to 12", () => {
    for (const value of [12.001, 15, 99, 1000]) expect(clampAch(value)).toBe(ACH_MAX);
  });

  it("replaces a non-finite value with the documented 4.9 base", () => {
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(clampAch(value)).toBe(DEFAULT_ACH);
    }
  });

  it("always returns a finite number", () => {
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY, -Infinity, 0, -1, 99]) {
      expect(Number.isFinite(clampAch(value))).toBe(true);
    }
  });
});

describe("purifier sizing — ACH inputs reach the clamp, not a validation error", () => {
  const cases: { ach: number; expectedAch: number; clamped: boolean }[] = [
    { ach: 0, expectedAch: ACH_MIN, clamped: true },
    { ach: 0.5, expectedAch: ACH_MIN, clamped: true },
    { ach: 1, expectedAch: ACH_MIN, clamped: false },
    { ach: 4.9, expectedAch: DEFAULT_ACH, clamped: false },
    { ach: 12, expectedAch: ACH_MAX, clamped: false },
    { ach: 15, expectedAch: ACH_MAX, clamped: true },
    { ach: 0, expectedAch: ACH_MIN, clamped: true },
    { ach: Number.NaN, expectedAch: DEFAULT_ACH, clamped: true },
    { ach: Number.POSITIVE_INFINITY, expectedAch: DEFAULT_ACH, clamped: true },
  ];

  it("sizes with the clamped rate and flags the change", () => {
    for (const { ach, expectedAch, clamped } of cases) {
      const result = available(sizePurifier({ room, ach }));
      expect(result.ach).toBe(expectedAch);
      expect(result.achClamped).toBe(clamped);
      expect(result.requiredCadr).toBeCloseTo(
        Math.round(result.volumeM3 * expectedAch * 100) / 100,
        2,
      );
    }
  });

  it("uses the documented base and no clamp flag when ACH is simply missing", () => {
    const result = available(sizePurifier({ room }));
    expect(result.ach).toBe(DEFAULT_ACH);
    expect(result.achClamped).toBe(false);
    expect(result.requiredCadr).toBe(164.64);
  });

  it("computes volume as length × width × height, rounded to two decimals", () => {
    expect(available(sizePurifier({ room })).volumeM3).toBe(33.6);
    expect(
      available(sizePurifier({ room: { lengthM: 0.5, widthM: 0.5, heightM: 0.5 } })).volumeM3,
    ).toBe(0.13);
  });

  it("never reports an invalid ACH as missing room dimensions", () => {
    for (const ach of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 0, 15, 99]) {
      const result = sizePurifier({ room, ach });
      expect(result.state).toBe("available");
    }
    // a non-number ACH is not a request at all: the room is still usable
    const nonNumber = sizePurifier({ room, ach: "6" as unknown as number });
    expect(nonNumber.state).toBe("available");
    if (nonNumber.state !== "available") throw new Error("expected sizing");
    expect(nonNumber.ach).toBe(DEFAULT_ACH);
    expect(nonNumber.achClamped).toBe(false);
  });
});

describe("purifier sizing — room absences are separate facts", () => {
  it("returns an absence when no room is given", () => {
    const result = absence({});
    expect(result.reason).toBe("insufficient_input");
    expect(result.missing).toBe("room-dimensions");
    expect(result.limitationCodes).toContain("not-a-measurement");
  });

  it("never invents a room, a volume or a zero", () => {
    expect(JSON.stringify(sizePurifier({}))).not.toMatch(/volumeM3|requiredCadr|"value":0|NaN/);
  });

  it("treats a missing argument as an absent room rather than a crash", () => {
    const result = absence(null);
    expect(result.missing).toBe("room-dimensions");
    expect(result.reason).toBe("insufficient_input");
  });

  it("refuses zero, negative, too small and over-limit dimensions", () => {
    for (const bad of [
      { lengthM: 0, widthM: 3, heightM: 2.8 },
      { lengthM: -4, widthM: 3, heightM: 2.8 },
      { lengthM: 0.4, widthM: 3, heightM: 2.8 },
      { lengthM: 21, widthM: 3, heightM: 2.8 },
    ]) {
      expect(absence({ room: bad }).missing).toBe("room-dimensions");
    }
  });

  it("refuses NaN, infinity and a partial room", () => {
    for (const bad of [
      { lengthM: Number.NaN, widthM: 3, heightM: 2.8 },
      { lengthM: Number.POSITIVE_INFINITY, widthM: 3, heightM: 2.8 },
      { lengthM: 4, widthM: 3 },
    ]) {
      expect(absence({ room: bad }).missing).toBe("room-dimensions");
    }
  });

  it("keeps a bad room an absence even when the ACH is also unusable", () => {
    const result = absence({ room: { lengthM: 0, widthM: 3, heightM: 2.8 }, ach: Number.NaN });
    expect(result.missing).toBe("room-dimensions");
  });
});

describe("purifier sizing — formula, source and limits", () => {
  it("states the formula and both units literally", () => {
    const result = available(sizePurifier({ room }));
    expect(result.formula).toEqual(SIZING_FORMULA);
    expect(result.formula.expression).toBe(
      "CADR (m³/h) = room volume (m³) × ACH (air changes per hour)",
    );
    expect(result.formula.volumeUnit).toBe("m³");
    expect(result.formula.cadrUnit).toBe("m³/h");
  });

  it("cites the publication its URL actually points at", () => {
    const result = available(sizePurifier({ room }));
    expect(result.source).toEqual(INDOOR_SIZING_SOURCE);
    expect(result.source.title).toBe("Guide to Air Cleaners in the Home (2nd edition)");
    expect(result.source.url).toBe(
      "https://www.epa.gov/indoor-air-quality-iaq/guide-air-cleaners-home",
    );
  });

  it("labels the 4.9 base as its own derivation from the EPA table", () => {
    const basis = INDOOR_SIZING_BASIS;
    expect(basis).toMatch(/4\.875/);
    expect(basis).toMatch(/8-foot ceiling/i);
    expect(basis).toMatch(/not an EPA target/i);
    expect(basis).toMatch(/not an exact AHAM value/i);
    expect(basis).toMatch(/assumption the reader can change/i);
    expect(basis).toMatch(/never an indoor air-quality reading/i);
  });

  it("names the assumption and the arithmetic in the limitation codes", () => {
    const result = available(sizePurifier({ room }));
    expect(result.limitationCodes).toEqual(
      expect.arrayContaining([
        "sizing-arithmetic",
        "ach-assumption",
        "not-a-measurement",
        "single-room",
      ]),
    );
    expect(result.basis).toBe(INDOOR_SIZING_BASIS);
  });

  it("describes itself as arithmetic, never as measured air quality", () => {
    const serialised = JSON.stringify(sizePurifier({ room })).toLowerCase();
    expect(serialised).not.toMatch(/measured|µg|safe/);
    expect(serialised).toContain("not-a-measurement");
  });
});

describe("purifier sizing — contract conformance", () => {
  it("validates in both states against the strict output schema", () => {
    expect(purifierSizingSchema.safeParse(sizePurifier({ room })).success).toBe(true);
    expect(purifierSizingSchema.safeParse(sizePurifier({})).success).toBe(true);
  });

  it("accepts out-of-range ACH at the shape level because the clamp owns it", () => {
    expect(purifierSizingInputSchema.safeParse({ room, ach: 0.4 }).success).toBe(true);
    expect(purifierSizingInputSchema.safeParse({ room, ach: 15 }).success).toBe(true);
    expect(purifierSizingInputSchema.safeParse({ room, ach: 4.9 }).success).toBe(true);
  });

  it("still rejects a non-numeric ACH, a bad room and unknown fields", () => {
    expect(purifierSizingInputSchema.safeParse({ room, ach: "6" }).success).toBe(false);
    expect(purifierSizingInputSchema.safeParse({ room: { lengthM: 0.4 } }).success).toBe(false);
    expect(purifierSizingInputSchema.safeParse({ room, cadr: 200 }).success).toBe(false);
    expect(roomSchema.safeParse({ ...room, lengthM: 20.01 }).success).toBe(false);
  });

  it("emits no NaN or Infinity in either state", () => {
    for (const result of [
      sizePurifier({ room }),
      sizePurifier({ room, ach: Number.NaN }),
      sizePurifier({ room, ach: Number.POSITIVE_INFINITY }),
      sizePurifier({}),
    ]) {
      for (const value of numbersIn(result)) expect(Number.isFinite(value)).toBe(true);
    }
  });

  it("is deterministic for identical input", () => {
    expect(sizePurifier({ room, ach: 5 })).toEqual(sizePurifier({ room, ach: 5 }));
    expect(JSON.stringify(sizePurifier({ room }))).toBe(JSON.stringify(sizePurifier({ room })));
  });
});
