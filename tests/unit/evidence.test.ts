import { describe, expect, it } from "vitest";
import {
  countPresent,
  hasNumericValue,
  isAbsent,
  isPresent,
  type EvidenceValue,
} from "@/domain/evidence";

const base = {
  sourceId: "test",
  sourceLabel: "Test source",
  observedAt: "2026-11-20T05:30:00.000Z",
  retrievedAt: "2026-11-20T05:34:00.000Z",
  resolution: "regional model grid",
  interval: "1 h mean" as const,
  confidence: "medium" as const,
  isDemo: true,
  demoProvenance: "synthetic" as const,
  limitations: ["not street level"],
};

const present: EvidenceValue<number> = {
  ...base,
  state: "present",
  kind: "modelled",
  value: 62,
  unit: "µg/m³",
};

const absent: EvidenceValue<number> = {
  ...base,
  state: "absent",
  reason: "no_verified_factor",
};

describe("evidence", () => {
  it("narrows present values and exposes the number", () => {
    expect(isPresent(present)).toBe(true);
    expect(isAbsent(present)).toBe(false);
    if (isPresent(present)) {
      expect(present.value).toBe(62);
      expect(present.unit).toBe("µg/m³");
      expect(present.kind).toBe("modelled");
    }
  });

  it("keeps an absence typed with a reason code and no value", () => {
    expect(isAbsent(absent)).toBe(true);
    expect(absent).not.toHaveProperty("value");
    if (isAbsent(absent)) {
      expect(absent.reason).toBe("no_verified_factor");
    }
  });

  it("only numeric values pass the numeric guard (qualitative never renders as a number)", () => {
    expect(hasNumericValue(present)).toBe(true);
    expect(hasNumericValue(absent)).toBe(false);
    const qualitative: EvidenceValue<string> = {
      ...base,
      state: "present",
      kind: "estimated",
      value: "higher",
      unit: "",
    };
    expect(hasNumericValue(qualitative)).toBe(false);
  });

  it("counts present values for coverage summaries", () => {
    expect(countPresent([present, absent, present])).toBe(2);
    expect(countPresent([])).toBe(0);
  });
});
