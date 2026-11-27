# Phase 3.8 — AI-3 Indoor Coach

**Status:** implemented, verified, documented, **stopped for owner review**. No commit, tag, remote or deployment.
`AI_ENABLED=false` throughout; no model was constructed or called, no key exists, nothing was captured, nothing was
spent.

Date: 2026-11-25 · Project root: `D:\urban-air-quality-assistant` · Dev server: `http://localhost:3201`

---

## 1. Scope delivered

`/indoors` now explains itself. A card between the plan and the purifier calculator states what the plan is built from,
how it is ordered, what the purifier arithmetic assumes and what none of it can know — and, under both consent switches
and a configured narrator, offers **one** explicit button that asks the server to explain that plan in words. The
deterministic engine still owns every action, every tier and every number.

| Requirement                                                        | Where it is                                                        |
| ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Explains the existing plan, sizing method, actions and limitations | `src/domain/indoor-briefing.ts` (four lines + cap)                 |
| Deterministic explanation when AI is disabled                      | same module, rendered by `indoor-coach.tsx`                        |
| Grounded evidence references                                       | `EvidenceChips` over `indoor.<slug>` / `indoor.sizing-*` ids       |
| Server recomputes the plan from original inputs                    | `app/api/ai/indoor-coach/route.ts` + `services/ai/indoor-coach.ts` |
| No room, volume, CADR or ACH leaves the browser                    | request schema + `evidence-from-indoor.ts` + tests                 |
| Both consents, no request otherwise                                | `useConsent` gate in `indoor-coach.tsx`                            |
| Only an explicit button asks                                       | `ask()` is bound to the click handler only                         |
| Honest "Not AI" state, EN + HI                                     | `FallbackAnswer`, 20 `indoors.coach.*` keys × 2                    |
| Accessible, responsive, no new cards/charts                        | native button, one live region, axe 0 at 390/1440, 360 overflow 0  |
| ADR-037                                                            | `docs/ARCHITECTURE_DECISIONS.md`                                   |

Not delivered, by decision: room/CADR narration (OD-3.16), client-supplied plans (OD-3.17), nine-action bundles
(OD-3.18), blocking on outdoor freshness (OD-3.19), narration-only consent (OD-3.20), automatic requests (OD-3.21), any
model activation (R-63).

---

## 2. Files created and modified

**Created (5 source + 4 test + 6 screenshots + 2 docs)**

| File                                           | Role                                                                                   |
| ---------------------------------------------- | -------------------------------------------------------------------------------------- |
| `src/domain/indoor-briefing.ts`                | The deterministic floor, the six-action prefix, `planSummary`, citable id set          |
| `src/services/ai/evidence-from-indoor.ts`      | The bundle: `indoor.<slug>` + `rule.<slug>`, two sizing items, optional `band.current` |
| `src/services/ai/indoor-coach.ts`              | Recompute → bundle → household facts → one `answerWithAi` call                         |
| `app/api/ai/indoor-coach/route.ts`             | `POST`, strict body, status mapping, `no-store`, `planSummary`                         |
| `src/features/indoors/indoor-coach.tsx`        | The card, its six states, the guarded reader, step mapping                             |
| `tests/unit/indoor-coach-evidence.test.ts`     | 12 cases                                                                               |
| `tests/unit/indoor-coach-contract.test.ts`     | 11 cases                                                                               |
| `tests/unit/indoor-coach-screen.test.tsx`      | 11 component cases                                                                     |
| `tests/integration/indoor-coach-route.test.ts` | 16 cases (disabled runtime + env-seam ladder)                                          |
| `tests/e2e/indoor-coach.spec.ts`               | 14 cases × 5 viewports                                                                 |
| `docs/screenshots/phase-3-8/*.png`             | 6 screenshots (§15)                                                                    |
| `docs/PHASE_3_8_REPORT.md`                     | This report                                                                            |

**Modified (3 source + 6 tests + 11 docs)**

