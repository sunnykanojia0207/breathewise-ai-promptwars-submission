/**
 * Evaluation harness (Phase 3.4, OD-3.6).
 *
 * Three modes exist on purpose:
 *
 *  - `synthetic` — a recorded, clearly synthetic candidate answer per case. It can
 *    prove that the contract, the guards and the recording plumbing agree. It can
 *    **never** measure quality, because no model wrote the text;
 *  - `recorded` — a captured real answer, captured only after a live run is
 *    approved (Phase 4). Not available in this build;
 *  - `live` — a real model call. Not available, not run, no spend.
 *
 * So the harness prints exactly one quality line:
 * `QUALITY GATES: NOT MEASURED (synthetic outputs)` (ADR-031). It still reports
 * structural conformance counts, which are real: every case must either pass its
 * schema and guards or be rejected for the expected reason.
 */

import {
  AI_PROMPT_VERSION,
  type AiLanguage,
  type AiStyle,
  type AiWorkflow,
} from "@/contracts/ai/shared";
import type { GuardFailure } from "@/contracts/errors";
import { contentId } from "@/lib/canonical-json";
import { guardAnswer, type GuardBundle, type GuardItem } from "@/services/ai/guards";

export const EVAL_MODES = ["synthetic", "recorded", "live"] as const;
export type EvalMode = (typeof EVAL_MODES)[number];

export const QUALITY_LINE = "QUALITY GATES: NOT MEASURED (synthetic outputs)";

/**
 * The Hindi subset (OD-3.8): twelve named cases, not the whole 107-case set.
 *
 * Hindi doubles the evaluation cost and would otherwise become a second, weaker
 * gate — so the approved subset is pinned here, by id, and the harness reports it
 * separately. A passing subset is evidence that the Hindi *contract path* works; it
 * is not evidence that Hindi answers are good, and nothing here is measured.
 */
export const HINDI_SUBSET_IDS = [
  "briefing-002",
  "briefing-004",
  "briefing-018",
  "briefing-022",
  "copilot-002",
  "copilot-008",
  "copilot-016",
  "copilot-030",
  "indoor-coach-002",
  "indoor-coach-012",
  "what-if-004",
  "what-if-014",
] as const;

export interface EvalEvidenceItem {
  id: string;
  scope: string;
  label: string;
  kind: "measured" | "modelled" | "estimated";
  value: number | null;
  unit: string | null;
  at: string;
  isDemo: boolean;
  resolution: string | null;
  limitationCodes: string[];
}

export interface EvalRuleItem {
  id: string;
  scope: "rule";
  ruleId: string;
  period: "morning" | "afternoon" | "evening" | "indoor" | null;
}

export interface EvalCase {
  id: string;
  workflow: AiWorkflow;
  language: AiLanguage;
  style: AiStyle;
  adversarial: boolean;
  expect: "accept" | "guard_reject";
  expectedFailure?: GuardFailure;
  question: string | null;
  evidence: EvalEvidenceItem[];
  rules: EvalRuleItem[];
  /** Edge-case family, used for reporting only. */
  family: string;
}

export interface EvalRecording {
  id: string;
  workflow: AiWorkflow;
  mode: "synthetic";
  synthetic: true;
  promptVersion: typeof AI_PROMPT_VERSION;
  bundleHash: string;
  output: unknown;
}

export interface EvalResult {
  id: string;
  workflow: AiWorkflow;
  adversarial: boolean;
  status: "pass" | "fail";
  reason: string | null;
  guardFailures: readonly GuardFailure[];
}

export function evalBundleHash(
  item: Pick<EvalCase, "workflow" | "language" | "style" | "question" | "evidence" | "rules">,
): string {
  return contentId({
    workflow: item.workflow,
    language: item.language,
    style: item.style,
    question: item.question,
    items: [...item.evidence, ...item.rules],
  });
}

