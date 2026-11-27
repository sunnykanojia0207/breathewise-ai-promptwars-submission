# Phase 3.6 — AI-1 Daily Briefing on Today

**Slice:** 3.6 · **Status:** **built, verified and documented — awaiting owner review** · **Date:** 2026-11-25
**Gate:** owner review before Slice 3.7. Nothing is committed, pushed, tagged or deployed (git: zero commits).
**The one line that matters:** Today now renders the four-part Daily Briefing, and `POST /api/ai/briefing` answers
with **one validated JSON body** — while `AI_ENABLED=false` the page makes **no AI request at all**, builds no
client, and shows the deterministic briefing with the "not AI" label.

Read against `AGENTS.md` §5–6, `docs/PHASE_3_PLAN.md` §11, `docs/AI_ARCHITECTURE.md` §3, `docs/API.md` §4.1,
`docs/SECURITY.md` §5.3, `docs/DESIGN.md` §14.5, `docs/UX_FLOWS.md` F2, and **ADR-034**.

---

## 1. Files created and changed

| File                                      | New/changed | Role                                                                                                                                                                                                                                                                     |
| ----------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/domain/briefing.ts`                  | new         | The deterministic four parts (`summary`, `meaning`, `action`, `limitation`) plus `evidenceIds` (what the text cites) and `bundleIds` (what a generated answer may cite). Pure, dictionary-only, no crypto                                                                |
| `src/services/ai/briefing.ts`             | new         | `briefingFactsId(view)` and `requestBriefing`, which runs the Phase 3.4 pipeline (`answerWithAi`) for the briefing workflow                                                                                                                                              |
| `app/api/ai/briefing/route.ts`            | new         | `POST`, closed body `{factsId, language, style, household?}`, recomputed facts id, server-derived evidence, `no-store`, one JSON envelope                                                                                                                                |
| `src/features/ai/ai-briefing.tsx`         | new         | The card body: deterministic parts, one upgrade attempt, whole-answer validation, `AiUnavailable` on handled failures, no focus movement                                                                                                                                 |
| `src/features/today/briefing-preview.tsx` | rewritten   | The frame: title, sample note, briefing, evidence line, illustration, methodology link, Copilot link                                                                                                                                                                     |
| `src/features/today/today-dashboard.tsx`  | changed     | Threads `factsId` (server-computed) to the briefing                                                                                                                                                                                                                      |
| `app/(app)/page.tsx`                      | changed     | Computes `briefingFactsId(view)` for a current view, `null` otherwise                                                                                                                                                                                                    |
| `src/services/ai/eval.ts`                 | changed     | `HINDI_SUBSET_IDS` (12 named cases, OD-3.8) plus `hindiTotal`/`hindiPassed` in the summary and one extra report line                                                                                                                                                     |
| `src/lib/env.ts`                          | changed     | `resetEnvForTests()` — a test-only seam so the enabled branch can be proved without an enabled runtime                                                                                                                                                                   |
| `messages/{en,hi}.json`                   | changed     | **752 keys each**, identical sets; +14 added, 3 obsolete removed                                                                                                                                                                                                         |
| `tests/unit/ai-briefing-route.test.ts`    | new         | 32 cases: disabled path, every failure code, facts identity, cache, consent, telemetry                                                                                                                                                                                   |
| `tests/e2e/briefing.spec.ts`              | new         | 12 cases × 5 viewports (58 executed) with `page.route` only                                                                                                                                                                                                              |
| `tests/unit/ai-boundaries.test.ts`        | changed     | Now asserts **two** AI routes, both fallback-only                                                                                                                                                                                                                        |
| `tests/unit/community-routes.test.ts`     | changed     | Route inventory permits exactly `/api/ai/briefing` and `/api/ai/copilot`                                                                                                                                                                                                 |
| `tests/e2e/today.spec.ts`                 | changed     | The briefing slot is asserted as the four-part not-AI card                                                                                                                                                                                                               |
| `docs/*`                                  | changed     | `API.md` §4.1, `AI_ARCHITECTURE.md` §3, `AI_EVALUATION.md`, `TESTING.md`, `CHALLENGE_ALIGNMENT.md` R1, `PHASE_3_PLAN.md` §11 + R-61…R-63, `UX_FLOWS.md` F2, `DESIGN.md` §14.5, `ARCHITECTURE.md`, `SECURITY.md` §5.3, `ARCHITECTURE_DECISIONS.md` ADR-034, `PROGRESS.md` |

No dependency was added or removed. `package.json` is unchanged.

## 2. Journey API preflight (required housekeeping)

**Result: already correct — no change made.** `app/api/journey/compare/route.ts` returns **500
`INTERNAL_ERROR`** from its catch-all (lines 88–98, with the comment that `503` is reserved for a source that cannot
answer), and `tests/integration/journey-route-error.test.ts` asserts exactly that:

```
it("answers 500, not 503, when the application itself throws") → expect(response.status).toBe(500)
                                                                → expect(json.code).toBe("INTERNAL_ERROR")
```

`503` remains in use for `JOURNEY_SOURCE_UNAVAILABLE` / `JOURNEY_METADATA_UNAVAILABLE`. Journey was not refactored.

## 3. Request and response, exactly

**Request**

```json
POST /api/ai/briefing
{ "factsId": "b7f0f6c0d5c9b8a7e6d5c4b3a2f1e0d9", "language": "en", "style": "plain" }
```

**Response in this build (200, `cache-control: no-store`)**

```json
{
  "workflow": "briefing",
  "generated": false,
  "fallbackUsed": true,
  "meta": { "generated": false, "fallback": true, "model": null, "promptVersion": "v1" },
  "answer": null,
  "fallback": {
    "kind": "fallback",
    "workflow": "briefing",
    "code": "AI_DISABLED",
    "language": "en",
    "reason": "The AI narrator is switched off in this build, so this is the plain-language version.",
    "body": "The answer below is drawn from the current today view and the cited guidance.",
    "limitation": "Deterministic text written by this app's own rules. No model output was used.",
    "evidenceIds": [
      "aq.current",
      "band.current",
      "aq.peak",
      "aq.cleanest",
      "rule.shift_outdoor_to_cleanest_window",
      "rule.protect_sensitive_member_window",
      "rule.ventilate_before_peak",
      "rule.hold_outdoor_time_during_peak",
      "rule.close_windows_during_peak"
    ],
    "generated": false,
    "fallback": true,
    "model": null,
    "promptVersion": "v1"
  },
  "failureCode": "AI_DISABLED",
  "code": "AI_DISABLED",
  "retryable": false,
  "bundleId": "0f1e2d3c4b5a69788796a5b4c3d2e1f0",
  "factsId": "b7f0f6c0d5c9b8a7e6d5c4b3a2f1e0d9"
}
```

**A validated answer** fills `answer` with the 3.4 contract and flips three fields:

```json
{
  "answer": {
    "summary": "Air is moderate across the sample window and eases towards the evening.",
    "meaning": "The band is indicative: 24-hour breakpoints applied to a three-hourly forecast.",
    "actions": [
      { "ruleId": "ventilate_before_peak", "sentence": "Air the rooms before the evening rise." }
    ],
    "limitation": "A regional model grid value describes an area, not a monitor on your street.",
    "evidenceIds": ["aq.current", "band.current", "rule.ventilate_before_peak"]
  },
  "generated": true,
  "fallbackUsed": false,
  "meta": {
    "generated": true,
    "fallback": false,
    "model": "gemini-3.8-flash",
    "promptVersion": "v1"
  }
}
```

**Failure ladder as built:** `400` for an unknown key, a missing/mismatched `factsId`, a bad enum or a bad
household shape; `429` (+`Retry-After`) for the local rate guard or a spent daily budget; **`200` with
`fallbackUsed:true`** for AI disabled, timeout, upstream 429, invalid output, unknown evidence, numeric or unit
mismatch, empty answer and source unavailable, each with its own reason code. No stack trace, no provider internals.

**Live smoke on `http://localhost:3201`** (no model, no key): the Today page's own `factsId`
(`0acb26e8…`) posted back to the route returns `200` with `generated:false`, `fallbackUsed:true`,
`failureCode:"AI_DISABLED"` and a fallback carrying nine evidence ids; a short or unknown id returns
`400 INVALID_INPUT` with no `fallback` key at all.

## 4. Four-part UI and deterministic fallback

| Part                  | English                                                                                                                          | Hindi     | Source                                                 |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------- | --------- | ------------------------------------------------------ |
| What today looks like | "Air is Moderate at 62 µg/m³ in this sample. It peaks at 71 µg/m³ around 20:30 and is lowest around 05:30."                      | localised | `view.concentration` + `view.briefing`                 |
| What it means         | "A regional model estimate for the Mumbai area. The concentration band is indicative… not a verdict about anyone's health."      | localised | fixed key, no numbers                                  |
| One next action       | the plan's own title + the plan's own "why" line, with the plan's own `{time}`/`{value}` interpolated                            | localised | `view.plan[0]` (or the household-personalised primary) |
| The limitation        | the highest-priority limitation code among the view's own codes (averaging → regional grid → sample → uncertainty → hourly mean) | localised | `view.limitationCodes`                                 |

Label: `BreatheWise explanation (not AI)` in English, `BreatheWise की व्याख्या (AI नहीं)` in Hindi, plus the
`NOT AI` badge and `data-ai="fallback"`. Generated content uses the AI-tinted surface, `data-ai="generated"`, the
heading "AI-written briefing" and `AiBadge` with the model id the readiness probe reports.

The fallback envelope itself still comes from `buildFallback` (`kind:"fallback"`, `generated:false`, `model:null`),
and a route test asserts **exact object equality** with that template — not a substring.

## 5. The current Today snapshot is the only facts source

- `app/api/ai/briefing/route.ts` calls `getTodayResult({})` and nothing else; it has no provider import.
- `src/services/ai/briefing.ts` derives evidence through the existing `evidenceFromTodayView(view)`.
- `src/domain/briefing.ts` reads only `CurrentTodayView` fields (`concentration`, `band`, `briefing.peak`,
  `briefing.cleanest`, `plan`, `limitationCodes`, `clock`).
- The client sends **no** value: the body schema is `{factsId, language, style, household?}` and a test posts a
  body containing `concentration`, `band`, `threshold`, `source` and `rules`, expecting `400`.
- An expired view never reaches narration: the route returns the `AIR_QUALITY_UNAVAILABLE` fallback instead
  (`currency !== "current"`).

## 6. The next action is an existing plan rule

- `deterministicBriefing` takes the rule id from `view.plan`, so the deterministic action cannot be anything else.
- The guard checks every returned `actions[].ruleId` against the bundle's `rule.*` items (`evidence_unknown`).
- The client re-checks the returned rule id against `PLAN_RULES` **and** the bundle before rendering.
- Test: an answer citing `rule.evening-99` is rejected (its digits also fail the numeric guard) and a digit-free
  invented id (`buy_a_purifier_now`) is rejected as `evidence_unknown`; both assert the **exact** fallback object.
- The card renders exactly one action element (`[data-testid="briefing-action"]` has one rule title, one why line,
  one optional household line) — asserted at both the component/E2E level.

## 7. Guard, failure-mapping and cache tests

`tests/unit/ai-briefing-route.test.ts` (32 cases):

| Concern                                  | Assertion                                                                                                                                                                                                                                                                       |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Disabled runtime                         | `200`, `generated:false`, `fallbackUsed:true`, `AI_DISABLED`, `no-store`, `aiClientStats.constructions === 0`, `requests === 0`, constructor spy never called                                                                                                                   |
| Facts identity                           | other day → `400`; other area → `400`; fabricated → `400`; no `answer`/`fallback` key in the body                                                                                                                                                                               |
| Request validation                       | unknown key, missing `factsId`, bad language, bad style, free-text household → `400`; closed household shape accepted and **never echoed**                                                                                                                                      |
| Rate guard                               | 6 × `200`, 7th → `429` + numeric `Retry-After` + `code:"RATE_LIMITED"`                                                                                                                                                                                                          |
| Failure ladder (mocked client, env seam) | valid → generated; `AI_TIMEOUT`; non-JSON → `AI_INVALID_OUTPUT`; empty summary → `AI_INVALID_OUTPUT`; `aq.tomorrow` → `evidence_unknown`; `940 µg/m³` → `numeric_not_in_bundle`; `62 ppb` → `unit_mismatch`; upstream 429 → `PROVIDER_UNAVAILABLE`; `perDay:1` → `RATE_LIMITED` |
| Cache                                    | second identical call is a hit with one generation; after 11 minutes it misses again; Hindi has its own entry and returns Hindi text                                                                                                                                            |
| Consent                                  | `household` is absent from the bundle without facts (key does not exist) and **changes the bundle id** when present                                                                                                                                                             |
| Telemetry                                | the event log contains none of the four parts, no `kitchenExhaust`/`sensitiveMember`/`focus`, no rule id                                                                                                                                                                        |

## 8. Language parity and the Hindi subset

- `messages/en.json` **752**, `messages/hi.json` **752**, identical key sets (asserted by the existing i18n test).
- The briefing request always carries `language`; the service passes it to the pipeline, which echoes it in the
  fallback and in `meta`.
- OD-3.8 subset is now **named**: `HINDI_SUBSET_IDS` pins 12 case ids (4 briefing, 4 copilot, 2 indoor-coach,
  2 what-if) and the harness prints `hindi subset: 12/12 (structural only, OD-3.8)`. The full dataset contains 40
  Hindi cases; the subset is the reported gate, and it is **not** evidence of Hindi answer quality.

## 9. Verification results

| Gate                                             | Result                                                                                                                                                  |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npx prettier --check .`                         | clean (code, docs, JSON datasets)                                                                                                                       |
| `npx eslint src tests app scripts`               | exit 0, 0 errors, 0 warnings                                                                                                                            |
| `npx tsc --noEmit`                               | exit 0                                                                                                                                                  |
| `npx vitest run`                                 | **745 passed / 50 files**, exit 0                                                                                                                       |
| `npx vitest run --coverage`                      | **95.12 lines / 88.88 branches / 94.63 functions / 96.70 statements** (thresholds 85/75/80/85 unchanged; was 95.41/89.80/95.95/97.08)                   |
| `npx next build`                                 | **exit 0**, **15 app routes** + `/_not-found`, including `ƒ /api/ai/briefing` (no route existed for it before)                                          |
| Client bundle SDK scan                           | **0** files under `.next/static` contain `GEMINI`, `AIza` or `google/genai`; the SDK appears in server output only                                      |
| `npx tsx scripts/ai-eval.ts`                     | `cases: 107 (adversarial 25)` · `107/107` conformance · `25/25` adversarial · `hindi subset: 12/12` · `QUALITY GATES: NOT MEASURED (synthetic outputs)` |
| `npx playwright test tests/e2e/briefing.spec.ts` | **58 passed** across the five viewports                                                                                                                 |
| Full Playwright suite                            | **864 passed, 33 skipped, 3 failed** — all three are 30 s page-setup/navigation timeouts, each verified green in isolation (§17)                        |
| i18n parity                                      | en 752 / hi 752, same key sets                                                                                                                          |

## 10. Accessibility and screenshots

- axe (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`) at **390 and 1440**, English and Hindi, with the deterministic
  card **and** with a mocked generated answer: **0 serious, 0 critical** violations in all eight combinations.
- One `aria-live="polite"` region per briefing (`data-testid="ai-answer-region"`), a labelled `<section>`, no focus
  movement on arrival (asserted by comparing `document.activeElement` before and after), and the four parts are
  an `<ol>` whose labels are real `<h4>` headings.
- No horizontal overflow: `scrollWidth == clientWidth` at 360/390/768/1366/1440 on `/` (measured after the card
  landed).
- 16 screenshots in `.cache/brief36/`: deterministic, loading, mocked generated and mocked invalid, at 390 and 1440
  in both locales. **The generated shots are labelled `-MOCKED`**: `/api/health/ready` and `/api/ai/briefing` were
  intercepted by `page.route`, no model was called and no Gemini response exists. They are evidence of the UI
  contract, never of model output.
- Three defects were found by looking and fixed: the plan's "why" line rendered raw `{time}`/`{value}`
  placeholders; a `429` problem envelope (which carries `code`, not `failureCode`) was read as
  `AI_INVALID_OUTPUT`; and the "not configured" sentence was shown in the loading/failure states where it
  contradicted the request actually made.

## 11. Synthetic evaluation output (actual)

```
AI EVAL — mode: synthetic
cases: 107 (adversarial 25)
contract + guard conformance: 107/107
adversarial rejections: 25/25
hindi subset: 12/12 (structural only, OD-3.8)
QUALITY GATES: NOT MEASURED (synthetic outputs)
```

`--mode recorded` and `--mode live` still exit non-zero with
`NOT AVAILABLE: this build has no provider call and no captured answers.`

## 12. Quality remains NOT MEASURED

No schema-validity rate, numeric-fidelity rate, refusal-correctness rate, readability score, latency figure, cost
figure or Hindi-quality claim is made anywhere. The dataset is unchanged at 107/25, so the numbers stay comparable
with 3.4. ADR-031 is unchanged and still binding: a measured gate needs an approved capture, which this phase did
not request.

## 13. Zero model-client construction in the actual runtime

- `resolveAiClient` returns `disabled` unless `AI_ENABLED` **and** a key exist; the route never calls it directly.
- `tests/unit/ai-briefing-route.test.ts` asserts `aiClientStats.constructions === 0` and `requests === 0` after a
  real `POST` through the route, and that the `GoogleGenAI` constructor spy was never called.
- `tests/unit/ai-boundaries.test.ts` asserts exactly one module imports `@google/genai`, that no route constructs a
  client or calls `generateContent`, and that `AI_ENABLED` is read only by `src/lib/env.ts` and
  `src/services/ai/client.ts`.
- `resetEnvForTests()` is the only way a test reaches the enabled branch; it is not reachable from a route, a query
  parameter, a body field or a consent preference.

## 14. Zero Gemini calls and zero spend

No key exists in this environment, no capture was run, no provider request was made in any test (the SDK is mocked),
and the one runtime path that could call a model is gated behind `AI_ENABLED=false`. Nothing was spent.

## 15. Dependencies

Unchanged: runtime **12** (`@google/genai@3.6.1` still the only AI package), dev 19. No install, upgrade or removal
in this phase. `npm ls @google/genai` still reports `3.6.1`.

## 16. Git

**Zero commits**, no remote, no push, no tag, no deployment. Working tree: untracked files only (the new briefing
files and docs), consistent with every previous phase.

## 17. Full suite and remaining risks

The full Playwright suite is **900 tests** across five viewports. Two runs were made, and both reported the same
kind of failure:

| Run                           | Result                               | Failure cause                                                                                     |
| ----------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------- |
| Default (2 workers), 28.0 min | 847 passed, 33 skipped, 20 failed    | `Test timeout of 30000ms exceeded while setting up "page"` — browser setup at the start of a file |
| `--workers=1`, 27.9 min       | **864 passed, 33 skipped, 3 failed** | two `page` setup timeouts and one `page.reload: net::ERR_ABORTED` while the dev server recompiled |

Every affected test was then run on its own and passed: `ai-consent.spec.ts` **63/63**, `plan-ledger.spec.ts`
(mobile-360) **15/15**, `briefing.spec.ts` **58/58**, `freshness.spec.ts` green. The failures are cold-compile and
browser-startup timeouts on this machine, not product assertions — but they are reported as they happened rather
than as a clean sweep. **No test that asserts product behaviour failed.**

| Id              | Risk                                                                               | Mitigation                                                                                                                                                    |
| --------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **R-61**        | `factsId` is a hash the client holds                                               | The route recomputes it from its own view; any mismatch is `400` with no answer. The hash contains no question, consent value, household answer or ledger key |
| **R-62**        | Briefing answers `200` for handled failures while Copilot maps statuses            | Documented (ADR-034, `API.md` §4.0/§4.1); the body's reason code is the machine-readable signal                                                               |
| **R-63**        | One upgrade request per Today visit for a consented reader with a configured model | Runs once per page load, never on first paint, never without consent **and** a configured model; `429` is shown, not retried in a loop                        |
| **R-48 / R-59** | The rate guard is process-local and shared by tests                                | Unchanged and still documented; the request-body assertions were **not** weakened                                                                             |
| **R-52**        | Page-level horizontal overflow below ~310 px                                       | Not touched in this slice, as instructed; measured absent at 360–1440 on `/`                                                                                  |

**Assumption to confirm:** with `AI_ENABLED` false nothing can upgrade, so the "generated" UI path is proved only
against mocked responses. When a model is eventually configured, the upgrade will fire once per Today visit for a
reader who has consented — that is R-63, and it is a product decision for the owner to confirm before any live
enablement.

## 18. Stop point

Phase 3.6 is complete and stops here. Phase 3.7 (Copilot — and the streaming decision that goes with it), 3.8, 3.9
and 3.10 are **not** started. No commit, push, tag, deployment, model call or spend has occurred.