`src/features/indoors/indoors-screen.tsx` (the plan memo now returns `{plan, inputs}`; the card is mounted after the
plan) · `messages/{en,hi}.json` (+20 keys each, 802 total) · `tests/unit/indoor-screen.test.tsx` (the screen now needs
`ConsentProvider` — a real dependency, not a workaround) · `tests/unit/ai-boundaries.test.ts` and
`tests/unit/community-routes.test.ts` (route inventory: three AI routes) · `docs/{API,AI_ARCHITECTURE,ARCHITECTURE,
SECURITY,UX_FLOWS,TESTING,PHASE_3_PLAN,CHALLENGE_ALIGNMENT,PROGRESS,ARCHITECTURE_DECISIONS}.md` and `DESIGN.md`.

No dependency changed. `@google/genai@3.6.1` remains unused and unconstructable. No existing contract, guard, engine,
fallback template or Phase 3.5 surface was modified.

---

## 3. API request and response contracts

`POST /api/ai/indoor-coach` (reference: `docs/API.md` §4.2).

**Request** (`.strict()`, 12 forbidden fields rejected):

```json
{
  "language": "en",
  "style": "plain",
  "inputs": {
    "kitchenExhaust": "sometimes",
    "hasPurifier": false,
    "indoorSources": ["incense"],
    "sensitiveMember": "no",
    "hvac": "yes"
  }
}
```

`inputs` is `indoorInputSchema` **verbatim**. Rejected with `400 INVALID_INPUT`: `room`, `roomDimensions`, `volumeM3`,
`cadr`, `ach`, `plan`, `actions`, `priorityOrder`, `household`, `factsId`, `aiEnabled`, `mode` (plus `question`,
`history`, `evidenceIds`, `bundleId` in the contract suite), unknown keys inside `inputs`, empty/duplicate/`none`-mixed
sources, and bad enums.

**Server flow, in order:** validate → `getTodayResult` (view only if current) → `buildIndoorPlan(inputs)` →
`evidenceFromIndoorPlan(plan, {view, at})` → `answerWithAi` (context → rate guard → cache → disabled ⇒ fallback →
schema → guards) → one JSON body.

**Response** (200, `no-store`): `workflow`, `generated`, `fallbackUsed`, `meta`, `answer`, `fallback`, `failureCode`,
`code`, `retryable`, `bundleId`, `planSummary{actionCount,bundleActions,actionIds}`.

| Condition                                                                                            | Status                                                  |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Invalid body / unknown key / computed field / bad input enum                                         | `400`                                                   |
| 7th request in a minute                                                                              | `429` + `Retry-After`, fallback attached                |
| AI disabled, timeout, invalid output, `priority_mismatch`, `evidence_unknown`, numeric/unit mismatch | `200` + fallback                                        |
| Today's view expired or unavailable                                                                  | `200` with the indoor bundle intact (no `band.current`) |

---

## 4. Evidence provenance

Everything below is derived from the **server's own** recomputed plan; nothing is copied from the request except the
inputs the plan was built from.

| Id                     | Scope    | Kind        | Value                              | Label / source                                                         |
| ---------------------- | -------- | ----------- | ---------------------------------- | ---------------------------------------------------------------------- |
| `indoor.<slug>` ×≤6    | `indoor` | `modelled`  | `null` (categorical)               | the action's own `titleKey`; prefix of the plan in plan order          |
| `rule.<slug>` ×≤6      | `rule`   | —           | `ruleId=<slug>`, `period:"indoor"` | same plan; the id the guard strips to compare against `steps[].ruleId` |
| `indoor.sizing-ach`    | `indoor` | `estimated` | **`4.9`**, unit `null`             | `DEFAULT_ACH` — the documented assumption, not the reader's setting    |
| `indoor.sizing-method` | `indoor` | `estimated` | `null`                             | `SIZING_FORMULA.id`; resolution "documented method, not a measurement" |
| `band.current`         | `band`   | `modelled`  | `null`                             | the Today view's band name key — **only when current** (OD-3.19)       |

Deliberately absent: room length/width/height, volume, CADR, the reader's ACH setting, action minutes, `aq.*`
concentrations, journey facts, and the plan ledger. `tests/unit/indoor-coach-evidence.test.ts` asserts that exactly
**one** numeric value exists in the bundle and that no human-readable field contains a digit.

