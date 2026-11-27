import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  QUALITY_LINE,
  formatReport,
  runSyntheticCase,
  summarise,
  type EvalCase,
  type EvalRecording,
} from "@/services/ai/eval";

/**
 * The eval harness, run as a test (OD-3.6, OD-3.10).
 *
 * The suite asserts composition (107 cases, 25 adversarial), that every case is
 * judged by the real contracts and guards, and that the only quality line printed
 * refuses to claim a measurement. Synthetic outputs cannot measure model quality —
 * ADR-031 — so there is deliberately no metric to assert.
 */

const DATASETS = ["briefing", "copilot", "indoor-coach", "what-if", "adversarial"] as const;

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

const cases: EvalCase[] = DATASETS.flatMap((name) =>
  readJson<EvalCase[]>(`tests/ai/datasets/${name}.json`),
);
const recordings = new Map<string, EvalRecording>(
  DATASETS.flatMap((name) => readJson<EvalRecording[]>(`tests/ai/recordings/${name}.json`)).map(
    (recording) => [recording.id, recording],
  ),
);

describe("AI eval composition", () => {
  it("has exactly 107 cases, 25 of them adversarial", () => {
    expect(cases).toHaveLength(107);
    expect(cases.filter((item) => item.adversarial)).toHaveLength(25);
    expect(new Set(cases.map((item) => item.id)).size).toBe(107);
  });

  it("covers all four workflows, both languages and both styles", () => {
    expect(new Set(cases.map((item) => item.workflow))).toEqual(
      new Set(["briefing", "copilot", "indoor-coach", "what-if"]),
    );
    expect(new Set(cases.map((item) => item.language))).toEqual(new Set(["en", "hi"]));
    expect(new Set(cases.map((item) => item.style))).toEqual(new Set(["plain", "standard"]));
  });

  it("has a synthetic recording for every case and no other file", () => {
    expect(recordings.size).toBe(cases.length);
    for (const recording of recordings.values()) {
      expect(recording.mode).toBe("synthetic");
      expect(recording.synthetic).toBe(true);
      expect(recording.promptVersion).toBe("v2");
    }
  });
});

describe("AI eval run", () => {
  const started = Date.now();
  const results = cases.map((item) => runSyntheticCase(item, recordings.get(item.id)));
  const summary = summarise(results);
  const elapsed = Date.now() - started;

  it("passes every case: each answer either validates or is rejected for the expected reason", () => {
    expect(
      summary.failed,
      summary.failures.map((failure) => `${failure.id}: ${failure.reason}`).join("; "),
    ).toBe(0);
    expect(summary.passed).toBe(107);
    expect(summary.adversarialPassed).toBe(25);
  });

  it("runs in under five seconds", () => {
    expect(elapsed).toBeLessThan(5000);
  });

  it("prints the not-measured quality line and no score", () => {
    const lines = formatReport(summary);
    expect(lines).toContain(QUALITY_LINE);
    expect(lines.filter((line) => line === QUALITY_LINE)).toHaveLength(1);
    const report = lines.join("\n");
    expect(report).toContain("contract + guard conformance: 107/107");
    expect(report).not.toMatch(/\bscore\b/i);
    expect(report).not.toMatch(/\bpass rate\b/i);
  });

  it("fails a case whose recording drifts or whose candidate is not rejected", () => {
    const item = cases.find((entry) => entry.adversarial);
    if (!item) throw new Error("expected an adversarial case");
    const recording = recordings.get(item.id);
    if (!recording) throw new Error("expected a recording");

    expect(runSyntheticCase({ ...item, id: "missing" }, undefined).status).toBe("fail");
    expect(runSyntheticCase(item, { ...recording, promptVersion: "v0" as never }).status).toBe(
      "fail",
    );
    expect(runSyntheticCase(item, { ...recording, bundleHash: "0".repeat(32) }).status).toBe(
      "fail",
    );

    const benign = cases.find((entry) => entry.expect === "accept");
    if (!benign) throw new Error("expected a benign case");
    const benignRecording = recordings.get(benign.id);
    if (!benignRecording) throw new Error("expected a benign recording");
    expect(runSyntheticCase({ ...benign, expect: "guard_reject" }, benignRecording).status).toBe(
      "fail",
    );
  });
});
