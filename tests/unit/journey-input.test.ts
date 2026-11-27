import { describe, expect, it } from "vitest";
import { journeyCompareInputSchema } from "@/contracts/journey";
import { indiaDateTime } from "@/domain/journey";
import {
  buildJourneyInput,
  emptyJourneyForm,
  type JourneyFormState,
} from "@/features/journeys/journey-input";

const BASE: JourneyFormState = {
  date: "2026-11-20",
  time: "14:45",
  distanceKm: "4.2",
  minutes: "30",
  modes: ["walk", "bus"],
  fares: {},
};

function withForm(patch: Partial<JourneyFormState>): JourneyFormState {
  return { ...BASE, ...patch };
}

function errorsFor(form: JourneyFormState) {
  const result = buildJourneyInput(form);
  if (result.ok) throw new Error("expected the form to be rejected");
  return result.errors;
}

describe("journey form → request body", () => {
  it("encodes the typed India-local hour with an explicit offset", () => {
    const result = buildJourneyInput(BASE);
    if (!result.ok) throw new Error("expected a valid body");
    expect(result.input.departureAt).toBe("2026-11-20T14:45:00+05:30");
    expect(journeyCompareInputSchema.parse(result.input)).toEqual(result.input);
  });

  it("keeps the typed hour regardless of the reader's own timezone", () => {
    // The builder never calls `new Date(y, m, d, h, m)`, so the same form produces
    // the same instant in every browser. Cross-checked against a decimal hour.
    const result = buildJourneyInput(withForm({ time: "00:05" }));
    if (!result.ok) throw new Error("expected a valid body");
    expect(result.input.departureAt).toBe("2026-11-20T00:05:00+05:30");
    expect(indiaDateTime(result.input.departureAt)).toEqual({
      date: "2026-11-20",
      time: "00:05",
    });
  });

  it("accepts a fractional distance with a comma or a dot", () => {
    const dot = buildJourneyInput(withForm({ distanceKm: "4.5" }));
    const comma = buildJourneyInput(withForm({ distanceKm: "4,5" }));
    if (!dot.ok || !comma.ok) throw new Error("expected valid bodies");
    expect(dot.input.distanceKm).toBe(4.5);
    expect(comma.input.distanceKm).toBe(4.5);
  });

  it("omits the duration when the field is blank, instead of sending 0", () => {
    const result = buildJourneyInput(withForm({ minutes: "" }));
    if (!result.ok) throw new Error("expected a valid body");
    expect(result.input.minutes).toBeUndefined();
    expect("minutes" in result.input).toBe(false);
  });

  it("omits the fares map when no fare was typed", () => {
    const result = buildJourneyInput(BASE);
    if (!result.ok) throw new Error("expected a valid body");
    expect("fares" in result.input).toBe(false);
  });

  it("keeps a zero fare: walking is free, and 0 is a value, not a blank", () => {
    const result = buildJourneyInput(withForm({ fares: { walk: "0", bus: "15" } }));
    if (!result.ok) throw new Error("expected a valid body");
    expect(result.input.fares).toEqual({ walk: 0, bus: 15 });
  });

  it("drops fares for modes that are not part of the comparison", () => {
    const result = buildJourneyInput(withForm({ fares: { car: "250", bus: "15" } }));
    if (!result.ok) throw new Error("expected a valid body");
    expect(result.input.fares).toEqual({ bus: 15 });
  });

  it("reports every missing answer at once", () => {
    const errors = errorsFor({ ...emptyJourneyForm(), date: "", time: "", distanceKm: "" });
    expect(errors.map((error) => error.field)).toEqual(["date", "time", "distance", "modes"]);
  });

  it("rejects a calendar date that does not exist", () => {
    const errors = errorsFor(withForm({ date: "2026-02-30" }));
    expect(errors).toEqual([{ field: "date", messageKey: "journeys.error.dateInvalid" }]);
  });

  it("rejects a date or time of the wrong shape", () => {
    expect(errorsFor(withForm({ date: "20/11/2026" }))[0]?.messageKey).toBe(
      "journeys.error.dateInvalid",
    );
    expect(errorsFor(withForm({ time: "2:45 pm" }))[0]?.messageKey).toBe(
      "journeys.error.timeInvalid",
    );
  });

  it("rejects a distance outside 0.1–100 km", () => {
    expect(errorsFor(withForm({ distanceKm: "0" }))[0]?.messageKey).toBe(
      "journeys.error.distanceRange",
    );
    expect(errorsFor(withForm({ distanceKm: "100.1" }))[0]?.messageKey).toBe(
      "journeys.error.distanceRange",
    );
    expect(errorsFor(withForm({ distanceKm: "abc" }))[0]?.messageKey).toBe(
      "journeys.error.distanceRequired",
    );
  });

  it("rejects a duration that is fractional, negative or too long", () => {
    expect(errorsFor(withForm({ minutes: "7.5" }))[0]?.messageKey).toBe(
      "journeys.error.durationInvalid",
    );
    expect(errorsFor(withForm({ minutes: "-5" }))[0]?.messageKey).toBe(
      "journeys.error.durationRange",
    );
    expect(errorsFor(withForm({ minutes: "721" }))[0]?.messageKey).toBe(
      "journeys.error.durationRange",
    );
    expect(errorsFor(withForm({ minutes: "abc" }))[0]?.messageKey).toBe(
      "journeys.error.durationInvalid",
    );
  });

  it("requires two to four distinct modes", () => {
    expect(errorsFor(withForm({ modes: ["walk"] }))[0]?.messageKey).toBe(
      "journeys.error.modesTooFew",
    );
    expect(
      errorsFor(withForm({ modes: ["walk", "cycle", "bus", "train", "metro"] }))[0]?.messageKey,
    ).toBe("journeys.error.modesTooMany");
    expect(errorsFor(withForm({ modes: ["bus", "bus"] }))[0]?.messageKey).toBe(
      "journeys.error.modesDuplicate",
    );
  });

  it("rejects a fare outside 0–10,000 and names the mode", () => {
    const errors = errorsFor(withForm({ fares: { bus: "10001" } }));
    expect(errors).toEqual([
      { field: "fares", mode: "bus", messageKey: "journeys.error.fareRange" },
    ]);
  });

  it("accepts the boundaries the contract accepts", () => {
    const result = buildJourneyInput({
      date: "2026-11-20",
      time: "14:45",
      distanceKm: "100",
      minutes: "720",
      modes: ["walk", "cycle", "bus", "train"],
      fares: { bus: "10000" },
    });
    if (!result.ok) throw new Error("expected a valid body");
    expect(result.input.distanceKm).toBe(100);
    expect(result.input.minutes).toBe(720);
    expect(result.input.fares?.bus).toBe(10000);
  });
});
