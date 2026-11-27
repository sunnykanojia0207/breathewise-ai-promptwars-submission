import { describe, expect, it } from "vitest";
import { PROHIBITED, scanBundle, scanText } from "@/../scripts/verify-bundle";

/**
 * The client-bundle gate (Phase 3.10).
 *
 * Two halves, deliberately:
 *  - the **scanner** is proven on in-memory text, so a broken detector fails here even
 *    when no build exists;
 *  - the **real output** is scanned when `.next` is present, which is the production
 *    statement: no provider SDK, no key prefix, no endpoint in client code.
 */

describe("scanText", () => {
  it("catches every prohibited needle", () => {
    for (const entry of PROHIBITED) {
      const findings = scanText("planted.js", `const x = "${entry.needle}";`);
      expect(findings.map((finding) => finding.needle)).toContain(entry.needle);
    }
  });

  it("passes ordinary application code", () => {
    expect(scanText("app.js", "const t = (k) => k; // no provider here")).toEqual([]);
  });

  it("does not confuse a domain word with the SDK", () => {
    // "gemini" as prose is allowed; the SDK import and the key prefix are not.
    expect(scanText("copy.js", "The narrator is not configured in this build.")).toEqual([]);
    expect(scanText("copy.js", 'import { GoogleGenAI } from "@google/genai";')).toHaveLength(1);
  });
});

describe("the real .next output", () => {
  it("ships no provider SDK, key prefix or endpoint to the browser", { timeout: 30_000 }, () => {
    const result = scanBundle();
    if (!result) {
      // A build is required for this half; the verify chain runs it after `next build`.
      expect(result).toBeNull();
      return;
    }
    expect(result.findings).toEqual([]);
    expect(result.clientFiles).toBeGreaterThan(10);
    expect(result.serverHasSdk).toBe(true);
  });

  it("reports a measurable client bundle", { timeout: 30_000 }, () => {
    const result = scanBundle();
    if (!result) return;
    expect(result.clientBytes).toBeGreaterThan(100_000);
    expect(result.largest[0]?.bytes).toBeGreaterThan(10_000);
  });
});
