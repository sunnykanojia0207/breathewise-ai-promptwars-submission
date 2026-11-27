/**
 * `npx tsx scripts/ai-eval.ts [--mode synthetic]`
 *
 * Synthetic-only eval run for Phase 3.4 (OD-3.6, ADR-031). It validates every case
 * against the contract and the guards and prints one honest quality line:
 * synthetic outputs cannot measure model quality.
 *
 * `recorded` and `live` refuse to run here: a live capture needs an approved
 * provider call and a recorded run needs real captured answers, and this build has
 * neither. Failing loudly is the point.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  EVAL_MODES,
  QUALITY_LINE,
  formatReport,
  runSyntheticCase,
  summarise,
  type EvalCase,
  type EvalMode,
  type EvalRecording,
  type EvalResult,
} from "@/services/ai/eval";

const ROOT = process.cwd();
const DATASETS = ["briefing", "copilot", "indoor-coach", "what-if", "adversarial"];

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(join(ROOT, path), "utf8")) as T;
}

function requestedMode(): EvalMode {
  const index = process.argv.indexOf("--mode");
  const raw = index >= 0 ? process.argv[index + 1] : "synthetic";
  if (!raw || !(EVAL_MODES as readonly string[]).includes(raw)) {
    throw new Error(`Unknown mode "${raw ?? ""}". Use one of: ${EVAL_MODES.join(", ")}`);
  }
  return raw as EvalMode;
}

function loadAll(): { cases: EvalCase[]; recordings: Map<string, EvalRecording> } {
  const cases: EvalCase[] = [];
  const recordings = new Map<string, EvalRecording>();
  for (const name of DATASETS) {
    cases.push(...readJson<EvalCase[]>(`tests/ai/datasets/${name}.json`));
    for (const recording of readJson<EvalRecording[]>(`tests/ai/recordings/${name}.json`)) {
      recordings.set(recording.id, recording);
    }
  }
  return { cases, recordings };
}

export function run(): { results: EvalResult[]; lines: string[]; ok: boolean } {
  const mode = requestedMode();
  if (mode !== "synthetic") {
    const lines = [
      `AI EVAL — mode: ${mode}`,
      "NOT AVAILABLE: this build has no provider call and no captured answers.",
      QUALITY_LINE,
    ];
    return { results: [], lines, ok: false };
  }

  const { cases, recordings } = loadAll();
  const results = cases.map((item) => runSyntheticCase(item, recordings.get(item.id)));
  const summary = summarise(results, mode);
  return { results, lines: formatReport(summary), ok: summary.failed === 0 };
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/ai-eval.ts")) {
  const { results, lines, ok } = run();
  for (const line of lines) console.log(line);

  // Structural evidence only. No quality score is computed or stored.
  mkdirSync(join(ROOT, "tests/ai/results"), { recursive: true });
  writeFileSync(
    join(ROOT, "tests/ai/results/summary.json"),
    JSON.stringify(
      {
        mode: "synthetic",
        quality: "not_measured",
        total: results.length,
        failures: results.filter((result) => result.status === "fail").map((result) => result.id),
      },
      null,
      2,
    ) + "\n",
  );

  process.exitCode = ok ? 0 : 1;
}
