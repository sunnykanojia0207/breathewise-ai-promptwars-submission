import { describe, expect, it } from "vitest";
import {
  ALLOWED,
  PLANTED,
  numericTokens,
  scanCopy,
  scanData,
  scanSource,
  selfTest,
} from "@/../scripts/verify-honesty";

/**
 * The honesty gate (Phase 3.10).
 *
 * The product rule: every rendered number is an `EvidenceValue`, a formula or a
 * documented constant with a citation. These tests prove the detectors catch a planted
 * claim in JSX, in copy and in data, that they accept interpolations (which is how real
 * values travel), and that the real tree is clean.
 */

describe("ALLOWED — every documented constant justifies itself", () => {
  it("gives each entry a reason and a citation", () => {
    for (const entry of ALLOWED) {
      expect(entry.token, entry.token).toMatch(/^\d[\d,]*(\.\d+)?$/);
      expect(entry.reason.length, entry.token).toBeGreaterThan(8);
      expect(entry.citation.length, entry.token).toBeGreaterThan(4);
    }
  });

  it("has no duplicate token", () => {
    const tokens = ALLOWED.map((entry) => entry.token);
    expect(new Set(tokens).size).toBe(tokens.length);
  });

  it("contains no plausible measurement", () => {
    // A concentration, a forecast point or a fare must never be allowlisted.
    for (const measurement of ["58", "62", "64", "71", "66", "54", "47", "92", "148"]) {
      expect(
        ALLOWED.some((entry) => entry.token === measurement),
        measurement,
      ).toBe(false);
    }
  });
});

describe("numericTokens", () => {
  it("removes placeholders, URLs, citation dates and publication years", () => {
    expect(numericTokens("{count} µg/m³ at {time}")).toEqual([]);
    expect(numericTokens("See https://ai.google.dev/gemini-api/docs/pricing for details.")).toEqual(
      [],
    );
    expect(numericTokens("checked 25 November 2026")).toEqual([]);
    expect(numericTokens("checked 25 नवंबर 2026")).toEqual([]);
    expect(numericTokens("WHO guidelines (2021)")).toEqual([]);
  });

  it("keeps a real claim visible", () => {
    expect(numericTokens("PM2.5 is 92 µg/m³")).toEqual(["2.5", "92"]);
    expect(numericTokens("Air quality is 148 µg/m³ today.")).toEqual(["148"]);
  });
});

describe("scanSource", () => {
  it("rejects a literal number in rendered JSX", () => {
    const findings = scanSource(PLANTED.source);
    expect(findings).toHaveLength(1);
    expect(findings[0]?.file).toBe("planted/bad.tsx");
    expect(findings[0]?.rule).toBe("rendered-number");
    expect(findings[0]?.detail).toContain("92");
    expect(findings[0]?.line).toBe(1);
  });

  it("accepts interpolation and a documented constant", () => {
    const findings = scanSource([
      {
        path: "clean.tsx",
        source: [
          "export const A = () => (",
          "  <p>PM2.5 is {value} µg/m³</p>",
          ");",
          "export const B = () => <p>Air changes per hour start at 4.9.</p>;",
        ].join("\n"),
      },
    ]);
    expect(findings).toEqual([]);
  });
});

describe("scanCopy", () => {
  it("rejects a hard-typed reading in a dictionary value", () => {
    const findings = scanCopy(PLANTED.copy);
    expect(findings).toHaveLength(1);
    expect(findings[0]?.rule).toBe("copy-number");
    expect(findings[0]?.detail).toContain("148");
    expect(findings[0]?.line).toBe(1);
  });

  it("accepts placeholders, units and documented thresholds", () => {
    const findings = scanCopy([
      {
        path: "clean.json",
        source: JSON.stringify({
          "a.value": "{value} µg/m³ at {time}",
          "a.threshold": "PM2.5 is measured over 24 hours; the band is indicative.",
          "a.range": "Duration must be between 0 and 720 minutes.",
        }),
      },
    ]);
    expect(findings).toEqual([]);
  });
});

describe("scanData", () => {
  it("rejects a fixture without provenance", () => {
    const findings = scanData(PLANTED.data);
    expect(findings.some((finding) => finding.detail.includes("basis"))).toBe(true);
    expect(findings.some((finding) => finding.detail.includes("source"))).toBe(true);
  });

  it("rejects a reference file that names no source", () => {
    const findings = scanData([
      { path: "data/reference/actions.json", source: JSON.stringify({ actions: [] }) },
    ]);
    expect(findings).toHaveLength(1);
    expect(findings[0]?.rule).toBe("data-provenance");
  });
});

describe("self-test — the planted examples are caught in memory", () => {
  it("detects rendered, copy and data examples without writing a file", () => {
    const result = selfTest();
    expect(result.caught).toEqual({ rendered: true, copy: true, data: true });
  });
});

describe("the real tree", () => {
  it("has no untraceable numeric claim", async () => {
    const { realTreeFindings } = await import("@/../scripts/verify-honesty");
    expect(realTreeFindings()).toEqual([]);
  });
});