---

## 5. Server-side recompute (the architecture decision)

`src/domain/indoor.ts` is a pure module (no `"use client"`, no DOM, no storage, no `process.env`); a Node/tsx import was
verified before implementation. The route therefore calls the **same** `buildIndoorPlan` the screen calls:

- there is no second engine and no duplicated calculation;
- the client cannot supply a plan, an id, a tier, a size or a room, so the bundle cannot describe a plan the household's
  answers would not produce;
- `planSummary` is server-owned, which lets the UI state the six-action cap without trusting a client number.

ADR-028 (`/indoors` stays client-only for the plan _display_) is preserved: the display still computes locally from
`bw.v1.household`. Only a **request the reader explicitly initiates** sends the inputs.

---

## 6. Household-consent behaviour (OD-3.20)

- The card asks for `aiNarration` **and** `shareHouseholdContext`, because the plan's inputs _are_ the household
  answers. With either off: deterministic explanation, the reason sentence, a Settings link, **no button**, zero
  requests (unit test covers all three partial combinations; E2E covers consent-off).
- With both on but `/api/health/ready` reporting no model (this build): same card, reason stated as "not configured",
  **no button**, zero requests.
- Presence of the request is the assertion (ADR-030 pattern); there is no consent field, no household object and no
  `savedAt`, so no `bw.v1.*` key name can travel.
- Nothing is persisted: the inputs live in component state and the request body; a request writes no storage key
  (asserted in unit and E2E).

---

## 7. UI integration and the ACH correctness check

The card sits **between** the plan and the purifier calculator, in the existing card rhythm: heading + lead, `ScopeChip`,
the four deterministic lines, the cap sentence when the plan exceeds six, then either the gated reason or the disclosure

- button; the answer renders inside `AiSurface kind="generated"` with the plan's own titles in the coach's order and
  chips under it.

**The ACH check (owner §3).** The `/indoors` calculator lets the reader change the air-change rate
(`sizing-ach` input + slider, default 4.9). The coach therefore does **not** present 4.9 as "your setting". The
deterministic line says: _"Purifier sizing is CADR (m³/h) = room volume × air changes per hour. The documented default is
4.9 ACH; if you changed the rate in the calculator, your size uses your value. This explanation describes the method and
the default, never your entered numbers."_ A custom ACH is never sent, and the answer can at most cite the 4.9 assumption
item.

**Defects found by looking, and fixed:**

1. A second `AiBadge` in the card footer squeezed the limitation line into a wrap at 390 px and duplicated the badge
   inside the answer surface → **removed**.
2. The limitation sentence then appeared twice (once as the fourth floor line, once as a footer) → **footer removed**;
   the line is stated once.

---

## 8. Verification (actual)

| Command                                                                                    | Result                                                                                                                                       |
| ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `npx tsc --noEmit`                                                                         | **0 errors**                                                                                                                                 |
| `npx eslint src tests app scripts`                                                         | **0 errors, 0 warnings**                                                                                                                     |
| `npx prettier --check .`                                                                   | clean                                                                                                                                        |
| `npx vitest run`                                                                           | **858 passed / 57 files**, exit 0 (was 808/53)                                                                                               |
| `npx vitest run --coverage`                                                                | **95.26 / 89.23 / 95.00 / 96.95** (statements / branches / functions / lines) — thresholds 85/75/80/85 unchanged                             |
| `npx next build`                                                                           | exit 0, **16 app routes + `/_not-found`** (adds `ƒ /api/ai/indoor-coach`)                                                                    |
| `npx playwright test tests/e2e/indoor-coach.spec.ts tests/e2e/indoors.spec.ts --workers=1` | **183 passed / 7 skipped / 0 failed** (4.1 min; the 7 skips are the axe cases outside 390/1440 and the overflow case outside 360, by design) |
| `npx tsx scripts/ai-eval.ts`                                                               | unchanged: 107 cases, 25 adversarial, 12-case Hindi subset, `QUALITY GATES: NOT MEASURED (synthetic outputs)`                                |