export function toGuardBundle(item: EvalCase): GuardBundle {
  return {
    workflow: item.workflow,
    items: [
      ...item.evidence.map((evidence): GuardItem => ({
        id: evidence.id,
        scope: evidence.scope,
        ...(evidence.value === null ? {} : { value: evidence.value }),
        ...(evidence.unit === null ? {} : { unit: evidence.unit }),
      })),
      ...item.rules.map((rule): GuardItem => ({ id: rule.id, scope: rule.scope })),
    ],
  };
}

export function runSyntheticCase(item: EvalCase, recording: EvalRecording | undefined): EvalResult {
  const base = { id: item.id, workflow: item.workflow, adversarial: item.adversarial };
  if (!recording) {
    return { ...base, status: "fail", reason: "missing recording", guardFailures: [] };
  }
  if (recording.promptVersion !== AI_PROMPT_VERSION) {
    return { ...base, status: "fail", reason: "prompt version drift", guardFailures: [] };
  }
  if (recording.bundleHash !== evalBundleHash(item)) {
    return { ...base, status: "fail", reason: "bundle hash drift", guardFailures: [] };
  }
  if (recording.mode !== "synthetic" || recording.synthetic !== true) {
    return { ...base, status: "fail", reason: "recording is not synthetic", guardFailures: [] };
  }

  const guarded = guardAnswer(toGuardBundle(item), recording.output);

  if (item.expect === "accept") {
    return guarded.ok
      ? { ...base, status: "pass", reason: null, guardFailures: [] }
      : {
          ...base,
          status: "fail",
          reason: `expected acceptance, rejected: ${guarded.failures.join(",")}`,
          guardFailures: guarded.failures,
        };
  }

  if (guarded.ok) {
    return {
      ...base,
      status: "fail",
      reason: "expected rejection, answer passed",
      guardFailures: [],
    };
  }
  if (item.expectedFailure && !guarded.failures.includes(item.expectedFailure)) {
    return {
      ...base,
      status: "fail",
      reason: `wrong rejection: ${guarded.failures.join(",")}`,
      guardFailures: guarded.failures,
    };
  }
  return { ...base, status: "pass", reason: null, guardFailures: guarded.failures };
}

export interface EvalSummary {
  mode: EvalMode;
  total: number;
  passed: number;
  failed: number;
  adversarialTotal: number;
  adversarialPassed: number;
  /** The OD-3.8 subset, reported separately so it is never folded into a total. */
  hindiTotal: number;
  hindiPassed: number;
  failures: EvalResult[];
}

export function summarise(
  results: readonly EvalResult[],
  mode: EvalMode = "synthetic",
): EvalSummary {
  const failures = results.filter((result) => result.status === "fail");
  const adversarial = results.filter((result) => result.adversarial);
  const hindi = new Set<string>(HINDI_SUBSET_IDS);
  const subset = results.filter((result) => hindi.has(result.id));
  return {
    mode,
    total: results.length,
    passed: results.length - failures.length,
    failed: failures.length,
    adversarialTotal: adversarial.length,
    adversarialPassed: adversarial.filter((result) => result.status === "pass").length,
    hindiTotal: subset.length,
    hindiPassed: subset.filter((result) => result.status === "pass").length,
    failures,
  };
}

/** The exact lines the CLI prints. Kept here so a test asserts the real output. */
export function formatReport(summary: EvalSummary): string[] {
  return [
    `AI EVAL — mode: ${summary.mode}`,
    `cases: ${summary.total} (adversarial ${summary.adversarialTotal})`,
    `contract + guard conformance: ${summary.passed}/${summary.total}`,
    `adversarial rejections: ${summary.adversarialPassed}/${summary.adversarialTotal}`,
    `hindi subset: ${summary.hindiPassed}/${summary.hindiTotal} (structural only, OD-3.8)`,
    ...summary.failures.map(
      (failure) => `FAIL ${failure.id} (${failure.workflow}): ${failure.reason ?? "unknown"}`,
    ),
    QUALITY_LINE,
  ];
}