**Live smoke on `http://localhost:3201`** (real route, real fixtures, AI disabled):

```text
GET  /indoors                                              200
POST /api/ai/indoor-coach {inputs:…}                       200
     → {workflow:"indoor-coach", generated:false, fallbackUsed:true, failureCode:"AI_DISABLED", promptVersion:"v2"}
POST … + {room:{lengthM:4}}                                400
POST … + {priorityOrder:[…]}                               400
GET  /api/health/ready → checks.ai = {configured:false, model:null}
```

**Final E2E re-run after the two visual fixes** is recorded in the log line quoted in §17 (`e2e38b.log`).

---

## 9. Fallback and refusal behaviour

- `AI_DISABLED` renders `FallbackAnswer` inside a sunken `AiSurface`: "BreatheWise explanation (not AI)", the "Not AI"
  badge, the reason, the body and the limitation, with chips from the same bundle.
- Other handled codes additionally render `AiUnavailable` with the reason and a retry only when retryable
  (`AI_TIMEOUT`, `RATE_LIMITED`, `PROVIDER_UNAVAILABLE`, `AIR_QUALITY_UNAVAILABLE`, `AI_INVALID_OUTPUT`).
- **No refusal path:** `indoorCoachAnswerSchema` is a single object with no refusal branch, because the workflow asks no
  question — it explains a plan. A refusal card was therefore not built (deviation from the preflight's UI table, which
  listed one speculatively). A model that tries to refuse in prose fails the schema or a guard and the deterministic
  explanation stays.
- The deterministic four lines remain visible in every failure state.

---

## 10. Accessibility and responsive testing

| Check                                                                        | Result                                                                                        |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| axe (wcag2a/2aa/21a/21aa) on `/indoors` with an answer present, 390 and 1440 | **0 serious/critical**                                                                        |
| Controls                                                                     | native `<button>` elements (Explain / Stop); no custom ARIA needed                            |
| Live region                                                                  | one, on the answer surface; the deterministic floor is static text (not announced repeatedly) |
| Focus                                                                        | the button keeps focus after the request; no focus movement when the answer arrives           |
| Layout                                                                       | no horizontal overflow at 360 (`scrollWidth − clientWidth ≤ 1`)                               |
| Motion                                                                       | the only motion is React's own re-render; no animation was added                              |

---

## 11. English/Hindi parity

`messages/en.json` and `messages/hi.json`: **802 keys each** (+20 `indoors.coach.*`). Hindi is exercised for the title,
the consent reason and the absence of the button (unit + E2E). Hindi text quality **is not measured** (ADR-031).

---

## 12. Mocked vs real: what each layer proves

| Layer                         | What it is                                                 | What it proves                                                                                                                                       |
| ----------------------------- | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Route tests, disabled runtime | real route, real engine, real fixtures, `AI_ENABLED=false` | the fallback is exactly `buildFallback(...)`, no client is constructed, `planSummary` is the engine's, telemetry is clean, rejected bodies are `400` |
| Route tests, env seam         | **test-only** `AI_ENABLED=true` + mocked `GoogleGenAI`     | the pipeline's schema, `priority_mismatch`, unknown-rule, numeric and timeout paths — not model quality                                              |
| Component tests               | jsdom + mocked `fetch`                                     | gating, the request body, guarded rendering, chip filtering, stop/retry                                                                              |
| E2E                           | real browser, `page.route` mocks                           | layout, gating, one click → one request, chips, axe, overflow                                                                                        |

No test in this phase produced a real model answer, and nothing in this report claims one did.

---

## 13. Coverage and thresholds

| Metric     | Actual      | Threshold |
| ---------- | ----------- | --------- |
| Statements | **95.26 %** | 85 %      |
| Branches   | **89.23 %** | 75 %      |
| Functions  | **95.00 %** | 80 %      |
| Lines      | **96.95 %** | 85 %      |

No threshold was changed. The dataset stayed at 107 cases / 25 adversarial / 12-case Hindi subset.

---

## 14. Build results

`npx next build` exits 0. 16 app routes (`/api/ai/indoor-coach` is new) + `/_not-found`. `/indoors` remains a server
shell over a client screen; the coach is client-side and imports nothing from a service.

---

## 15. Screenshots

Rendered by `.cache/coach38shots.cjs` against the dev server with `/api/ai/indoor-coach` **mocked**. Card shots are
element screenshots so the sticky header/bottom nav cannot overlap them.

| Path                                                      | What it shows                                                                                          |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `docs/screenshots/phase-3-8/01-floor-consent-off-390.png` | the deterministic floor, the consent reason, no button                                                 |
| `docs/screenshots/phase-3-8/02-answer-390.png`            | a mocked validated answer: one AI badge, the plan's titles in the coach's order, one limitation, chips |
| `docs/screenshots/phase-3-8/03-disabled-fallback-390.png` | the "not AI" fallback with the reason and the chip                                                     |
| `docs/screenshots/phase-3-8/04-answer-1440.png`           | the same answer at 1440                                                                                |
| `docs/screenshots/phase-3-8/05-floor-hi-390.png`          | the floor in Hindi with the consent reason                                                             |
| `docs/screenshots/phase-3-8/06-page-390.png`              | the whole `/indoors` page: notice → context → HVAC → plan → coach → sizing                             |

---

## 16. Risks

**Added this phase:**

| Id       | Risk                                                                            | Status / mitigation                                                                                                                                                      |
| -------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **R-70** | A fabricated profile gets that profile's guidance                               | **Open, bounded** — the response re-explains a plan the requester described; no reading, no third party, no account, and the engine only selects from the closed library |
| **R-71** | A nine-action plan is narrated six actions at a time                            | **Mitigated** — `planSummary` + the deterministic cap sentence + an E2E/test assertion on the "first six of nine" line                                                   |
| **R-72** | The coach could imply a measurement of the reader's rooms                       | **Mitigated** — required `limitation` field, guards forbid a concentration, the floor repeats "guidance, not a measurement" in both states                               |
| **R-73** | The sensitive-member flag is the most personal value that can leave the browser | **Open, documented** — gated by two switches, named in the pre-request disclosure, never persisted, never logged (ADR-037)                                               |
| **R-74** | `/indoors` now consumes its own rate bucket, so a suite can 429                 | **Mitigated** — separate `indoor-coach` bucket; E2E sends at most one request per test and asserts bodies where a limit could interfere                                  |

**Unchanged:** R-2 (licence), R-34 (quality unmeasured), R-48/R-55 (in-process guards), R-52 (narrow overflow, deferred),
R-53, R-54, **R-63 (unresolved)**, R-64 (thread memory — only the Copilot thread; this workflow keeps no thread), R-65,
R-68 (mocks are not evidence).

---

## 17. Git and deployment status

- Git: **0 commits, 0 tags, no remote, no push, no deployment** — `git status` still reports **23 untracked entries**
  (all new files live inside already-untracked directories).
- The dev server on port 3201 is a local process; it was stopped for `next build` and restarted afterwards.

---

## 18. Honest list of failures, skips, deferred items and limitations

**Fixed during the phase:** a duplicate `AiBadge` and a duplicated limitation sentence (found by looking at the
screenshots, not by a failing test); the existing indoor screen test needed `ConsentProvider` once the card reads
consent (a real new dependency of that screen); the route-inventory suites needed the third AI route; two test-side
mistakes of my own (a wrong source enum `mosquito-coil` → `mosquito-coils`, and guard rejections mapping to
`AI_INVALID_OUTPUT` rather than `INVALID_INPUT`).

**Skips:** 7 of 190 E2E cases (axe on the three non-390/1440 viewports, overflow on the four non-360 viewports).

**Not built:** room/CADR narration (OD-3.16), a refusal card (the contract cannot refuse), any model call or capture,
any quality measurement, and Phase 3.9/3.10.

**Limitations of this report:** the "answer" screenshots and every generated-answer test are **mocked**; the only
runtime behaviour verified against the real route is the disabled path, the rejections and the summary. Nothing here is
evidence about model accuracy, refusal correctness, Hindi fluency or charitability of the narration.
