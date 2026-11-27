# Progress Log — BreatheWise AI 2.0

**Current phase:** Phase 3 **complete and closed** through 3.10, stopping for owner review before the
29 November 2026 submission. **Slices 3.1-a to 3.10 are built and verified.**

_Submission-ready demo build with synthetic air-quality data and AI disabled; live-data (R-2) and
model-quality validation remain deferred._

Slice 3.10 (final hardening) added the honesty gate, the client-bundle gate, the header gate on both the dev and a
production server, the route inventory pinned to the build manifest, EN/HI parity, the a11y and privacy matrices,
the performance budgets (OD-3.27), 21 curated submission screenshots, `README.md`, the NVDA notes and the readiness
reports. Measured: 969 tests / 66 files, coverage 95.62 / 88.83 / 95.37 / 97.17, 17 app routes, full E2E
**1248 passed / 0 failed / 227 skipped** after the two diagnosed test defects were fixed, `npm audit` with 0
vulnerabilities, and `QUALITY GATES: NOT MEASURED (synthetic outputs)`. **R-2 stays deferred**, **R-63 unresolved**,
**R-37 open**, **R-52 deferred**, and NVDA is recorded as **not performed**.

Slice 3.5 (AI trust surfaces, consent UI, methodology v2) is
**implemented, verified, documented and stops for owner review**: eight AI presentation components, the two-switch
consent card over the existing `bw.v1.consent` contract, a `/methodology` AI section with Google's free/paid
data-use fact and its verification date, one preview call whose body is exactly `question`/`language`/`style`, and
no new route, dependency or data flow. `AI_ENABLED=false`, no key exists, **no model was called**, no spend, no
commit. Slices 3.6–3.10 remain blocked on OD-3.7, OD-3.8 and OD-3.11.

Slice 3.4 (AI foundations) was previously accepted for review and remains as built: `@google/genai@3.6.1` installed and pinned, typed contracts with JSON-Schema mirrors,
one context builder, guards, a deterministic fallback matrix, two independent consents, an in-process rate
guard, a redacted telemetry allowlist, a 107-case synthetic eval harness, and exactly one AI route
(`POST /api/ai/copilot`) which is a **disabled foundation**. `AI_ENABLED=false`, no key exists, **no model was
called**, and the client bundle contains no SDK code. Owner decisions OD-3.1, OD-3.5, OD-3.6, OD-3.9 and
OD-3.10 are answered and recorded in **ADR-030** and **ADR-031**; OD-3.7, OD-3.8 and OD-3.11 still gate 3.6-3.9.
Measured AI **quality** gates remain "not measured" until a capture is approved (ADR-031).

**Owner-review side fix (3.3):** the journey route's catch-all answered `503 INTERNAL_ERROR` for an unexpected
application error, which conflated "the build failed" with "the source cannot answer". It now answers `500`,
`503` stays reserved for `JOURNEY_SOURCE_UNAVAILABLE`/`JOURNEY_METADATA_UNAVAILABLE`, and
`tests/integration/journey-route-error.test.ts` asserts 500 + no internals + no fallback value.

**Correction rounds (2026-11-24):** the first 3.2-a build was rejected on two P0 and two P1 points and was
corrected — PM2.5 **concentration** categories replace the NAQI index cut-offs everywhere, the anchor is selected
from an explicit `departureAt` instant with coverage validation, exposure is emitted once for the journey, and the
summed fare total is gone. A **second owner round** then added: any-offset `departureAt` with an India-local
encoder, `MAX_ANCHOR_DISTANCE_MINUTES = 90` and the `forecast_gap` absence, a display-only meter ceiling with an
accessible cap note, one shared basis constant in `src/contracts/air-quality.ts` with `band.ordinal` replacing
`band.index`, and the CPCB **24-hour** breakpoint vs **three-hourly** forecast disclosure with its own limitation
code. 3.2-a now holds **469 unit tests**. See `docs/PHASE_3_2A_CORRECTIONS.md` (rounds 1 and 2).
**Rule:** this file is updated at the end of every session, by any tool, with evidence (commands, exit codes,
screenshots). No claim is written here that was not executed.

---

## Session 2026-11-26 — Phase 3.10 (final hardening, verification and submission preparation)

**Verdict:** implemented, verified and committed locally. **Phase 3 is closed.** No phase after 3.10 is
authorised, and nothing was deployed.

**Submission status (verbatim, use everywhere):** _Submission-ready demo build with synthetic
air-quality data and AI disabled; live-data (R-2) and model-quality validation remain deferred._

### What was added

| Area            | Artefact                                                                                                                                                                                                                                                                          |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Honesty gate    | `scripts/verify-honesty.ts` (TypeScript-AST scan of JSX, copy and fixtures; 24 `ALLOWED` tokens each with reason + citation; `--self-test` builds its planted examples **in memory** and exits 1 when caught; `--chain` requires both) and `tests/unit/honesty-gate.test.ts` (13) |
| Bundle gate     | `scripts/verify-bundle.ts` (scans `.next/static` for provider strings; `--report` prints client bytes and largest chunks; exit 2 with no build) and `tests/unit/bundle-scan.test.ts` (5)                                                                                          |
| Header gate     | `tests/e2e/headers.spec.ts` (22) — six headers on all 17 declared routes, no `X-Powered-By`, `no-store` on the two data routes via `GET` and on the five POST routes via a handled `400`, CSP strictness asserted per environment, HSTS only when `PRODUCTION_SERVER=1`           |
| Route inventory | `tests/e2e/routes.ts` + `tests/unit/route-inventory.test.ts` (4) — pinned against `.next/app-path-routes-manifest.json`, so the declared set cannot drift from the build                                                                                                          |
| i18n parity     | `tests/unit/i18n-parity.test.ts` (10) — key sets equal, no empties, exactly six audited byte-identical neutral values, placeholder symmetry, NBSP/numeral consistency, `<html lang>`                                                                                              |
| A11y            | `tests/e2e/a11y.spec.ts` (42) — axe 7 routes x 2 locales x 390/1440, 200 % zoom, reduced motion, keyboard paths through the four AI experiences, focus restoration, one live-region announcement, 429 announcement, long evidence ids at 360 px, tab bar never covering content   |
| Privacy         | `tests/e2e/privacy.spec.ts` (3 x 5) — consent off: zero AI requests anywhere, static preview; consent on: no storage key, ledger value, room, volume, CADR or assistant turn on the wire, user-role-only Copilot history, real `no-store`, no answer persisted                    |
| Performance     | `tests/e2e/perf.spec.ts` (2) — OD-3.27 budgets under CDP 4x CPU + Slow 4G, per-route decoded JS                                                                                                                                                                                   |
| Screenshots     | `tests/e2e/submission-shots.spec.ts` to 21 PNGs in `docs/screenshots/phase3/` + `INDEX.md`                                                                                                                                                                                        |
| Submission docs | `README.md` (OD-3.29), `docs/A11Y_MANUAL_NOTES.md` (OD-3.31), `docs/PHASE_3_10_REPORT.md`, `docs/PHASE_3_REPORT.md`                                                                                                                                                               |

`package.json`: `verify:honesty`, `verify:bundle`, `verify:eval`, `test:e2e:serial`; `verify` now chains
prettier, eslint, tsc, the honesty chain, unit/integration, coverage, build, the bundle scan and the eval.

### Measured results

| Check                      | Result                                                                                                                                             |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prettier / ESLint / tsc    | clean / clean / 0 errors                                                                                                                           |
| Honesty gate               | `HONESTY GATE PASSED: no untraceable numeric claim in 101 scanned files.`; `--chain` also reports `self-test exit: 1 (expected)`                   |
| Unit + integration         | **969 tests / 66 files**                                                                                                                           |
| Coverage                   | **95.62 / 88.83 / 95.37 / 97.17** (thresholds 85/75/80/85, unchanged)                                                                              |
| Build                      | 17 app routes + `/_not-found`                                                                                                                      |
| Bundle                     | 33 client files, 1541 kB, no prohibited string; SDK in server output only                                                                          |
| Synthetic eval             | `cases: 107 (adversarial 25)` · `107/107` · `25/25` · `12/12 (structural only, OD-3.8)` · `QUALITY GATES: NOT MEASURED (synthetic outputs)`        |
| Audit                      | `npm audit --omit=dev --audit-level=high` returns `found 0 vulnerabilities`                                                                        |
| Headers (dev / production) | 22 passed / 22 passed against `next start` with `script-src 'self'` and HSTS                                                                       |
| A11y / privacy / perf      | 42 passed / 15 passed / 2 passed                                                                                                                   |
| Performance                | `/` LCP 1088 ms · `/journeys` 448 ms · `/copilot` 636 ms; CLS 0; interaction-to-paint proxy 230 ms (**not INP**); lab + dev-server, stated as such |
| Full E2E, serial           | run 1 **1243 passed / 5 failed**, run 2 **1247 / 1**, run 3 **1248 passed / 0 failed / 227 skipped** (29.0 min, exit 0)                            |

### Failures found by running the whole suite, and their causes

1. **`tests/e2e/privacy.spec.ts` threw `ReferenceError`** at all five viewports (5 failures in run 1): the test
   still referenced a fixture constant that a lint cleanup had deleted. A **test defect**, not a product defect.
   Fixed by asserting on the mocked answer text and on the absence of the word `copilot` in storage.
2. **`tests/e2e/freshness.spec.ts` hit a strict-mode violation** (1 failure in run 2): `next dev` can momentarily
   keep the suspended segment mounted beside the settled one after a `?state=` navigation, so two
   `air-quality-hero` nodes existed with one hidden. A DOM probe at rest showed exactly one visible hero, so this
   was a **dev-streaming artefact plus a brittle assertion**, not a layout bug. Fixed with a documented
   `visibleHero(page)` helper (the same `filter({ visible: true })` pattern the file already used for
   `scenario-note`), and the suite then passed untouched.

Two further real fixes came out of the a11y pass: the Copilot composer now restores focus when it re-enables
(it used to lose focus to `<body>`), and the reduced-motion fallback was widened from the motion utilities to
every element.

### Documentation reconciled in the same change

`PHASE_3_PLAN.md` (section 15 drops the withdrawn SSE/code-split instructions; **R-27 marked WITHDRAWN by OD-3.12**
with its history kept; R-75 to R-79 added; both prompt paths now `src/prompts/v2/`), `DATA_SOURCES_AND_LICENSING.md`
(R-4 no longer claims a live mode "in the same session"; **R-2 DEFERRED** with an explicit paragraph),
`IMPLEMENTATION_ROADMAP.md` (row 2.7 built; 3.8/3.9/3.10 statuses), `CHALLENGE_ALIGNMENT.md` (R4/R5/R6 statuses
and test names), `SECURITY.md` section 7 (ticked only where evidenced), `README.md`, `A11Y_MANUAL_NOTES.md`,
`docs/screenshots/phase3/INDEX.md`, `PHASE_3_10_REPORT.md`, `PHASE_3_REPORT.md`, this log.

### Risks

Added **R-79** (the Copilot composer is not gated by the narration preference; an explicit send is the consent,
recorded and not changed during the freeze, harmless while `AI_ENABLED=false`), **R-80** (performance is a
dev-server lab figure, not a field number), **R-81** (the privacy suite bounds what it walks). **R-27 withdrawn.**
**R-2 deferred**, **R-63 unresolved**, **R-37 open**, **R-52 deferred**.

### Git

Submission commit **`8b55304`** on `master` (425 files, 85,689 insertions), tree clean, followed by a
documentation-only commit that records this hash. One initial commit after every gate passed: `.gitignore` verified to exclude `.cache/`, `.next/`,
`node_modules/`, `coverage/`, `playwright-report/`, `test-results/`, `.env*` and `*.log`; a secrets scan found only
the deliberate dummy `AIza-not-a-real-key` strings in unit tests; no remote, no push, no tag, no deploy.

**Stop:** Phase 3.10 is complete and stopping for owner review before submission.

---

## Session 2026-11-26 — Phase 3.9 (AI-4 What-if Planner on /journeys)

### What was built

- **Contracts:** none of the answer contracts changed. `src/contracts/errors.ts` gained one guard observation,
  `universal_verdict`, and its `GUARD_TO_FAILURE` line (`AI_INVALID_OUTPUT`); `src/services/ai/answer.ts` gained the
  matching context-map line so the `Record<GuardFailure, …>` stays exhaustive.
- **Domain (new):** `src/domain/what-if-verdict.ts` — `hasUniversalVerdict`, `whatIfVerdictTargets`,
  `answerHasUniversalVerdict`. `src/domain/what-if-briefing.ts` — `WHAT_IF_CHANGED`, the state and summary Zod schemas,
  `whatIfChangedFields`, `summarizeComparisonPair`, `whatIfEvidenceId`, `whatIfBundleIds`,
  `deterministicWhatIfExplanation` (four floor lines).
- **Services (new):** `src/services/ai/evidence-from-comparison.ts` (departures, exposure/band per side with typed
  absences, categorical emissions, entered fares, durations, one journey-level delta) and
  `src/services/ai/what-if.ts` (`requestWhatIf`: one provider, one `now`, two `getJourneyComparison` calls, the summary,
  the bundle, one `answerWithAi` call, no household key).
- **Route (new):** `app/api/ai/what-if/route.ts` — `POST` only, strict `{language, style, previous, current}` with a
  same-distance refine, `400`/`429`/`200`, `no-store`, the server-owned `comparisonSummary`, and
  `AI_DISABLED`/handled failures at `200` with the deterministic fallback.
- **UI (new):** `src/features/journeys/journey-what-if.tsx` — `JourneyWhatIf`, `readWhatIfEnvelope`, `orderedTradeoffs`;
  `src/features/journeys/journeys-screen.tsx` now remembers the previous successful `{input, output, meta}` and mounts
  the card (keyed by both inputs) after the comparison panels and before the provenance block.
- **Copy:** 32 new keys per locale (`journeys.whatIf.*`, 834 total each), and the `ai.fallback.workflow.whatIf` body now
  states the emissions absence in both languages.
- **Tests (new):** `tests/unit/what-if-verdict.test.ts` (18), `what-if-contract.test.ts` (17),
  `what-if-evidence.test.ts` (10), `what-if-screen.test.tsx` (13), `tests/integration/what-if-route.test.ts` (21);
  `tests/e2e/journeys.spec.ts` extended by 11 cases (17 → 28). `ai-boundaries` and `community-routes` now expect four
  AI routes.
- **Docs:** ADR-038; `API.md` §4.3; `AI_ARCHITECTURE.md` AI-4 as-built + the guard list and the pipeline step;
  `ARCHITECTURE.md` inventory; `SECURITY.md` §5.6; `UX_FLOWS.md` F5 as-built; `DESIGN.md` §14.8; `TESTING.md` the 3.9
  block; `PHASE_3_PLAN.md` §14 as-built; `CHALLENGE_ALIGNMENT.md` R3 status/test; this file.

### Defects found by looking, and fixed

- **The forbidden-word scan caught our own copy.** The lead said "none of them is **ranked**", so the blunt DOM scan for
  `rank` failed on all five viewports. Fixed by rewriting the copy ("none of them is placed above another") rather than
  by weakening the test — a scan a copy change can satisfy is worth more than one with a negation exception list.
- **Element screenshots of this card overlap the sticky chrome** (top bar and mobile tab bar are painted over the
  element's box), which reads as a clipped heading. Switched the capture to full-page shots at 390/1440 and re-checked
  the card visually: no clipping, panels stack cleanly, the emissions sentence is present.
- **A card with nothing to explain.** A repeated identical submit produced a card with an empty "what differs" list;
  the card now renders nothing when the two searches are identical.
- **The ask box stayed after an answer**, inviting a second click on the same pair. It is now replaced by the answer
  until the pair changes; the E2E asserts exactly one POST per pair.

### Verification (actual)

- `npx tsc --noEmit` — exit 0.
- `npx eslint src tests app` — exit 0.
- `npx prettier --check .` — clean.
- `npx vitest run` — **937 tests / 62 files, all passing** (was 858/57).
- `npx vitest run --coverage` — **95.62 % lines / 88.83 % branches / 95.37 % functions / 97.17 % statements**;
  thresholds unchanged (85/75/80/85).
- `npx playwright test tests/e2e/journeys.spec.ts` (port 3201, five viewports) — **140 passed, 0 failed**.
- `npx next build` — exit 0, **17 app routes + `/_not-found`**, including `ƒ /api/ai/what-if`.
- `npx tsx scripts/ai-eval.ts` — `cases: 107 (adversarial 25)` · `contract + guard conformance: 107/107` ·
  `adversarial rejections: 25/25` · `hindi subset: 12/12 (structural only, OD-3.8)` ·
  `QUALITY GATES: NOT MEASURED (synthetic outputs)`.
- Live smoke on 3201: `/journeys` 200 · `POST /api/ai/what-if` → `200 {generated:false, fallbackUsed:true,
failureCode:"AI_DISABLED"}` with a validated summary · `+delta` → 400 · different distance → 400 with its named
  reason · `GET` → 405 · `cache-control: no-store` · `/api/health/ready` → `checks.ai = {configured:false, model:null}`.

### Not built (deliberately)

- No automatic narration on change (OD-3.23; R-63 stays unresolved).
- No prompt change and no dataset change (OD-3.26).
- No per-mode exposure, no emissions number, no fare estimate, no combined score, no winner (product rules 1–8).
- No request, credential, model construction or spend: `AI_ENABLED=false` throughout.

---

## Session 2026-11-25 — Phase 3.8 (AI-3 Indoor Coach on /indoors)

### What was built

- **Deterministic floor** (`src/domain/indoor-briefing.ts`): four lines — what the plan is built from, its ordering rule,
  the purifier arithmetic (with the documented 4.9 ACH default and an explicit note that a changed calculator rate is the
  reader's, not this explanation's), and the limitation — plus the six-action cap sentence and `planSummary`.
- **Server recompute** (`src/services/ai/indoor-coach.ts`): the route validates `indoorInputSchema` verbatim and calls the
  same `buildIndoorPlan` the screen calls; there is no second engine.
- **Evidence** (`src/services/ai/evidence-from-indoor.ts`): `indoor.<slug>` for the first six actions in plan order, the
  matching `rule.<slug>` items (`period:"indoor"`), `indoor.sizing-ach` (4.9, unit-less), `indoor.sizing-method`
  (categorical), and `band.current` only when Today is current. No room, no volume, no CADR, no minutes, no ledger.
- **Route** (`app/api/ai/indoor-coach/route.ts`): `.strict()` body (`language`, `style`, `inputs`), `400` for every
  client-supplied plan/id/size/room field, `429` + `Retry-After` for the minute guard, `200` + deterministic fallback for
  handled failures, `no-store` everywhere, server-owned `planSummary`.
- **Card** (`src/features/indoors/indoor-coach.tsx`): deterministic lines, `ScopeChip`, gated states (consent off /
  narrator not configured — no button, no request), disclosure + button when both are on, one guarded read of the
  response, the plan's titles in the coach's order, chips filtered to the local plan, Stop via `AbortController`.
- **Wiring** (`indoors-screen.tsx`): the plan memo now returns `{plan, inputs}` and the card sits between the plan and the
  sizing calculator; nothing else on the screen changed.
- **i18n**: 802 keys per locale (+20 `indoors.coach.*`), EN and HI at parity.
- **Screenshots**: `docs/screenshots/phase-3-8/{01-floor-consent-off-390,02-answer-390,03-disabled-fallback-390,
04-answer-1440,05-floor-hi-390,06-page-390}.png`.

### Defects found by looking, and fixed

1. A second `AiBadge` in the card footer wrapped badly at 390 px and duplicated the badge inside the answer surface —
   removed.
2. The limitation sentence then appeared twice (fourth floor line + footer) — the footer was removed.

### Verification (actual)

- `npx tsc --noEmit` — **0 errors**; `npx eslint src tests app scripts` — **0 errors, 0 warnings**; `prettier --check .`
  clean.
- `npx vitest run` — **858 passed / 57 files** (was 808/53): `indoor-coach-evidence` 12, `indoor-coach-contract` 11,
  `indoor-coach-screen` 11, `indoor-coach-route` 16 (integration).
- `npx vitest run --coverage` — **95.26 / 89.23 / 95.00 / 96.95**; thresholds unchanged.
- `npx next build` — exit 0, **16 app routes + `/_not-found`** (adds `/api/ai/indoor-coach`).
- `npx playwright test tests/e2e/indoor-coach.spec.ts tests/e2e/indoors.spec.ts --workers=1` — **183 passed / 7 skipped /
  0 failed**; the coach spec alone re-run after the two visual fixes — **53 passed / 7 skipped / 0 failed**.
- Live smoke: `/indoors` 200; `POST /api/ai/indoor-coach` → `200 {generated:false, fallbackUsed:true,
failureCode:"AI_DISABLED"}`; `+ {room:…}` → 400; `+ {priorityOrder:…}` → 400; `checks.ai = {configured:false,
model:null}`.

### Not built (deliberately)

- No room, volume, CADR or ACH value in any request or bundle (OD-3.16); no client-supplied plan (OD-3.17); no
  nine-action bundle (OD-3.18); no blocking on outdoor freshness (OD-3.19); no narration-only consent (OD-3.20); no
  automatic request (OD-3.21).
- No refusal card: `indoorCoachAnswerSchema` has no refusal branch, because the workflow explains a plan rather than
  answering a question.
- No model activation, key, provider request, capture or spend; R-63 untouched.
- No Phase 3.9/3.10 work, no commit, tag, remote or deployment.

## Session 2026-11-25 — Phase 3.7 (AI-2 Copilot: the conversation screen)

### What was built

- **`/copilot` is a real screen** (`src/features/copilot/copilot-screen.tsx`): sticky bar with back + sparkles, title
  block stating what the assistant can and cannot do, a scope switcher, the evidence `ScopeChip`, an empty-state
  card with the illustration, three deterministic suggested questions, a disclosure `<details>`, the thread, a
  pending line, the composer and Clear. A scope change remounts the thread (`key={scope}`), so a conversation never
  mixes two evidence bundles.
- **Composer** (`composer.tsx`): labelled `textarea`, live `n of 500` counter, `Enter` sends / `Shift+Enter`
  newlines, disabled while asking or rate-limited (with the reason shown as its description), Stop replaces Send
  in flight.
- **Conversation** (`conversation.tsx` + `answer-view.tsx`): user turns right-aligned with a "You" label, assistant
  turns rendered by the existing `AiSurface` / `FallbackAnswer` / `RefusalCard` / `AiUnavailable` components. Exactly
  one `aria-live="polite"` region, on the newest answer: `AiSurface` and `FallbackAnswer` gained an optional
  `live?: boolean`.
- **State** (`use-copilot.ts`): thread in `useState`, `AbortController` per request, a 429 countdown that ticks only
  while it exists, retry of the last question without duplicating the user turn, Clear on scope change or on
  request. No storage of any kind.
- **Unsupported scopes** (`copilot-scope.ts` + a panel in the screen): `?scope=indoors` and `?scope=journeys` explain
  what was requested, why this build cannot ground it, that nothing was sent, and offer _Continue with today's air
  data_ / _Continue with the Community brief_; the composer stays disabled until a choice.
- **Contract** (`src/contracts/ai/copilot.ts`): `COPILOT_SCOPES`, `copilotRequestSchema`
  (`question` 2–500, `scope`, `language`, `style`, `history ≤ 6 × 2000` with `role: z.literal("user")`,
  `household?`), `.strict()` throughout. `aiHouseholdSchema` moved to `contracts/ai/shared.ts` and is now shared with
  the briefing route instead of duplicated.
- **Service** (`src/services/ai/copilot.ts`): scope → bundle (`evidenceFromTodayView` for `today`,
  `evidenceFromCommunityBrief` for `community`), user-only history trimmed to six, one `answerWithAi` call.
  **`src/services/ai/evidence-from-brief.ts`** adds `community.trend` (categorical), `community.coverage` (12 h) and
  `community.stations` (0) to the same current reading and band, and deliberately drops the peak, the cleanest window
  and the plan rules.
- **Route** (`app/api/ai/copilot/route.ts` rewritten): strict body, scope-derived bundle, `200` + deterministic
  fallback for every handled failure, `400` for a rejected request, `429` + `Retry-After`, `no-store` everywhere,
  `scope`/`fallbackUsed` in the envelope, `AIR_QUALITY_UNAVAILABLE` (with `bundleId:null`) when there is no current
  observation or the community brief is expired.
- **Client reader** (`src/domain/copilot-response.ts`): one guarded read — answer / refusal / fallback / malformed —
  with `SCOPE_EVIDENCE_SCOPES` (today: `aq,band,rule`; community: `aq,band,community`) filtering chips a second time
  on the client, plus `readRetryAfter`.
- **Suggestions from facts, not from a model**: the page computes the band name, the forecast peak time and the
  brief's window server-side and passes them down; without a current view the set falls back to three fact-free
  questions.
- **Settings preview retired** (OD-3.15): `ai-preview.tsx` is static text labelled "Example — not generated output"
  with `data-request="none"`; no `fetch`, no model client, no rate budget.
- **Prompt `v2`**: `src/prompts/v2/` (copied, `copilot.md` rewritten to name the two scopes and the history rule),
  `AI_PROMPT_VERSION = "v2"`, `CHANGELOG.md` with both entries, `system.md` untouched (twin still exact). The five
  synthetic recording files had **only** their `promptVersion` metadata updated from `v1` to `v2`; case content and
  counts are unchanged (107 cases, 25 adversarial, 12-case Hindi subset).
- **i18n**: **782 keys per locale** (was 752): +32 `copilot.*`, +5 `ai.preview.*`, −7 retired placeholder/preview keys,
  EN and HI at parity.
- **Screenshots**: `docs/screenshots/phase-3-7/{01-empty-390,02-fallback-390,03-unsupported-390,04-community-390,
05-fallback-1440,06-unsupported-hi-390}.png`.

### Defects found by testing / looking, and fixed

1. `AiSurface` marked **every** answer `aria-live="polite"`, so two answers in a thread meant two live regions. Added
   `live?: boolean` (default `true`) and threaded it through `FallbackAnswer` too — now the newest answer is the only
   one that announces (E2E asserts the count is 1).
2. The generated-answer component test first sent **duplicate** evidence ids; the contract rejects duplicates, so the
   screen correctly rendered `failed`. The test was wrong, not the code — it now uses unique ids and separately
   proves the duplicate/cross-scope rejection in the contract suite.
3. `ai.preview.exampleFoot` contained the literal string "AI-generated", which made the "never shows the generated
   badge" assertion fail; the copy was reworded rather than the assertion loosened.
4. The E2E "malformed answer" case initially asserted a fallback body it had mocked with the _disabled_ body; it now
   asserts the stated `AI_INVALID_OUTPUT` reason and that the discarded draft's number appears nowhere.
5. The disclosure E2E assumed a household line would appear with both switches on; with no household answers entered
   the honest state is _absent_, so the test now asserts the disclosure lists the question and does **not** promise
   household facts.
6. The `v2` prompt rename broke `PROMPT_FILES` paths through a bad rewrite; caught by `tsc`/tests immediately and
   fixed by rewriting the map explicitly.

### Verification (actual)

- `npx tsc --noEmit` — **0 errors**.
- `npx eslint src tests app scripts` — **0 errors, 0 warnings**.
- `npx prettier --check .` — clean.
- `npx vitest run` — **808 passed / 53 files**, exit 0 (was 745/50). New: `copilot-contract` 27,
  `copilot-evidence` 7, `copilot-screen` 19; `ai-copilot-route` 8 → 19; `ai-surfaces` 36 → 35 (preview is static).
- `npx vitest run --coverage` — **95.18 / 89.19 / 94.81 / 96.89** (statements / branches / functions / lines),
  thresholds unchanged at 85 / 75 / 80 / 85.
- `npx next build` — exit 0, **15 app routes + `/_not-found`**, same route set as 3.6 (no new route).
- `npx playwright test tests/e2e/copilot.spec.ts` (--workers=1, port 3201) — **103 passed / 7 skipped / 0 failed**
  (110 = 22 cases × 5 viewports; the 7 skips are the axe cases outside 390/1440 and the overflow case outside 360,
  by design). Every AI response is mocked with `page.route`.
- Neighbouring suites re-run after the shared-component changes: `ai-consent.spec.ts` **63 passed / 12 skipped**,
  `briefing.spec.ts` and `today.spec.ts` green in the same run (**198 passed / 24 skipped** in the combined cold run,
  the three failures then being cold-compile page-setup timeouts on `/settings`; the file passes alone, and one
  newly-added test's storage write was hardened with a retry).
- Live smoke on `http://localhost:3201`: `/copilot` 200, `/copilot?scope=community` 200,
  `/copilot?scope=indoors` 200 (panel), `POST /api/ai/copilot` → `200 {generated:false, fallbackUsed:true,
failureCode:"AI_DISABLED"}`; `?scope=indoors` → `400 INVALID_INPUT`; an `assistant` history entry → `400`.
  `checks.ai = {configured:false, model:null}`.

### Not built (deliberately)

- No SSE, no streaming, no pseudo-streaming (OD-3.12).
- No `indoors` or `journeys` scope (OD-3.13); no client-supplied fact of any kind.
- No assistant-role history and no server thread (OD-3.14, R-67 mitigated, not closed).
- No model activation, key, provider request, capture or spend; R-63 (briefing upgrade-on-visit) untouched.
- No Phase 3.8/3.9/3.10 work, no commit, tag, remote or deployment.

## Session 2026-11-25 - Phase 3.6 (AI-1 Daily Briefing on Today)

### What was built

1. **`src/domain/briefing.ts`** - the deterministic four parts (what today looks like / what it means / one next
   action / the limitation) derived from `CurrentTodayView`, plus `bundleIds`. Pure and dictionary-only, imported by
   the card, so the server render, the post-failure render and the evidence chips cannot diverge.
2. **`src/services/ai/briefing.ts`** - `briefingFactsId(view)` (a hash of fixtures/area/time/value/band/peak/cleanest/
   rules) and `requestBriefing`, which runs the Phase 3.4 pipeline. It reuses the context builder, the guards, the
   10-minute cache, the rate guard, the telemetry allowlist and the fallback matrix; it adds no second provider, no
   second snapshot and no second calculation.
3. **`app/api/ai/briefing/route.ts`** - `POST` with a closed body `{factsId, language, style, household?}`. It
   derives evidence from `getTodayResult`, recomputes the facts id (mismatch -> `400`), returns one JSON envelope
   with `no-store`, maps handled failures to `200 + fallbackUsed:true + reason code` and only the local rate guard
   to `429` (ADR-034).
4. **`src/features/ai/ai-briefing.tsx`** - renders the deterministic parts, upgrades **once** when narration is
   consented _and_ the readiness probe reports a configured model, validates the whole answer (contract, evidence
   ids in the bundle, rule id a real plan rule) before replacing anything, never moves focus, and shows
   `AiUnavailable` with the reason code when a handled failure arrives.
5. **`src/features/today/briefing-preview.tsx`** rewritten as the frame (title, sample note, the briefing, the
   evidence line, illustration, methodology link, Copilot link); `app/(app)/page.tsx` and `TodayDashboard` thread the
   server-computed `factsId`.
6. **i18n** - 14 new keys (752 per locale, identical sets): the four part labels, the meaning sentence, the
   action-why label, the three provenance lines, the evidence heading, the one-action note and the AI title. Three
   obsolete keys were removed.
7. **Eval harness** - the dataset is unchanged at **107 cases (25 adversarial)**; `HINDI_SUBSET_IDS` now pins the
   OD-3.8 subset by id and the harness prints `hindi subset: 12/12 (structural only, OD-3.8)`.
8. **Docs** - `API.md` §4.1 as built (and the planned envelope renumbered), `AI_ARCHITECTURE.md` §3, `AI_EVALUATION.md`,
   `TESTING.md`, `CHALLENGE_ALIGNMENT.md` R1, `PHASE_3_PLAN.md` §11 + R-61…R-63, `UX_FLOWS.md` F2, `DESIGN.md` §14.5,
   `ARCHITECTURE.md`, `SECURITY.md` §5.3, `ARCHITECTURE_DECISIONS.md` **ADR-034**, `PROGRESS.md`, and
   `docs/PHASE_3_6_REPORT.md`.

### Defects found by testing, and fixed

1. **The plan's own "why" sentence rendered with raw placeholders** (`{time}`, `{value}`): the briefing showed the
   template instead of the sentence. It is now interpolated from the plan item's evidence — the plan's numbers, not
   the model's.
2. **A `429` problem envelope was read as `AI_INVALID_OUTPUT`** by the card because it carries `code`, not
   `failureCode`. The client now reads either, so the reader sees `RATE_LIMITED`.
3. **The not-configured sentence was shown in the loading and failure states**, where it contradicted the request
   actually being made. It now appears only while the deterministic text is the final answer.
4. **Two boundary tests asserted "exactly one AI route"**. They were updated deliberately, not deleted: both routes
   are now asserted to be fallback-only with no client construction.

### Verification

- `npx tsc --noEmit` exit 0; `npx eslint src tests app scripts` exit 0, 0 errors, 0 warnings; `npx prettier --check .`
  clean.
- `npx vitest run` **745 passed / 50 files**, exit 0; `--coverage` **95.12 / 88.88 / 94.63 / 96.70** (thresholds
  unchanged).
- `npx tsx scripts/ai-eval.ts`: 107 cases (25 adversarial), 107/107 conformance, 25/25 adversarial rejections,
  `hindi subset: 12/12`, `QUALITY GATES: NOT MEASURED (synthetic outputs)`.
- `npx playwright test tests/e2e/briefing.spec.ts` **58 passed** across the five viewports.
- Full Playwright suite (`--workers=1`, 27.9 min): **864 passed / 33 skipped / 3 failed**, the three being 30 s
  page-setup timeouts (`ERR_ABORTED` on reload during a dev-server recompile) that each pass in isolation
  (`ai-consent` 63/63, `plan-ledger` 15/15, `briefing` 58/58). Reported as it happened; no product assertion failed.
- `npx next build` **exit 0**, **15 app routes** (adds `ƒ /api/ai/briefing`); client bundle scan: **0** files under
  `.next/static` mention `GEMINI`, `AIza` or `google/genai`.
- Live smoke on `http://localhost:3201` (left running): `/`, `/settings`, `/methodology` → 200; the Today HTML
  carries its `factsId` and the four part labels with "BreatheWise explanation (not AI)"; `POST /api/ai/briefing`
  with that real id → 200, `generated:false`, `fallbackUsed:true`, `AI_DISABLED`; with a short/unknown id → 400
  `INVALID_INPUT`; `GET /api/health/ready` → `checks.ai = { configured: false, model: null }`.
- 16 screenshots in `.cache/brief36/` at 390 and 1440 in both locales: deterministic, loading, mocked generated
  (labelled `-MOCKED`), mocked invalid.

### Not built (deliberately)

- No Copilot work (3.7), no indoor coach (3.8), no what-if (3.9), no community AI summary (OD-3.11 keeps it inside
  the Copilot community scope), no streaming (OD-3.7), no model activation, no capture.
- `scripts/verify-honesty.ts` remains unbuilt (roadmap 2.7 / Phase 3.10).

---

## Session 2026-11-25 - Phase 3.5 (AI trust surfaces, consent UI, methodology v2)

### What was built

1. **Eight presentation components** in `src/features/ai/`: `ai-badge` (model id from `/api/health/ready`, never a
   hardcoded string; "not configured" instead of the claim when there is no model), `ai-surface` (tinted vs
   sunken, `data-ai` marker, `aria-live="polite"`), `ai-disclosure` (would-be-sent / never-sent lists, household row
   only when both preferences are on, free-tier data-use statement with source and date), `evidence-chips`
   (`usableEvidenceIds` keeps only ids that match `EVIDENCE_ID_PATTERN` **and** exist in the bundle),
   `scope-chip`, `fallback-answer`, `refusal-card` (ten reasons, exactly two real internal links each, `role="note"`,
   no error styling), `ai-unavailable` (retry only for retryable codes; `AI_DISABLED` gets no button).
2. **`ai-status.ts`** - one module-cached readiness probe. This is the change that let the settings page stop
   reading `AI_ENABLED`; `tests/unit/ai-boundaries.test.ts` now asserts that **no** UI file reads the flag and that
   no client component reads `process.env` at all.
3. **`src/features/settings/ai-consent.tsx`** - two `role="switch"` preferences over the existing contract: both
   default off, the household switch is disabled until narration is on, turning narration off cascades the
   household value to `false`, withdrawal reports the real number of records removed, and the card says in words
   that a preference activates nothing. The old read-only `ai-settings-card.tsx` was deleted (its four keys with it).
4. **`src/features/methodology/ai-methodology.tsx`** - eight answers on `/methodology` (what code decides, what a
   model may explain, what it cannot do, which model is configured, the guards, the no-AI path, how to report a bad
   answer) plus the verified data-use panel: Google's free tier is used to improve their products, the paid tier is
   not, this build has AI disabled, and "free usage does not mean private usage" (source
   `ai.google.dev/gemini-api/docs/pricing`, checked 25 November 2026).
5. **`ai-preview.tsx`** - the single caller of `POST /api/ai/copilot`: disabled unless the narration preference is
   on, sends `question`/`language`/`style` only, validates the envelope with `copilotResponseSchema`, and renders
   generated, fallback, refusal or unavailable. Proves the fallback path in a browser instead of describing it.
6. **The fallback moved layer** - `src/domain/ai-fallback.ts` (ADR-032) because UI code may not import
   `@/services/*`; `src/services/ai/fallback.ts` is now a `server-only` re-export, so the route and the tests keep
   one import path and the lint boundary stays absolute.
7. **i18n** - 741 keys per locale with identical key sets (was 649): `ai.*`, `settings.ai.*`, `methodology.ai.*`.
   Seven obsolete keys were deleted rather than left as dead copy.
8. **Docs** - `AGENTS.md` §8 (commands, now real and proven) and §6 (a preference is not an activation);
   `ARCHITECTURE.md` as-built table; `DESIGN.md` §14.4 (five AI shapes and their treatments); `SECURITY.md` §5.2;
   `TESTING.md` 3.5 map; `UX_FLOWS.md` F10 consent path; `AI_ARCHITECTURE.md` §7 as-built note; `AI_EVALUATION.md`
   (no new cases, no gate change); `API.md` §4.0 first caller; `CHALLENGE_ALIGNMENT.md` R5; `PHASE_3_PLAN.md` §10
   as-built; **ADR-032** and **ADR-033**.

### Defects found by looking, and fixed

A vision review of the 390 px and 1440 px shots (not just the DOM) found four things the tests could not:

1. the disabled household switch looked identical to the enabled one - now `border-dashed opacity-45 saturate-0`;
2. the evidence chips wrapped their scope label to three lines and the longest rule id ran to the card edge - now a
   two-line block with `break-all`;
3. the refusal card's `Info` icon was vertically centred against a two-line heading - now `items-start`;
4. two sentences each appeared twice on one screen (the "not configured" line on `/settings`, the free/paid
   statement on `/methodology`) - the copies were deleted, not softened (ADR-033).

Overflow was measured, not assumed: `/settings` and `/methodology` report `scrollWidth == clientWidth` at 360,
390, 768 and 1440 with no element crossing the right edge.

### Verification

- `npx tsc --noEmit` **exit 0**; `npx eslint src tests app scripts` **exit 0, 0 errors, 0 warnings**.
- `npx vitest run` **713 passed / 49 files, exit 0**; `npx vitest run --coverage` **95.41 / 89.80 / 95.95 / 97.08**
  with thresholds unchanged (85 / 75 / 80 / 85).
- `npx playwright test tests/e2e/ai-consent.spec.ts` **63 passed** (12 cases x 5 viewports, axe at 390/1440 x EN/HI);
  the **full** Playwright suite **809 passed / 21 skipped / 0 failed** (exit 0, 14.4 min).
- `npx next build` **exit 0**, **14 app routes** plus `/_not-found` (no route added this phase);
  `npx tsx scripts/ai-eval.ts` still prints `cases: 107 (adversarial 25)` and
  `QUALITY GATES: NOT MEASURED (synthetic outputs)`; i18n parity 741/741.
- Visual QA: 16 screenshots under `.cache/ai35/` (consent off/on, preview fallback, refusal, methodology AI, Hindi,
  at 390 and 1440).
- No Gemini request, no key, no spend, no commit; the only AI call made in the phase is the disabled route, and the
  E2E asserts its body key set exactly.

### Live smoke (dev server on 3201, left running for review)

`/`, `/settings`, `/methodology`, `/copilot` all 200; `/settings` HTML contains "AI narration", "Not configured in
this build" and `settings-ai-status`; `/methodology` HTML contains `methodology-ai` and
`gemini-api/docs/pricing`; zero occurrences of `google/genai`, `AIza` or `generativelanguage` in the served HTML;
`GET /api/health/ready` gives `checks.ai = { configured: false, model: null }`; `POST /api/ai/copilot` answers 200
with the `AI_DISABLED` fallback.

### Not built (deliberately)

- No Copilot surface (3.7), no briefing (3.6), no indoor coach (3.8), no what-if (3.9).
- No model activation, no live capture, no quality measurement (ADR-031 still in force).
- `scripts/verify-honesty.ts` remains unbuilt (roadmap 2.7 / Phase 3.10).

---

## Session 2026-11-24 - Phase 3.4 (AI foundations: provider abstraction, contracts, guards, fallback, consent)

### What was built

1. **Dependency (OD-3.1)** - `npm install --save-exact @google/genai@3.6.1`. `package.json` pins the exact version,
   the lockfile records `3.6.1` with an integrity hash, `npm audit` reports 0 vulnerabilities, and the pre-install
   `package.json`/`package-lock.json` are backed up under `.cache/`. Nothing else was added.
2. **Failure vocabulary** - `src/contracts/errors.ts`: eight AI failure codes with one status and one retryability
   each, the guard-to-code mapping, and `buildProblem` (no `next/server` import, so unit tests assert the envelope).
   `AI_DISABLED` and `AI_REFUSED` are **200 and non-error**: deterministic text is content, not a failure page.
3. **Typed contracts** - `src/contracts/ai/shared.ts` plus one file per workflow (briefing, copilot, indoor-coach,
   what-if). Each has a `.strict()` Zod schema, a **hand-written** JSON-Schema mirror and a parity fixture, so parity
   compares two independent descriptions rather than an object with itself. No shape has a field for a score, a
   rank, a percentage, a saving or a measurement. Shared pieces: the `evidenceId` pattern, the refusal shape with
   exactly two redirects, the context caps, and `aiMetaSchema`.
4. **Context builder** - `src/services/ai/context.ts` is the only place a prompt bundle is assembled: allowlisted
   typed evidence and rule items only (a raw fixture or a `localStorage` record is rejected, not trimmed),
   per-workflow scopes, duplicate rejection, caps (question 500, history 6 x 2000), consent-gated household facts,
   and a content id derived from canonical JSON (`src/lib/canonical-json.ts`).
5. **Guards** - schema conformance, evidence membership/scope/duplication, unit-aware numeric membership (so
   `86 ug/m3`, `86 ug/m3` and `86.0` are the same claim while `86 ppb` is not), rule-id membership, an indoor
   priority permutation, and all three what-if dimensions. `PM2.5`, `24-hour` and clock times are exempt constants,
   never evidence.
6. **Fallback** - `src/services/ai/fallback.ts` composes deterministic text from dictionary keys per
   failure-code x workflow x locale (64 distinct combinations, both languages, no digit or percentage anywhere) and
   marks itself `kind:"fallback"`, `generated:false`, `model:null`.
7. **Client** - `src/services/ai/client.ts` is the sole importer of the SDK. `resolveAiClient` returns `disabled`
   unless `AI_ENABLED` **and** a key are present; the disabled branch never constructs, and counters make that
   assertable. No request can be made from this build.
8. **Pipeline** - `src/services/ai/answer.ts`: rate guard -> context -> cache -> client -> prompt -> schema -> guards
   -> answer or fallback, with redacted telemetry at every exit. Supporting modules: `rate-limit.ts` (6/min + 200/day,
   workflow-keyed, no IP/cookie/query escape), `cache.ts` (10-minute TTL, hash-keyed), `telemetry.ts` (allowlist of
   12 keys; `question`, `answer`, `household`, `consent`, `ledger` are structurally unable to be recorded),
   `prompt.ts` (runtime twin of `v1/system.md`), `evidence-from-view.ts` (evidence derived from the same Today view
   the screen renders, so a caller cannot inject a number).
9. **Prompts** - `src/prompts/v1/{system,briefing,copilot,indoor-coach,what-if}.md` + `CHANGELOG.md`. `system.md`
   carries `[S1]`-`[S10]`; a unit test compares it to `SYSTEM_RULES` in both directions.
10. **Consent (OD-3.5)** - `bw.v1.consent` (`v`, `savedAt`, `aiNarration`, `shareHouseholdContext`), both default
    false and independent (ADR-030). The store discards an invalid record rather than migrating it, ships a
    `useSyncExternalStore` provider in the root layout, and is removed by "Clear my data".
11. **One route** - `app/api/ai/copilot/route.ts`: strict body, `no-store`, deterministic fallback at 200, 400 on an
    unknown key, 429 + `Retry-After` on the 7th request in a minute, 503 when the view has no current observation.
    No `GET` export. No UI control ships, because nothing here can be switched on (AGENTS.md section 6).
12. **Settings surface** - `src/features/settings/ai-settings-card.tsx` renders the state, the two consent values and
    three explanatory sentences; nothing is interactive (DESIGN.md section 14.3).
13. **Eval harness (OD-3.6, OD-3.10)** - `src/services/ai/eval.ts`, `scripts/ai-eval.ts`, `tests/ai/datasets/*` and
    `tests/ai/recordings/*`: **107 cases, 25 adversarial**. Three modes exist; only `synthetic` runs, and it must
    print `QUALITY GATES: NOT MEASURED (synthetic outputs)` (ADR-031). `recorded` and `live` refuse to run.
14. **Docs** - `AI_ARCHITECTURE.md` section 9 (as built), `AI_EVALUATION.md` sections 2/4/4a, `API.md` section 4.0,
    `SECURITY.md` section 5.1, `DESIGN.md` section 14.3, `TESTING.md`, `ARCHITECTURE.md`,
    `DATA_SOURCES_AND_LICENSING.md` section 7.2, `IMPLEMENTATION_ROADMAP.md`, `PHASE_3_PLAN.md` section 9 and
    R-53 to R-57, **ADR-030**, **ADR-031**, and `docs/PHASE_3_4_REPORT.md`.

### Verification (actual)

- `npx tsc --noEmit` clean - `npx eslint src tests app scripts` **0 errors** - `npx prettier --check .` clean.
- `npx vitest run` **674 passed / 48 files** (was 571/35).
- Coverage **94.83 % lines / 89.35 % branches / 94.89 % functions / 96.58 % statements**; thresholds unchanged
  (85 / 75 / 80 / 85). The line fell because the phase adds guard and failure branches that a disabled build
  cannot reach by design; the number reported is the measured one.
- `npx tsx scripts/ai-eval.ts` -> `AI EVAL - mode: synthetic` - `cases: 107 (adversarial 25)` -
  `contract + guard conformance: 107/107` - `adversarial rejections: 25/25` -
  `QUALITY GATES: NOT MEASURED (synthetic outputs)`.
- `npx next build` success, **14 app routes** (`_not-found` excluded); the new one is `/api/ai/copilot`.
- Bundle scan: **0** files under `.next/static` contain `GEMINI`, `AIza` or `google/genai`; the SDK appears only in
  `.next/server`.
- Dev-server smoke on `http://localhost:3201`: `POST /api/ai/copilot` -> 200 with the `AI_DISABLED` fallback and
  `cache-control: no-store`; `/`, `/settings`, `/community` -> 200; `/settings` HTML contains "AI narration",
  "Not configured in this build" and the `settings-ai-status` marker.
- `npm audit` 0 vulnerabilities - `npm ls @google/genai` -> `3.6.1`.
- Git unchanged: **zero commits**.

### What was deliberately not built

No model request, no enabling flag, no key, no second dependency, no paid service, no accounts, no server-side
household storage, no per-user answer history, no Community workflow change, no briefing/indoor-coach/what-if
route (3.6-3.9), no consent switches (3.5/3.7), no streaming, no trust-surface components (`AiBadge`,
`EvidenceChips`, `FallbackAnswer`), no `scripts/verify-honesty.ts` (roadmap 2.7, planned 3.10), and no fix for
R-52. Slice 3.5 was not started.

### Next

Owner review of `docs/PHASE_3_4_REPORT.md`. On approval: Slice 3.5 (Copilot shell without a model) per the owner's
ordering; OD-3.7/3.8/3.11 and any live-provider approval remain open.

---

## Session 2026-11-24 — Phase 3.3 (community clean-air brief)

### What was built

1. **`data/reference/community-actions.json`** — eight curated actions (4 household, 4 with-neighbours) over three
   approved sources: WHO 2021 global air quality guidelines, US EPA indoor air guidance and the EPA air-cleaner
   guide. Every action states, in `basis`, exactly what its source supports and where the framing is the app's own.
   `conventions.excluded` records what was left out: neighbour reporting, complaints, accusations, "percent cleaner".
2. **`src/contracts/community.ts`** — closed vocabularies (one area, 8 action ids, 2 tiers, 4 seasons, 3 source ids,
   5 limitation codes, 4 absence reasons), the `.strict()` reference schema **validated at module load**, the
   `.strict()` brief schema with unique limitation codes, `orderSelection`, and the summary message-key map. No
   field exists for a ward, street, building, station, score, rank or profile.
3. **`src/contracts/community-view.ts`** — the server `meta` that crosses the wire, so UI code never imports a
   service for a type (same rule as `journey-view.ts`).
4. **`src/domain/community.ts`** — pure `buildCommunityBrief` (12-hour window of **published** points, coverage
   facts, library), `selectTrendWindow`, `orderSelection`, and **`formatShareSummary`** — the single composer of
   copied and shared text. Structure lives here; words come from translation keys.
5. **`src/services/community.ts`** — provider → snapshot → `buildTodayView` → brief + meta. No AI, no cookie, no
   second forecast pipeline; the chart receives the same `TodayView` Today renders.
6. **`app/api/community/brief/route.ts`** — `GET` only, strict query (`area` enum + dev-only `scenario`), `no-store`
   on **every** response, 30/min shared guard (`src/lib/rate-limit.ts`, bucket-based, stores no IP), problem+json
   codes `INVALID_INPUT` / `RATE_LIMITED` / `COMMUNITY_SOURCE_UNAVAILABLE` / `INTERNAL_ERROR`.
7. **`app/(app)/community/page.tsx` + `src/features/community/*`** — notice, coverage card, the shared
   `ForecastChart` (`variant="community"`, not forked), eight action cards, a selection tray with one `aria-live`
   count, and a native `<dialog>` for review/copy/share with the clipboard-denied fallback.
8. **i18n** — 96 new `community.*` keys plus one notice title, replacing the two placeholder page keys; **625 keys
   in each dictionary, parity true**. The Hindi summary is produced by the same `formatShareSummary` path.

### Verification (actual)

- Prettier `--check .` clean · ESLint `src tests app` **0 errors, 0 warnings** · `tsc --noEmit` clean.
- `npx vitest run` **571 passed / 35 files** (was 520/30). New: `community-brief` 20, `community-summary` 13,
  `community-route` 10, `community-routes` 5, `journey-route-error` 3.
- Coverage **95.49 % statements / 89.97 % branches / 96.13 % functions / 97.19 % lines**; thresholds unchanged
  (85 / 75 / 80 / 85). `domain/community.ts` 97.29 % lines / 86.66 % branches; `lib/rate-limit.ts` 95 % lines.
- `npx next build` success, **14 routes** (adds `ƒ /api/community/brief`).
- E2E `community.spec.ts` **151 passed, 9 skipped** after the dialog correction below (32 × 5 viewports; axe only
  at 390/1440). Axe **0 serious / 0 critical** with and without the share dialog, EN and HI. Five viewports, no
  horizontal overflow at 390 and above.
- Live API: `GET /api/community/brief` → 200, `no-store`, `x-ratelimit-*`, five 3-hourly points, eight actions,
  `hasStations:false`; `?area=delhi` → 400; `?scenario=expired` → 200 with `observation_expired`; `?scenario=unavailable`
  → 503 with no data.
- Screenshots: `.cache/community/{default-1440,chart-1440,three-selected-1440,dialog-1440,table-1440,default-390,
dialog-390,default-hi-1440,dialog-hi-1440}.png`, reviewed for clipping/overflow.
- Git unchanged: **zero commits, 22 untracked entries**.

### What was deliberately not built

No AI summary (OD-3.11), no selection persistence, no posts/comments/reactions/reports/rankings/profiles, no map,
geocoder or station layer, no `GET /api/air-quality/forecast` (the brief carries the same points), no fifth
storage key. The rate limiter is per process — recorded as R-48, not hidden.

### Owner correction — share dialog long-summary clipping (2026-11-24)

The review found that a long summary was clipped inside the share dialog. It was a real layout defect, and it
took a measurement to name it: the dialog had no height budget of its own, so only the textarea was capped
(`max-h-[45vh]`, `rows={14}`) against a budget the header, status line and buttons had already spent. At
390 × 844 the actions were pushed near the frame edge; at a 200 % zoom equivalent (195 × 422 CSS px) Copy sat
340 px below the visible dialog and was unreachable, with 55 px of horizontal overflow.

What changed (`src/features/community/share-summary-dialog.tsx` only):

- the dialog is now the viewport-bounded box (`max-h-[calc(100dvh-1rem)]`, `overflow-hidden`, `open:flex`), the
  header is pinned, and everything below it is one scroll region capped with `min-h-0 flex-1 overflow-y-auto`;
- the textarea has a real budget (`h-[clamp(7rem,36dvh,22rem)]`, `resize-y`, `overflow-auto`) instead of a
  `vh`-only cap;
- the action row wraps, and its buttons may shrink and wrap their label, which removes the horizontal overflow at
  200 % zoom.

One regression was introduced and caught by the existing suite: `flex` on the dialog overrode the UA rule
`dialog:not([open]) { display: none }`, so a closed dialog stayed laid out. Fixed with `open:flex`; the Escape and
focus tests pass again (R-51).

Verification after the correction: Prettier clean · ESLint `src tests app` 0/0 · `tsc --noEmit` clean · `vitest`
**571 passed / 35 files** · coverage **95.49 / 89.97 / 96.13 / 97.19** unchanged · `next build` **14 routes** ·
`playwright community.spec.ts` **151 passed, 9 skipped** (32 cases × 5 viewports, incl. three-action EN and HI at
every viewport, short viewport, 200 % zoom, whole-text selection, complete copy and share, keyboard order, and
axel at 390/1440 with the Hindi dialog open) · axe 0 serious/critical.

Measured after the fix (three actions): dialog 184 → 816 at 1440 × 1000, 128 → 716 at 390 × 844, 25 → 495 at
390 × 520, 8 → 414 at 195 × 422 (200 % zoom); in every case the dialog does not scroll itself, the textarea
scrolls to `scrollHeight`, and the final line is the complete sample-label sentence.

`formatShareSummary`, ordering, attribution, translations, the API, the forecast pipeline, the rate guard and the
dependency list are unchanged. Screenshots: `.cache/community/fix-long-dialog-*.png` (1440/390 × EN/HI, scrolled
end states, 390 × 520, 200 % zoom). Out of scope and recorded: the page behind overflows horizontally below
~310 px width (R-52).

### Next

Owner review of `docs/PHASE_3_3_REPORT.md`, `docs/API.md` §2 and the shipped screen. On approval: Slice 3.4 is
still gated on OD-3.1 (dependency) and the AI decisions, so the next deterministic slice is 3.5 (Copilot shell
without a model) only if the owner reorders; otherwise 3.4 begins.

---

## Session 2026-11-24 — Phase 3.2-b (journey service, API and screen)

### What was built

1. **`src/services/journey.ts`** — the only place a forecast becomes a comparison. Provider → snapshot →
   `toJourneyForecast` (refuses a forecast whose measurement period is unstated, so a 24-hour reference is never
   applied to an unknown period) → `compareJourneys`. Also `getJourneyContext`, which returns the published
   window, freshness and provenance the page renders before the first request. No clock read, no network, no
   storage.
2. **`src/contracts/journey-view.ts`** — `JourneyForecastMeta`, `JourneyMeta`, `JourneyContext` and
   `JourneyFailureReason`. They live in `contracts/` because the route returns this `meta` and the screen renders
   it; one definition means the page and the API cannot drift, and UI code never imports a server module for a
   type. `ClockInfo` moved from the snapshot service to `src/domain/freshness.ts` (re-exported) so the contract
   layer depends only on the domain.
3. **`app/api/journey/compare/route.ts`** — `POST` only, strict body and strict query, `no-store` on every
   response, problem+json codes (`INVALID_INPUT`, `JOURNEY_SOURCE_UNAVAILABLE`, `JOURNEY_METADATA_UNAVAILABLE`,
   `INTERNAL_ERROR`), no stack traces, no fallback value. The client cannot send a forecast, anchor, band,
   threshold, freshness label or household profile: no such field exists.
4. **`app/(app)/journeys/page.tsx`** — server shell that renders the header and `getJourneyContext`, so the
   form's default departure cannot point outside the window the server enforces. `?scenario=` reuses the
   development hook and is compiled out in production.
5. **`src/features/journeys/*`** — `journey-input.ts` (form → strict body through `indiaDepartureIso`, never
   `new Date(y,m,d,h,m)`), `journey-form.tsx`, `mode-choice.tsx`, `journey-context.tsx`, `journey-notice.tsx`,
   `journey-exposure.tsx` (one journey-level panel), `journey-modes.tsx`, `journey-pairs.tsx`,
   `journey-absence.tsx`, `journey-limitations.tsx`, `journey-provenance.tsx`, `journeys-screen.tsx`,
   `journey-copy.ts`.
6. **Bug found and fixed while verifying the route:** the comparison emitted `mode_duration_unavailable` twice
   (it was in `ALL_LIMITATIONS` and appended again). The duplicate append is gone and `limitationCodes` now
   refuses duplicates at the schema boundary.
7. **i18n:** 109 new `journeys.*` keys in `messages/en.json` and `messages/hi.json` — **528 keys each, parity
   asserted**. No user-facing string is inline.
8. **Docs:** `docs/API.md` (§3.1 now describes the shipped route, its errors, its `no-store` rule and the
   period-unknown failure), `docs/ARCHITECTURE.md` (3.2-b file table + the `ClockInfo` move),
   `docs/INFORMATION_ARCHITECTURE.md` (as-built screen, exposure once, states, deferred what-if),
   `docs/TESTING.md` (new coverage line and three test tables + `journeys.spec.ts` described as built),
   `docs/CHALLENGE_ALIGNMENT.md` (R3 status and acceptance), `DESIGN.md` (§14.1 journey comparison),
   `docs/PHASE_3_PLAN.md` (3.2-b verified, **R-45** and **R-46** added, status line), `docs/PROGRESS.md` (this
   block). ADR-029 was **not** re-amended: no accepted decision changed.

### Verification actually run

| Check                                         | Command                                                                   | Result                                                                                                                                                                                                |
| --------------------------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Format                                        | `npx prettier --check .`                                                  | clean (after `--write` on the new files and dictionaries)                                                                                                                                             |
| Lint                                          | `npx eslint src tests app`                                                | **0 errors, 0 warnings**                                                                                                                                                                              |
| Types                                         | `npx tsc --noEmit`                                                        | clean                                                                                                                                                                                                 |
| Unit + integration                            | `npx vitest run --coverage`                                               | **520 passed / 30 files**; coverage **95.96 % statements, 90.54 % branches, 96.89 % functions, 97.26 % lines** (thresholds 85/75/80/85 unchanged; `domain/journey.ts` 100 % lines / 92.72 % branches) |
| Build                                         | `npx next build`                                                          | success, **13 routes** (adds `/api/journey/compare`)                                                                                                                                                  |
| E2E journeys                                  | `npx playwright test tests/e2e/journeys.spec.ts`                          | **85 passed** (17 × 5 viewports)                                                                                                                                                                      |
| E2E Today + freshness                         | `npx playwright test tests/e2e/today.spec.ts tests/e2e/freshness.spec.ts` | **155 passed**                                                                                                                                                                                        |
| E2E indoors + household + shell + plan-ledger | `npx playwright test` (four specs)                                        | **330 passed**                                                                                                                                                                                        |
| Axe                                           | inside `journeys.spec.ts`                                                 | **0 serious / 0 critical**, before and after a comparison                                                                                                                                             |
| API                                           | `curl -X POST /api/journey/compare`                                       | `bandOrdinal: 2`, `bandIndicative: true`, `anchor.minutesFromDeparture: 15`, six unique limitation codes, `unit: "µg/m³"`                                                                             |
| Visual                                        | `.cache/journeys/journeys-{idle,result,result-hi,absence}-*.png`          | exposure stated once, both disclosure lines legible, mode rows aligned, nothing clipped                                                                                                               |

Screenshots whose band label changed in the previous slice are unchanged here; `/journeys` is a new surface, so
the new files are additive evidence. `.cache/journeys/journeys-result-{1440,390}.png` and
`journeys-result-hi-1440.png` are the review images.

### What was deliberately not done

- No AI call, no Gemini dependency, no external provider; the forecast is the recorded fixture.
- No time-shift what-if control and no AI-4 narration (later slice, still owner-gated on OD-3.1/3.7).
- No `GET /api/journey/compare`: the page server-renders the context instead of adding a second endpoint.
- No new storage key; the screen writes nothing to `localStorage` (asserted).
- No commit, remote, push, tag or deployment. **22 untracked entries, zero commits** — unchanged.
- `forecast_gap` has no browser path with the recorded fixture (its three-hourly points always put one within 90
  minutes); it is asserted at domain and service level, and the reason is documented in `docs/TESTING.md`.

### Next

Owner review of this slice, then **3.3 community** (brief contract, screen, share text) or the AI decisions
(OD-3.1/3.5/3.6/3.7/3.8/3.10/3.11), which still gate 3.4 onward. `scripts/verify-honesty.ts` remains planned for
3.10.

---

## Session 2026-11-24 — Phase 0

### What was done

1. Verified the working directory (`D:\urban-air-quality-assistant`), confirmed it contained only `ref/`,
   and confirmed **no Git repository exists**. Nothing was initialised, reset or deleted.
2. Confirmed `C:\Users\ASUS\urban-air-quality-assistant` (the legacy app) **does not exist** on this machine
   (searched `C:\Users\ASUS` to depth 4). Only `.claude/projects/C--Users-ASUS-urban-air-quality-assistant`
   (a session log directory) remains. Validated rules were therefore recovered from
   `C:\Users\ASUS\.ai-workspaces\urban-air-quality-assistant\AGENTS.md`, which records the legacy
   constitution: `data_kind` vs `is_demo` (ADR-017), demo-labelling, no-medical-advice, community reports
   unverified, coarse location only. Recorded as risk **R-1**.
3. Set up local-only cache directories under `D:` (`.cache/npm`, `.cache/tmp`, `.cache/playwright`,
   `.cache/next`) and a `.gitignore` that keeps them out of version control. No writes were made outside
   `D:\urban-air-quality-assistant`.
4. Inspected the three supplied reference boards in `ref/` (read-only) and extracted structure, hierarchy,
   colour roles, card treatments, mobile frames and honesty callouts. Sample data in the boards was
   explicitly ignored.
5. Inspected the five reference repositories at their current default branches via the GitHub API and raw
   file reads (`package.json`, README, ADR and schema files). Extract only; no code copied.
6. Ran the SKPowers selection workflow in **read-only mode** (see §Skills audit).
7. Verified current versions and terms, all on 2026-11-24:
   - npm registry: `next@16.4.6`, `react@19.3.1`, `tailwindcss@4.3.5`, `zod@4.6.7`, `@google/genai@3.6.1`,
     `@base-ui/react@1.9.0`, `recharts@3.11.1`, `sonner@2.0.8`, `vaul@1.1.2`, `cmdk@1.1.1`,
     `number-flow@0.6.2`, `motion@14.14.0`, `lucide-react@1.78.0`, `vitest@5.1.1`, `@playwright/test@1.65.1`
   - shadcn/ui changelog: Base UI became the default in July 2026; Radix still supported
   - Google Gemini model page + pricing: `gemini-3-flash-preview` is free-tier, structured outputs supported,
     free-tier prompts may be used to improve products
   - Open-Meteo terms/licence: CC BY 4.0 data, free tier **non-commercial only**, ≤10k calls/day
   - OpenAQ docs: per-location licences, attribution to owner + OpenAQ, 60/min
8. Wrote the 17 Phase 0 documents plus `AGENTS.md` (see §Deliverables).
9. **Re-read all three reference boards at high detail** (a second pass, focused on construction, exact UI
   strings and mobile framing) and reconciled the documents with what the boards actually show. Twelve
   concrete corrections were applied — see `DESIGN.md` §20. The ones that changed behaviour:
   - Mobile has **4 tabs** and the Copilot is a pushed full-height sheet; the earlier 5-tab model was
     dropped (a `sparkles` control in the top bar is the always-available entry).
   - The provenance row has **five** fields including `interval` → `interval` added to `EvidenceValue`
     (`ARCHITECTURE.md` §5, `API.md` §1, `DESIGN.md` §10).
   - Two absence states were introduced: **`Not available`** (no defensible source) vs **`Not modelled`**
     (deliberately not computed, e.g. a fare the user did not enter), with typed `reasonCode`s.
   - Onboarding trimmed to **3 questions + progress dots**; the children flag moved to Indoors as an
     optional question with a stated purpose (`UX_FLOWS.md` F1, `DATABASE.md` §2, `INFORMATION_ARCHITECTURE.md` §1).
   - The notification bell was removed (no notifications exist; a dead control is a fake affordance).
   - The boards' "explanation-of-absence" sentence pattern was adopted as the house pattern for every
     empty/unavailable state (`INFORMATION_ARCHITECTURE.md` §6).
   - "≈45 km" in the boards remains **unverified**: the API returns `"regional model grid"` until a real
     response is inspected (Phase 1, needs O-4).

### Not done (deliberately)

No code, no `package.json`, no dependencies installed, no schema, no migrations, no Git init, no commits, no
deploys, no Gemini calls, no air-quality API calls, no changes to SKPowers or the external workspace.

---

## Skills audit (requested)

**Available in the SKPowers library** (relevant subset, 46 packs present):
`professional-ui-design`, `build-any-app`, `ui-component-sources`, `spec-driven-delivery`,
`architecture-planning`, `architecture-decision-records`, `ai-application-engineering`,
`ai-code-security-gates`, `production-foundations`, `production-readiness-review`, `select-skills`,
`systematic-debugging`, `test-driven-development`, `design-taste-frontend` (taste-skill), `ui-ux-pro-max`,
`pick-ui-library` (emil), `apple-design` (emil), `interface-design`, `fixing-accessibility` (ibelick),
`better-accessibility` (jakubkrehel), `web-quality/accessibility`, `nextjs/*`, `realtime-colors`,
`unslop`, `audit-ai-design-slop` (mengto).

**Selection method.** `python scripts/sync_toolkit.py --suggest "BreatheWise premium GenAI environmental
intelligence product redesign"` was run (read-only) because `--pick` and `--enable` write to
`C:\Users\ASUS\.skpowers\toolkit.config.json`, which this task forbids modifying. The read-only suggestion
returned: always-on `professional-ui-design` + `build-any-app`; UI pick `design-taste-frontend` +
`anti-slop` profile ("redesign" → distinctive, non-generic look); recommended profiles `anti-slop` and
`ux-design`; skills `design-taste-frontend`, `ui-ux-pro-max`.

**Selected (small, coherent group):**
`professional-ui-design` (the quality bar) · `build-any-app` (product workflow) · `design-taste-frontend`
as the **single** visual direction, app-screen chapter · `pick-ui-library` (library decisions) ·
`ui-component-sources` (which component sources are safe) · `ai-application-engineering` ·
`production-foundations` · `spec-driven-delivery` · `architecture-planning` · `production-readiness-review`
(later phase).

**Actually used in Phase 0** (read and applied, not merely listed):

- `professional-ui-design/SKILL.md` + `references/design-system.md` → the structure of `DESIGN.md`, the
  role-token layering, the "colour on data not chrome" and state-completeness rules.
- `design-taste-frontend/SKILL.md` + `references/app-screens.md` → the anti-slop rules that produced
  ADR-005/ADR-006 and the four deliberate deviations from the concept boards (no icon-in-tinted-circle KPIs,
  no waving-hand greeting, no lavender AI, no per-card photography).
- `emil/pick-ui-library/SKILL.md` → Base UI + cmdk + Sonner + Vaul + NumberFlow + Recharts + cva/clsx split
  (ADR-004 and `DESIGN.md` §18).
- `ui-component-sources/SKILL.md` → the rule that any copied component keeps its licence notice and is read
  before adoption (applied as a constraint for Phase 3, no components copied).
- The external workspace `AGENTS.md` → ADR-017 and the honesty rules carried into `docs/SECURITY.md`.

**Not used, on purpose:** `ui-ux-pro-max` and any second taste skill (one design direction only), GSAP/3D
skills (no WebGL in scope), MCP servers (no approval), any paid registry component (Magic UI/Aceternity/
21st.dev paid tiers not investigated further than needed, since none is required).

---

## Decisions made this session

See `docs/ARCHITECTURE_DECISIONS.md` ADR-001 … ADR-018. The four that most affect the product:

1. **ADR-003** `EvidenceValue<T>` as the only number type — honesty becomes a type constraint.
2. **ADR-005** AI surfaces use teal "AI Mist", not lavender (one token away from reversal).
3. **ADR-008** no database in the MVP; browser-only household state.
4. **ADR-014** no invented India-specific emissions factors — the qualitative class is the product answer.

---

## Open questions (need the owner; each has a working default)

| #   | Question                                                                                                                         | Default if unanswered                                  | Blocks                                            |
| --- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------- |
| O-1 | Approve AI Mist (teal) instead of the boards' lavender AI surfaces?                                                              | Ship AI Mist                                           | Nothing; one token                                |
| O-2 | Where is the legacy app? `C:\Users\ASUS\urban-air-quality-assistant` is absent — is there a copy, an archive, or a private repo? | Proceed on the recovered rules; no code recovery       | Nothing in Phase 0; would improve domain fidelity |
| O-3 | Hindi in the MVP demo or Phase 4?                                                                                                | Phase 4, with copy keys from day one                   | Phase 3 copy work only                            |
| O-4 | Is one read-only live Open-Meteo call permitted in Phase 1 to record fixtures and verify the grid resolution string?             | Stay on a placeholder resolution string until approved | Phase 2.2 only                                    |
| O-5 | Who initialises Git and where does the remote point?                                                                             | Agents do not touch Git                                | Phase 1.9                                         |

---

## Risks

| #   | Risk                                                    | Status                                                          |
| --- | ------------------------------------------------------- | --------------------------------------------------------------- |
| R-1 | Legacy app absent at the documented path                | Open — rules recovered from the workspace record                |
| R-2 | Open-Meteo free tier is non-commercial only             | Documented; a commercial pivot requires a new provider decision |
| R-3 | Gemini preview model ids change                         | Allowlist + health endpoint + deterministic fallback            |
| R-4 | "≈45 km" resolution in the concept boards is unverified | Treated as unverified; single `resolution` field to correct it  |
| R-5 | Design drifts toward the template look                  | `DESIGN.md` §19 checklist is a phase gate                       |

---

## Deliverables written

```
D:\urban-air-quality-assistant\
├── AGENTS.md
├── DESIGN.md
├── .gitignore
├── .cache\ (local only, git-ignored)
├── ref\ (owner-supplied reference boards, untouched)
└── docs\
    ├── PROJECT_BRIEF.md
    ├── PRODUCT_VISION.md
    ├── UX_FLOWS.md
    ├── INFORMATION_ARCHITECTURE.md
    ├── ARCHITECTURE.md
    ├── ARCHITECTURE_DECISIONS.md
    ├── DATABASE.md
    ├── API.md
    ├── SECURITY.md
    ├── AI_ARCHITECTURE.md
    ├── AI_EVALUATION.md
    ├── DATA_SOURCES_AND_LICENSING.md
    ├── TESTING.md
    ├── CHALLENGE_ALIGNMENT.md
    ├── IMPLEMENTATION_ROADMAP.md
    └── PROGRESS.md   (this file)
```

---

## Phase 1.1–1.4 — implementation record (2026-11-24)

Owner decisions applied: O-1 AI Mist approved · O-2 build independently (legacy unavailable) · O-3 Hindi in
the MVP · O-4 **no live provider request** · O-5 local Git initialised, no commit.

### Documentation reconciled before coding

| File                             | Change                                                                                                                                                                                     |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `docs/AI_ARCHITECTURE.md`        | default model → `gemini-3.8-flash` (stable), allowlist updated, preview id demoted, Phase 1 "no client" constraint added                                                                   |
| `docs/ARCHITECTURE_DECISIONS.md` | ADR-002 dependency list, ADR-005 accepted, ADR-010 rewritten, **ADR-019** (deferred libraries), **ADR-020** (Hindi in MVP), **ADR-021** (recorded vs synthetic demo data), decisions table |
| `docs/ARCHITECTURE.md`           | dependency table marks cmdk/Vaul/NumberFlow/motion as deferred; `GEMINI_MODEL=gemini-3.8-flash`; `demoProvenance` added to `EvidenceValue`                                                 |
| `docs/API.md`                    | model string, `demoProvenance` field and its semantics                                                                                                                                     |
| `docs/IMPLEMENTATION_ROADMAP.md` | Phase 2.2 no longer assumes a live capture                                                                                                                                                 |
| `docs/TESTING.md`                | coverage scope + thresholds now match what exists                                                                                                                                          |
| `DESIGN.md`                      | Vaul sheet → route-based pushed screen; cmdk/NumberFlow/motion deferred; contrast evidence replaced with measured values                                                                   |

### Installed (exact, pinned, verified against the registry)

Runtime (11): `next 16.4.6`, `react 19.3.1`, `react-dom 19.3.1`, `@base-ui/react 1.9.0`,
`lucide-react 1.78.0`, `sonner 2.0.8`, `zod 4.6.7`, `clsx 2.1.1`, `tailwind-merge 3.7.1`,
`class-variance-authority 0.7.1`, `geist 1.9.2` (OFL font package required by `DESIGN.md` §4 — self-hosted,
no runtime fetch, no third-party font CDN).

Dev (16): `typescript 5.9.3`, `@types/node 22.20.5`, `@types/react 19.3.0`, `@types/react-dom 19.3.0`,
`tailwindcss 4.3.5`, `@tailwindcss/postcss 4.3.5`, `eslint 10.15.0`, `eslint-config-next 16.4.6`,
`eslint-config-prettier 10.1.8`, `prettier 3.10.1`, `vitest 5.1.1`, `@vitest/coverage-v8 5.1.1`,
`@vitejs/plugin-react 6.3.0`, `jsdom 31.0.1`, `@testing-library/react 16.3.3`,
`@testing-library/user-event 14.6.13`, `@testing-library/jest-dom 8.0.0`, `@playwright/test 1.65.1`,
`@axe-core/playwright 4.14.0`.

**Deferred, deliberately not installed:** `cmdk`, `vaul`, `number-flow`, `motion`, `recharts` (no chart
exists yet), `@google/genai` (AI phase). Nothing paid, no template, no premium registry.

TypeScript stays on 5.9.3 rather than the published 7.x: Next 16 and `eslint-config-next` are validated
against 5.x, and a compiler migration is not part of this phase.

### Built

- **Routes (8):** `/` Today, `/indoors`, `/journeys`, `/community`, `/copilot`, `/methodology`, `/settings`,
  `/onboarding`. Only the shell and the primitives are implemented; each feature page states that plainly.
- **Shell:** 4 mobile tabs (<1024) · 76 px icon rail (1024–1279) · 248 px sidebar (≥1280) · top bar with
  coarse area, date, language and an always-visible sparkles entry · `/copilot?scope=` as a pushed,
  full-height route with a back chevron and no tab bar.
- **Tokens:** `src/styles/tokens.css` (every `DESIGN.md` §3 ramp and role token, dark tokens defined but
  inert until Phase 4) + `app/globals.css` (Tailwind 4 `@theme` mapping, typography classes, skip link,
  reduced-motion overrides). Components only ever consume role tokens.
- **Primitives:** `src/components/ui` — button (cva), badge, card, skeleton, Base UI tooltip.
  `src/components/ds` — BasisBadge, DemoBadge, EvidenceBar (source · updated · interval · resolution ·
  confidence), AbsenceNote (typed reason codes), EmptyState, ErrorState, PageHeader, NavIcon.
- **Domain (pure):** `evidence.ts` (present/absent discriminated union, `demoProvenance`), `air-quality.ts`
  (CPCB NAQI bands, no gaps, throws on impossible input).
- **lib:** env contract (zod; rejects a live provider and an off-allowlist model), i18n (typed keys, `Intl`
  formatting, missing-key detector), navigation (4 primary destinations enforced by type), locale cookie.
- **Copy:** `messages/en.json` + `messages/hi.json`, 106 keys each, zero missing keys (unit-tested).
- **Endpoints:** `/api/health` (liveness) and `/api/health/ready` (env validity, provider mode with
  `liveCalls: "disabled"`, AI state, demo provenance).
- **Tests:** 44 unit tests (Vitest) + 19 browser tests × 5 viewport projects = 95 Playwright runs, axe on two
  pages, contrast gate on 15 token pairs, screenshots at all five required sizes.

### Verification output (this machine, this session)

| Gate          | Command                                                                                                  | Result                                                                                            |
| ------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Lint          | `npm run lint` (ESLint 10.15.0, flat config)                                                             | pass, 0 problems; boundary rule proven with a deliberate probe import                             |
| Format        | `npm run format:check` (Prettier 3.10.1)                                                                 | pass                                                                                              |
| Types         | `npm run typecheck` (`tsc --noEmit`, strict + `exactOptionalPropertyTypes` + `noUncheckedIndexedAccess`) | pass                                                                                              |
| Unit          | `npm run test` (Vitest 5.1.1)                                                                            | 44 passed                                                                                         |
| Coverage      | `npm run test:coverage`                                                                                  | 92.4 % lines / 83.3 % branches / 94.3 % functions; domain 100 % lines                             |
| Build         | `npm run build` (Next 16.4.6, Turbopack)                                                                 | pass, 11 routes, no warnings                                                                      |
| Audit         | `npm audit` (prod and full tree)                                                                         | 0 vulnerabilities                                                                                 |
| Browser       | `npm run test:e2e` (Playwright 1.65.1, Chromium)                                                         | 95 passed at 360/390/768/1366/1440                                                                |
| Accessibility | axe (`@axe-core/playwright`, WCAG 2.1 A/AA)                                                              | 0 serious or critical violations on `/` and `/methodology`                                        |
| Screenshots   | `tests/e2e/screenshots.spec.ts`                                                                          | `.cache/screenshots/{today,methodology,copilot}-{360x800,390x844,768x1024,1366x768,1440x900}.png` |

Assertions worth naming, because they encode product rules rather than layout:

- the mobile tab bar contains exactly **4** links and **never** a Copilot link;
- the Copilot route is ≥ the viewport height, has no tab bar, and its back chevron returns to `/`;
- the sidebar is exactly **248 px** and the active item uses an inset ring with `border-left-width: 0`;
- `/methodology` shows "regional model grid" and **no** kilometre figure;
- both absence states render with a reason sentence, not a dash;
- `/api/health/ready` reports `provider.liveCalls: "disabled"` and `ai.configured: false`;
- switching to Hindi sets `<html lang="hi">` and localises the navigation.

### Defects found in the real-browser pass, and fixed

1. Language trigger's `aria-label` ("Language") did not contain its visible text → WCAG 2.5.3 failure. The
   label now includes the language name.
2. Copilot trigger had the same mismatch (`Open Copilot` vs visible `Ask Copilot`) → `aria-label` removed so
   the visible text is the accessible name.
3. Playwright's `127.0.0.1` origin was blocked by the dev server, so **nothing hydrated** and the language
   menu never opened. Fixed with `allowedDevOrigins` (dev only, not a production relaxation).
4. Sidebar tagline truncated mid-word → two-line clamp.
5. Next's dev overlay badge sat on top of the mobile "Today" tab in screenshots → `devIndicators: false`.
6. Inline provenance put the `·` separator at the start of a wrapped line → separators trail their item and
   items no longer wrap internally.
7. Mobile Copilot entry was icon-only → one word ("Copilot") below `sm`, "Ask Copilot" above, per the
   mobile-label rule.
8. The screenshot spec raced two workers against a cold dev server and failed twice on `networkidle`. Fixed
   by making capture serial and waiting on `load`; the suite was then re-run end to end (95/95).

Two more changes were made because the build (not the browser) exposed them: `@import "./tokens.css"` had to
point at `src/styles/tokens.css`, and the import-boundary lint rule banned `@/domain`, which is pure and
isomorphic by design — it now bans `node:fs`/`node:net`/`node:child_process` instead, which is the rule that
actually protects the client bundle.

### Remaining risks

| #   | Risk                                                                                                                                                                                                       | Status                                                                                                                                                                                                                                                                                                 |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| R-1 | Legacy app unavailable at the documented path                                                                                                                                                              | Accepted: independent build; rules reconstructed from the workspace record                                                                                                                                                                                                                             |
| R-2 | Open-Meteo: integration shipped, commercial/promotional licence **not** resolved                                                                                                                           | **Partly resolved (2026-11-27)** — the live Open-Meteo model is implemented and is the default provider in the submission build, with attribution and terms links. **Commercial licensing stays open**, and provider accuracy against any CPCB station is **not validated**; no accuracy claim is made |
| R-3 | Model id retirement                                                                                                                                                                                        | Mitigated: stable default, boot-validated allowlist, active id reported by readiness                                                                                                                                                                                                                   |
| R-4 | Unverified grid resolution                                                                                                                                                                                 | Mitigated: "regional model grid", no km figure, asserted in a browser test                                                                                                                                                                                                                             |
| R-6 | **New:** ESLint 10.15.0 is outside the peer range (`^9`) of the plugins bundled by `eslint-config-next 16.4.6`. Rules were proven to fire with a probe import, but a future plugin release could misbehave | Accepted for this phase; revisit when `eslint-config-next` widens its range, or pin ESLint 9 if a rule silently stops                                                                                                                                                                                  |
| R-7 | **New:** demo data is synthetic, not captured (O-4 forbids capture)                                                                                                                                        | Mitigated: ADR-021, `demoProvenance: "synthetic"`, visible "Sample data" wording, and a rule that says so out loud rather than implying a reading                                                                                                                                                      |
| R-8 | **New:** only Chromium is exercised; no Firefox/Safari binary on this machine                                                                                                                              | Accepted; the target is a Chromium demo, and the CSS uses no engine-specific feature                                                                                                                                                                                                                   |

**Supersession note, dated 2026-11-27.** The phase reports (`docs/PHASE_2_*`, `docs/PHASE_3_*`,
`docs/PHASE_3_10_REPORT.md`, `docs/PHASE_2_1_VISUAL_REPORT.md`) and the dated session entries in this log
state that the build makes "no live Open-Meteo request" and reads fixtures only. Every such statement
describes **the historical phase it was written for** and is kept unchanged as a record; none of them
describes the submission build. They are superseded, for the submission build only, by the Open-Meteo
integration documented in `README.md` §7, `docs/API.md`, `docs/DATA_SOURCES_AND_LICENSING.md` §3 and the
dated note in `docs/ARCHITECTURE_DECISIONS.md` (O-4, 2026-11-27). Two things did **not** change with that
integration and stay open here: commercial licensing of the provider, and independent validation of
provider accuracy against CPCB stations.

### Not done, on purpose

No business features, no charts, no AI calls, no provider calls, no database, no auth, no fixture capture, no
commit, no remote, no push, no deploy. `/api/health/ready` returning `ai.configured: false` is the correct
Phase 1 state, not a gap.

---

## Phase 2.1 — Today: Personalized Clean-Air Dashboard (complete, awaiting approval)

**Status:** complete and verified. Full evidence in `docs/PHASE_2_1_REPORT.md`.

**What shipped.** A walking skeleton that exercises the whole spine — validated fixture → pure view model →
server component → client interaction — plus the API projection of the same numbers.

- `src/contracts/fixture.ts` — strict Zod contract; rejects a live provider id on synthetic data, a kilometre
  resolution, wrong units, duplicate/reversed timestamps, missing limitations, unknown keys.
- `data/fixtures/mumbai-synthetic.json` + `manifest.json` — hand-structured sample (O-4: nothing captured),
  `basis: synthetic`, `62 µg/m³`, six forecast points, four limitation codes.
- `src/domain/today.ts` (view model), `src/domain/plan.ts` (deterministic plan rules),
  `src/domain/forecast.ts` (pure chart geometry, hydration-stable).
- `src/services/air-quality/fixture-source.ts` (server-only loader) and `src/services/today.ts`.
- `app/api/air-quality/route.ts` — `no-store`, strict query, `400` for an unserved area, `503` on fixture
  failure with no fallback number.
- Today: hero (value, unit, band meter, six-band Air Ledger, Sample badge, evidence disclosure), forecast
  chart with table disclosure, three-beat family plan, deterministic briefing preview, four quick-nav tiles,
  and skeleton / unavailable / error states.
- `messages/en.json` + `messages/hi.json` — +91 keys each (285 total), zero missing in either direction.

**Verification**

| Gate       | Result                                                                                 |
| ---------- | -------------------------------------------------------------------------------------- |
| Format     | clean                                                                                  |
| Lint       | 0 problems                                                                             |
| Types      | clean (`exactOptionalPropertyTypes`)                                                   |
| Unit       | **90 passed** (10 files; +33 this phase)                                               |
| Coverage   | **96.0 % lines / 84.2 % branches / 96.2 % functions**; `domain/` 100 % lines           |
| Build      | success, 12 routes incl. `/api/air-quality`                                            |
| Audit      | 0 vulnerabilities (prod and full)                                                      |
| Playwright | **175 passed** at 360/390/768/1366/1440                                                |
| Axe        | 0 serious/critical on `/` at all five viewports                                        |
| Visual     | 5 sizes, EN and HI; horizontal overflow 0 px; no clipped blocks; no tap target < 24 px |

**Defects found by looking, not by testing (13 fixed):** chart occupying 55 % of its card; 5–6 px chart labels
on a phone; a fabricated padded y-axis (`84`, `0`); stranded `·` separators in the hero metadata; "View as
table" rendering as a stray disabled row; an evidence button floating in a whitespace pocket; inconsistent
family-card surfaces and dividers; a mid-block Copilot button in the briefing footer; developer-voice copy
("This destination exists as a placeholder in this build."); an invisible band marker; low-contrast neutral
badges; an 11 px sidebar disclaimer. Each was fixed and re-verified in the browser.

**Risks added**

| #    | Risk                                                                                                                     | Mitigation                                                                                 |
| ---- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| R-9  | The `?state=` development hook could be mistaken for a production state machine                                          | `NODE_ENV` guard, documented in the report, exercised only by tests                        |
| R-10 | One chart is hand-drawn SVG; a second chart would mean either duplicating geometry work or installing Recharts mid-phase | ADR-023: install Recharts when the second real chart appears, and reconsider this one then |

**Not done, on purpose:** no provider adapter, no Gemini client, no household profile, no other feature page,
no schema change, no commit, no push, no deploy.

---

## Session 2026-11-24 — Phase 2.1 Visual Fidelity Pass

**What shipped.** Presentation only: an original 29-file SVG illustration library with a single React wrapper,
and a hierarchy pass on Today. No fixture value, domain rule, threshold, API contract, env var or AI setting was
touched. Full evidence: `docs/PHASE_2_1_VISUAL_REPORT.md`.

- `public/illustrations/` — 29 SVGs, 189 KB, six families (botanical, Mumbai, people, indoor, transport,
  community, AI identity). Every file has `<title>`/`<desc>`, no `<text>`, no filters, no external references.
- `src/components/art/catalog.ts` + `illustration.tsx` — the only way art enters the UI: decorative
  (`alt=""`, `aria-hidden`), catalogue-declared dimensions (CLS 0), lazy by default (ADR-024).
- `TodayMasthead` — date · area eyebrow, time-of-day greeting as the page `h1` (server-resolved), subtitle,
  Mumbai skyline band (bottom strip on phones, right band from `sm`).
- Sidebar foliage, briefing family scene, 3:2 art bands on the four destination cards, route-appropriate art in
  every empty state, `ai-explanation-visual` on the Copilot screen.
- Token change: `--bg-canvas` `ivory-50` → `ivory-100` (paper under white cards); plan cards moved to the
  existing `--forest-50`/`--forest-100` tint; hero and briefing use `--shadow-raised`. No new colours.
- `playwright.config.ts` reads `PLAYWRIGHT_PORT` (default 3100) so the suite can reuse a running dev server.

**Verification**

| Gate       | Result                                                      |
| ---------- | ----------------------------------------------------------- |
| Format     | clean                                                       |
| Lint       | 0 problems                                                  |
| Types      | clean (`exactOptionalPropertyTypes`)                        |
| Unit       | **90 passed** (unchanged)                                   |
| Coverage   | **96.0 % lines / 84.15 % branches / 96.22 % functions**     |
| Build      | success, 12 routes                                          |
| Playwright | **175 passed** at 360/390/768/1366/1440 (`--workers=1`)     |
| Axe        | 0 serious/critical at all five viewports                    |
| Assets     | 29/29 HTTP 200; every in-page illustration decodes          |
| Geometry   | 0 px overflow, EN + HI × 5 viewports; no tap target < 24 px |

**Defects found by looking (17 fixed):** value-label halo cutting the forecast stroke; last label crowding the
card edge; orphaned `· 62 µg/m³` in the briefing; foliage that read as sensor noise; two-strand airflow that
looked like an axis; a crude `city-horizon`; missing roof detail on the skyline; detached leaf stems; a
schematic bicycle; stray roof strokes on bus and metro; smudge curtains; a diagram-only `home-airflow`; a
floating community group; a near-empty `ai-mist`; an ambiguous circle in `ai-explanation-visual`; detached hair
buns on every figure; an empty-looking Copilot thumbnail.

**Flakes recorded:** a cold-Turbopack parallel run hit the 30 s per-test timeout on five routes; reruns passed
and the final run used `--workers=1 --timeout=120000`.

**Risks added**

| #    | Risk                                                                                                | Mitigation                                                    |
| ---- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| R-11 | The illustration library is a product surface; new art must follow the six rules, not stock imagery | Rules recorded in ADR-024 and in the visual report §2         |
| R-12 | `--bg-canvas` changed globally                                                                      | Contrast unit test + axe re-run on all routes that carry text |

**Not done, on purpose:** no data/logic change, no dependency, no Gemini, no provider call, no commit, no push,
no deploy.

---

## Session 2026-11-24 (second) — Phase 2.2

### What was done

1. **Provider port** (`src/services/air-quality/provider.ts`): `AirQualityProvider` returns an
   `ProviderObservation` (value, timestamps, provenance, forecast) or a typed `ProviderFailure`. It carries
   **no freshness field** and declares `networkAccess: false` and a `clockMode`.
2. **Fixture adapter** (`fixture-provider.ts`): reads the validated fixture, refuses an area it does not
   serve, never rewrites `observedAt` for the requested time.
3. **Explicit selection** (`provider-registry.ts`): `AIR_QUALITY_PROVIDER=demo` → fixture provider;
   anything else → `ProviderSelectionError`; the development-only `dev-unavailable` provider is refused when
   `NODE_ENV=production`. No DI container.
4. **Pure freshness policy** (`src/domain/freshness.ts`): the documented `< 2 h / < 6 h` thresholds plus a
   **new `expired ≥ 24 h`** bound (ADR-025 records that the documents did not define one). Half-open
   intervals, age buckets, 5-minute future-skew tolerance, typed `unavailable` reasons, policy version
   `2026-11-24.1`. No `Date.now()` in the domain.
5. **Application service** (`snapshot.ts`): the one place an observation meets a clock; freshness recomputed
   on every call; `getTodayResult()` (in `services/today.ts`) is now the single path used by the page **and**
   the API.
6. **View model is a discriminated union** (`src/domain/today.ts`): `CurrentTodayView` (value, band, ledger,
   forecast, plan, briefing) vs `AbsentTodayView` (no band/forecast/plan at all, plus a `recordedValue`), so an
   expired sample cannot be rendered as current air by accident.
7. **API** (`app/api/air-quality/route.ts`): `meta.freshness`, `meta.clock`, `meta.provider`,
   `usableForCurrentGuidance`; expired → 200 with `concentration.state: "absent"`, `band: null`,
   `forecast: []` and a labelled `recordedSample`; unavailable → 503 problem+json with a typed `reason` and no
   number anywhere. `no-store` on every response. Development-only `?scenario=` (absent from the production
   schema).
8. **UI**: `FreshnessBadge` (five states, existing tokens only), `ScenarioNote` (says where "now" came from),
   an absent-hero branch in `AirQualityHero` (expired), stale/aging notices, freshness rows + the policy line
   in the evidence panel, `TodayUnavailable` extended with a typed reason and provider label, dev-scenario
   chip in the masthead. No new dependency, no redesign, no new illustration.
9. **i18n**: +35 keys per locale → **233 keys each**, EN/HI parity asserted by the existing test.
10. **Tests**: `tests/unit/freshness.test.ts` (20), `tests/unit/snapshot-service.test.ts` (22),
    `tests/e2e/freshness.spec.ts` (15 per viewport pair). `tests/unit/today-view.test.ts` updated for the
    union. Total unit tests 90 → **131**.
11. **Docs**: `API.md` (freshness section, expired/unavailable shapes, `no-store` rationale, cache correction),
    `ARCHITECTURE.md` (provider/service layout as built, cache table corrected), `TESTING.md` (freshness test
    matrix + Phase 2.2 coverage), `CHALLENGE_ALIGNMENT.md` (§Phase 2.2 evidence table, demo script row),
    `ARCHITECTURE_DECISIONS.md` (**ADR-025**), new `docs/PHASE_2_2_REPORT.md`.

### Verification (all executed)

| Command                                            | Result                                                                                  |
| -------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `npx prettier --check .`                           | clean                                                                                   |
| `npx eslint .`                                     | 0 problems                                                                              |
| `npx tsc --noEmit`                                 | clean                                                                                   |
| `npx vitest run`                                   | **131 passed / 12 files**                                                               |
| `npx vitest run --coverage`                        | **96.1 % stmts / 85.1 % branches / 98.3 % funcs / 97.4 % lines** (thresholds unchanged) |
| `npx next build`                                   | success, 12 routes                                                                      |
| `npx playwright test --workers=1 --timeout=120000` | **250 passed** across 360/390/768/1366/1440                                             |
| API probe (five scenarios)                         | fresh 1 h / aging 3 h / stale 8 h / expired 31 h / unavailable 503, all `no-store`      |

**Defects found by looking and fixed**

1. `provider.live: false` in the API body tripped the honesty assertion `/live/` — renamed to `isLive`.
2. `assessFreshness` called `toISOString()` on an invalid effective time and threw — now reports `effectiveAt: ""`.
3. The unavailable copy said "No source is configured" while a source _was_ configured but failing — split into
   `today.unavailable.bodyProvider`.
4. The scenario note repeated the whole policy sentence and orphaned "24 h." on a 390 px phone — the policy
   moved into the evidence panel.

**Flake recorded (not hidden):** one full run failed `opens the evidence panel from the keyboard` on
`tablet-768` (Enter did not flip `aria-expanded` within 15 s immediately after a rebuild). It passed
standalone in 1.3 s and on the next full run; treated as a cold-hydration race in the existing test, not a
Phase 2.2 regression.

**Not done, on purpose:** no live provider call, no Gemini, no dependency, no schema change, no commit, no
push, no deploy.

---

---

## Session 2026-11-24 (third) — Phase 2.3: household profile and rule-based personalisation

**Trigger:** the owner approved all three Phase 2.2 decisions (24 h expiry in ADR-025, `no-store` as a
standing rule, the scenario clock) and asked for Phase 2.3 with a full verification report, then a stop.

### What was done

1. **Two versioned local records** (`src/contracts/household.ts`): `bw.v1.household` (four closed answers) and
   `bw.v1.profile` (area, focus, travel, replacing the Phase 1 numeric-key object). Both Zod `.strict()` with
   `v: 1` and `savedAt`; an unknown field, an unknown version or broken JSON discards the key.
2. **Storage layer** (`src/lib/household-store.ts`): validated reads, quota-safe writes returning
   `{ ok: false, reason }`, private-mode degradation, `clearAllLocalData()` for every `bw.v1.*` key, a cached
   immutable snapshot for `useSyncExternalStore`, and one notification path (listeners + `storage` for tabs).
3. **Provider** (`src/components/providers/household-provider.tsx`): `status | household | profile |
storageAvailable | save | clear`, no storage read during the server render, hydrated flag without
   `setState`-in-effect, and a one-time `data-hydrated` marker for deterministic e2e waits.
4. **Personalisation domain** (`src/domain/household.ts` + `src/domain/plan.ts`): answers become
   `HouseholdSignals` and a `PlanHouseholdContext`; `derivePlan()` gained two rules
   (`protect_sensitive_member_window`, `close_windows_during_peak`) and a `householdReason` code per item.
   Evidence, confidence and limitations are provably unchanged by an answer.
5. **UI**: household strip on Today (empty/ready/loading), "For your household" badge and per-tile
   "Because…" line in the plan, reason line in the briefing, Indoors household card with the no-sensor
   notice and limitation, `/settings#household` with answers + preferences + two-step clear-data, and a
   rewritten six-step onboarding with a documented skip path.
6. **i18n**: +77 keys per locale (310 each), EN/HI parity kept; every new string in both dictionaries,
   including the plan rules and the "Because…" reasons.
7. **Tests**: `tests/unit/household.test.ts` (23), `tests/unit/household-store.test.ts` (11),
   `tests/e2e/household.spec.ts` (11 scenarios × 5 viewports = 55 runs).
8. **Docs**: ADR-026; `DATABASE.md` §1–2; `SECURITY.md` A3/children; `ARCHITECTURE.md` §4; `API.md` (household
   has no endpoint); `TESTING.md` (module matrix, coverage, hydration signal); `UX_FLOWS.md` F1 as built;
   `CHALLENGE_ALIGNMENT.md` Phase 2.3 table; new `docs/PHASE_2_3_REPORT.md`.

### Verification (all executed)

| Command                                                         | Result                                                                                     |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `npx prettier --check .`                                        | clean                                                                                      |
| `npx eslint .`                                                  | 0 problems                                                                                 |
| `npx tsc --noEmit`                                              | clean                                                                                      |
| `npx vitest run`                                                | **165 passed / 14 files**                                                                  |
| `npx vitest run --coverage`                                     | **95.08 % stmts / 86.66 % branches / 96.29 % funcs / 96.7 % lines** (thresholds unchanged) |
| `npx next build`                                                | success, 12 routes                                                                         |
| `npx playwright test --workers=1 --timeout=120000` (dev server) | **305 passed** across 360/390/768/1366/1440, in three groups (130 + 150 + 25)              |
| axe (`/settings#household`, `/indoors`, `/onboarding`)          | 0 serious / 0 critical                                                                     |

**Defects found by looking and fixed**

1. The `none`-exclusive refine rejected every real source (`["incense"]`), making saved households invalid.
2. Two `react-hooks/set-state-in-effect` errors — fixed by `useSyncExternalStore` and `savedAt`-keyed forms,
   not by disabling the rule.
3. The cached snapshot was not invalidated by a write made before any subscriber existed.
4. Two identical "Save changes" buttons in Settings (screen-reader ambiguity) — split into household and
   preferences labels.
5. Indoors bullet lines ran ~850 px wide on desktop — constrained to `62ch`.
6. Onboarding progress bars did not distinguish the current step from completed ones.
7. One e2e test re-seeded storage through `addInitScript`, then "clear my data" appeared broken. Test fixed.
8. A cold-start e2e click on "Clear my data" was lost before hydration; replaced sleeps with the
   `data-hydrated` signal.

**Flake recorded (not hidden):** before the hydration signal and a memory cleanup, three full-suite attempts
failed different cold-start points (a freshness assertion, a settings click, a `page.goto` while the dev server
was compiling) on `laptop-1366` and `mobile-360`; each passed standalone in seconds. Cause was the machine, not
the product: 8 orphaned headless shells and 1.3 GB of free RAM. After clearing them, the same code passed
305/305 in three groups.

**Environment finding (documented, not worked around):** a run against `next start` failed 122/130 state specs
because `?state=`/`?scenario=` are compiled out in production (R-9). The suite must use `next dev`; recorded in
`docs/TESTING.md` §7.

**Not done, on purpose:** no route for household data, no cookie, no AI, no dependency, no schema change, no
commit, no push, no deploy.

---

## Session 2026-11-24 (fourth) — Phase 2.4: 12-hour plan ledger

**Request.** Add user-reported check state ("done" / "not done") to the Today plan, stored per India-local day in
`bw.v1.plan.<YYYY-MM-DD>`, expiring 12 h after it was written; reuse the Phase 2.3 storage architecture; no AI, no
provider call, no dependency, no commit, report everything.

### What was built

1. **Shared storage primitives.** `src/lib/local-store.ts` now owns the `bw.v1.` prefix, JSON read/write,
   availability probe, key listing, clear and the change event. `household-store.ts` was rewritten on top of it
   with no behaviour change (its 11 tests still pass), so there is one way to touch `localStorage`, not two.
2. **Contract.** `src/contracts/plan-ledger.ts` — strict Zod `v: 1`, `date`, `timeZone: 'Asia/Kolkata'`,
   `entries: [{ itemId, status, updatedAt }]`, at most one entry per action, closed status enum, known action IDs.
3. **Domain.** `src/domain/plan-ledger.ts` — pure `indiaDateKey` (built from `Intl.formatToParts`, never a UTC
   slice), 12 h window with a 5-minute backwards tolerance, `currentEntries`, `statusesAt`, `applyCheck`
   (mark / change / reset), `buildLedger` (no empty record). No clock, no storage, no React.
4. **Identity.** `PLAN_ITEM_IDS` + `planItemId()` in `src/domain/plan.ts`: `<period>:<ruleId>` over the five pairs
   the rule engine can produce. Not an index, not a label.
5. **Store.** `src/lib/plan-ledger-store.ts` — per-day read, write with the effective clock as `updatedAt`,
   load-time `pruneLedgers` (expired entries, empty records, other days, foreign prefix untouched), cached
   snapshot per instant, same-tab notification, cross-tab `storage` event.
6. **UI.** `src/features/plan/{use-plan-ledger.ts,plan-check-in.tsx}` — `useSyncExternalStore` snapshot, an
   effect for pruning (a read never writes), 250 ms coalescing of identical rapid clicks, three chips
   (`Done`, `Not done`, `Reset`) with `aria-pressed`, and a `role="status"` `aria-live` line. Wired into
   `plan-timeline.tsx`; the section footer states that a check-in measures nothing.
7. **Clear data.** `clearAllLocalData()` now returns `{ removed, ok }`; Settings shows the count on success and an
   explicit failure line when storage refused — no false success. Plan keys are removed by the same `bw.v1.*`
   sweep; there is still one clear button.
8. **i18n.** +11 keys per locale → **320 keys each**, EN/HI parity verified by the existing test.
9. **Tests.** 58 new unit tests in 4 files (`plan-ledger-contract` 14, `plan-ledger` 15, `plan-ledger-store` 20,
   `plan-ledger-plan` 8, plus one updated household-store test) and a 14-test E2E spec = 70 new runs.

### Verification (actual results)

| Gate          | Command                                                                                        | Result                                                                                                   |
| ------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Format        | `npx prettier --check .`                                                                       | clean                                                                                                    |
| Lint          | `npx eslint .`                                                                                 | 0 errors, 0 warnings                                                                                     |
| Types         | `npx tsc --noEmit` (`exactOptionalPropertyTypes`)                                              | clean                                                                                                    |
| Unit          | `npx vitest run`                                                                               | **223 passed / 18 files** (was 165 / 14)                                                                 |
| Coverage      | `npx vitest run --coverage`                                                                    | **95.14 % stmts / 89.18 % branches / 95.76 % funcs / 96.63 % lines**; thresholds unchanged (85/75/80/85) |
| Build         | `npx next build`                                                                               | success, 12 routes                                                                                       |
| E2E           | `npx playwright test --workers=1 --timeout=120000`                                             | **375 passed** at 360/390/768/1366/1440 (was 305)                                                        |
| Accessibility | axe (`wcag2a/2aa/21a/21aa`) on Today EN 390 + 1440, HI 1440, `/settings#household`, `/indoors` | **0 violations** (0 serious, 0 critical)                                                                 |
| Privacy       | E2E assertion over every request while marking done + reloading                                | no request contains `bw.v1`, a plan key or an action ID                                                  |

### Defects found and fixed (by looking and by testing, not by assuming)

1. **Two notifications per write.** The shared event was both dispatched on `window` and emitted to in-module
   listeners, so every subscriber fired twice (caught by "expected 1 call, got 2"). The DOM event was removed;
   same-tab subscribers are notified directly, other tabs via `storage`.
2. **Cached snapshots were not invalidated before any component subscribed.** Cache invalidation lived inside
   `subscribe()`, so a write during a cold start or a test left a stale snapshot. Both stores now register their
   invalidator at module load.
3. **A corrupt ledger key was never deleted.** `readLocalJson` returns `null` for both "absent" and "unparseable",
   and the ledger treats absent as valid. Added `readLocalRaw` and an explicit parse-error discard.
4. **The Hindi E2E test failed on all five viewports.** Test bug: the cookie was set for `localhost` while
   Playwright's `baseURL` is `127.0.0.1`.
5. **An expiry fixture of mine was actually the previous India day**, so the "expired entry" test wrote to a
   different key. Rewritten to sit inside one day — a reminder that these boundaries are real.
6. **The selected "Not done" chip was visibly weaker than "Done"** (pale `ink-100` fill). Both selected answers are
   now filled at equal weight (`forest-700` / `ink-700`), so the state is not carried by colour intensity alone.
7. **The three check-in rows did not align across desktop tiles** (the pending tile's two-line hint and the
   conditional Reset shifted the row). The evidence + check-in block is now one bottom-anchored group and the
   status line reserves two lines: all three rows align at 1440 and at 768.
8. **Chips were 29 px tall.** Raised to the design system's small control height (33 px rendered), still one row
   at 360 px in English and Hindi.
9. **Settings claimed success when storage was blocked.** "Removed from this browser." was shown even with
   `localStorage` throwing. Now `{ removed, ok }` with a count on success and a truthful failure line.

### Visual QA (every capture looked at, 13 shots in `.cache/shots/`)

All-pending, mixed done/not-done, personalised (morning action swapped to the sensitive-member action, answer
correctly not carried over), expired (all pending, key pruned), other-day (ignored, pruned), Hindi 1440/390,
keyboard focus, click-through at 390, mobile 360/390, and Settings. Checked: chips on one row at
360/390/768/1366/1440, no horizontal overflow, a focus ring on every chip (2 px canvas + 2 px forest), tab order
following the plan, status text wrapping without truncation, and that the dark filled chip reads as a toggle
rather than an achievement badge. The fixed mobile tab bar still appears over content in `fullPage` captures — a
Playwright artifact already documented in Phase 2.3; viewport captures and the layout's reserved padding show no
overlap.

### Correction after owner review — retention vs the day key

The first build pruned on load with two rules at once: expire entries after 12 h **and** delete any record whose
date was not today. They contradict: a 20:00 IST check-in died at midnight (four hours in) while the UI, ADR-027
and `DATABASE.md` all promised twelve. The date key was doing two jobs — deciding which plan an answer belongs to
(correct) and deciding how long it lives (wrong).

`pruneLedgers` now applies the 12 h window to every `bw.v1.plan.*` record regardless of its date: expired entries
go individually, a record goes when its last entry expires, malformed/unsupported/mis-dated records still go at
once. Reading is unchanged and still scoped to the current India-local date, so a retained previous-day record is
never applied. Same storage layer, same schema, same UI, same clear-data sweep.

- `src/lib/plan-ledger-store.ts` — date comparison removed from pruning; `sameEntries` helper; `valid` flag used to
  report contract-discarded records.
- `tests/unit/plan-ledger-retention.test.ts` — 9 new tests pinning the brief's exact boundary (20:00 IST retained
  at 07:00 IST next day, removed at 08:00 IST), independent expiry of several entries, no leak into the new day,
  clear-data, foreign keys, scenario-clock determinism, notification only on a real change.
- `tests/unit/plan-ledger-store.test.ts` — one test rewritten: a previous day's live entry is kept, not pruned.
- `tests/e2e/plan-ledger.spec.ts` — the date-isolation scenario split into "kept while live, never applied" and
  "removed once its own 12 h have closed"; 15 scenarios × 5 viewports.
- ADR-027 §2/§3/§6, `DATABASE.md` §2.1/§6, `ARCHITECTURE.md` §4, `src/domain/plan.ts` — the rule is now stated
  once, in one direction. **A change to what an action means or to when it is eligible requires a new `ruleId`;
  a copy or translation change must never reset a check-in.**

Re-verified after the fix: Prettier clean, ESLint 0, `tsc` clean, **232 unit tests / 19 files**, coverage
**95.37 / 89.83 / 96.66 / 96.63** (thresholds unchanged), `next build` 12 routes, Playwright
`plan-ledger.spec.ts` **75 passed**, axe 0 violations, privacy probe clean, visual check unchanged (storage-only).

### Not done, on purpose

No AI, no provider call, no dependency, no schema change, no route, no cookie, no server storage, no second clear
button, no progress/score/savings metric, no commit, no push, no deploy. The dev server stayed on port 3201.

---

---

## Session — Phase 3 planning (documentation only)

**What was done**

1. Read `AGENTS.md`, all 17 `docs/` files, `DESIGN.md`, and the implementation for Today, Indoors, Journeys,
   Community and Copilot, then reconciled the roadmap against the repository as it actually is (12 routes,
   232 unit tests / 19 files, 380 Playwright runs, 320 i18n keys per locale, 11 runtime dependencies, no
   `@google/genai`, no `scripts/`, no `tests/ai/`, no `data/reference/`, no `src/prompts/`).
2. Wrote `docs/PHASE_3_PLAN.md`: ten dependency-ordered slices, each with user-visible outcome, reused code,
   files/layers, prerequisites, acceptance criteria, tests + visual QA, privacy implications, risks and a
   completion gate; plus a dependency graph, a risk register addition (R-22…R-37), the verification bar, the
   exclusions, and the exact first implementation slice.
3. Recorded **16 conflicts** rather than resolving them silently. The two that matter most:
   - **C-6 / OD-3.6** — `AI_EVALUATION.md`'s default recorded mode needs outputs captured from a live call, and
     live calls are currently forbidden. Every AI quality gate therefore has to be reported as **not measured**
     until the owner approves one capture run. Claiming otherwise would be the exact fabrication this project
     refuses.
   - **C-2 / OD-3.2** — `API.md` designs `POST /api/indoor/*` around household enums, while ADR-026 and
     `SECURITY.md` say household data never leaves the device outside an approved AI request. The plan proposes
     a pure client computation and no indoor endpoint.
4. Added a pointer and a row-by-row mapping to `docs/IMPLEMENTATION_ROADMAP.md` Phase 3 (the Phase 0 table was
   stale: its row 3.1 shipped in Phase 2.3).

**What was not done (deliberately):** no code, no test, no dependency, no env change, no route, no prompt file,
no Gemini or provider call, no commit, no push, no deploy. The dev server stayed on `localhost:3201`.

**Approvals requested:** OD-3.1 (`@google/genai@3.6.1`, AI off by default), OD-3.2/3.3/3.4/3.9 (client-side
indoor compute, session-only room size, one mode enum, additive `formula` field), OD-3.5 (two consent switches,
both off), OD-3.6 (how AI quality can be measured at all), OD-3.7/3.8/3.10/3.11 (briefing JSON, Hindi subset,
25 adversarial cases, no fifth workflow).

**Verdict:** planning complete and ready for review. Phase 3 was not started; the first slice (3.1-a: indoor
reference data, contracts, tier ordering, tests) begins only after OD-3.2, OD-3.3 and OD-3.9 are answered.

## Session 2026-11-24 — Phase 3.1-a: indoor data, contracts, domain

**What was done**

1. **Reference data.** `data/reference/indoor-actions.json` (schema v1, 11 actions): 6 free, 3 low-cost,
   2 equipment. Each action carries a stable id, a tier, two translation keys, an effort, an optional duration
   (only the 15-minute airing action), a priority, one citation (`source`: publisher, title, https URL,
   retrieval date), a `basis` sentence that states what the source supports **and where the app generalises**,
   and a `verifiedAt` date. Sources used: EPA _Improving Indoor Air Quality_, EPA _Sources of Indoor
   Particulate Matter_, EPA _Guide to Air Cleaners in the Home_ (also cited for sizing), WHO household air
   pollution fact sheet. The `conventions` block records that tiers are prioritisation not measurement, that
   minutes are instructions not clearance times, and that air fresheners, scented candles, ozone generators
   and plants-as-air-cleaners are excluded on purpose.
2. **Contracts.** `src/contracts/indoor.ts`: strict Zod for the room (0.5–20 m), the household input
   (`none` exclusive, no duplicates, closed enums), the plan (closed action-id vocabulary, tiers, notice codes,
   a count), the sizing input and the sizing result (discriminated `available`/`unavailable`), and the reference
   file itself. `SIZING_FORMULA` holds the expression and both units as one constant.
3. **Domain.** `src/domain/indoor.ts`: `buildIndoorPlan` (tier → priority → id ordering, fact-based
   applicability, one documented promotion per tier, explanation overrides), `sizePurifier`
   (`CADR = volume × ACH`, 2 dp rounding, typed absences, no default room), `clampAch` (1–12, non-finite → the
   documented 4.9). Pure: no clock, no storage, no DOM, no network, no model.
4. **Evidence.** `EvidenceValue.present` gained an optional `formula` field (ADR-028 §7). Legacy objects stay
   valid; `kind` still decides measured/modelled/estimated.
5. **Copy.** 26 new keys per locale (11 actions × title+why, 4 explanation overrides) → **346 keys** in
   `messages/en.json` and `messages/hi.json`, parity enforced by the existing `findMissingKeys()` test.
6. **Tests.** 72 new cases in `tests/unit/indoor-{plan,sizing,contract}.test.ts`, including a sweep of all 90
   form-reachable household shapes (3 exhaust × 2 purifier × 5 source sets × 3 sensitivity answers).
7. **Docs.** ADR-028 (new); `DATABASE.md` §2 (no room key, and why); `DATA_SOURCES_AND_LICENSING.md` §7
   (corrected filename, the shipped action list, the deliberate exclusions); `ARCHITECTURE.md` §4 as-built
   table + §5 `formula`; `TESTING.md` (three new rows, Phase 3.1-a coverage); `PHASE_3_PLAN.md` (3.1-a marked
   done; ADR-023 and the ADR-026 departures marked **accepted**, not open).

**Verification (actual output)**

| Command                                      | Result                                                                                                                                                       |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npx prettier --check .`                     | clean (9 files were reformatted and re-checked)                                                                                                              |
| `npx eslint .`                               | 0 errors, 0 warnings                                                                                                                                         |
| `npx tsc --noEmit`                           | clean                                                                                                                                                        |
| `npx vitest run tests/unit/indoor-*.test.ts` | **72 passed** (23 plan, 19 sizing, 30 contract)                                                                                                              |
| `npx vitest run`                             | **304 passed / 22 files**                                                                                                                                    |
| `npx vitest run --coverage`                  | **95.83 % stmts / 90.65 % branches / 97.16 % funcs / 97.11 % lines** — thresholds unchanged (85/75/80/85), `domain/indoor.ts` 100 % lines / 94.82 % branches |

**Not done (deliberately):** no `/indoors` UI, no API route, no `@google/genai`, no provider or model call, no
new dependency, no storage key, no commit, push, tag or deploy, no change to Journeys, Community or Copilot.
The dev server stayed on `http://localhost:3201`.

**One design correction made during the slice:** the first implementation ordered _equipment_ purely by the
data `priority`, which put "buy a purifier" above "fit an exhaust" in a home that has **no** exhaust. The
promotion rule was generalised (`promotedIdFor`) so the fact decides the row order inside its own tier: a
missing exhaust promotes the fitted-exhaust action to the top of _equipment_, and a sensitive member promotes
the sleeper row to the top of _free_. Both are covered by tests.

**Verdict:** Slice 3.1-a complete and verified, stopping for review before 3.1-b.

## Session 2026-11-24 — Slice 3.1-a correction after owner review

The owner reviewed 3.1-a and rejected six things. All six are fixed in place; no UI, route, dependency, API,
AI call, provider call, storage key or git operation was added. Report: `docs/PHASE_3_1A_CORRECTIONS.md`.

1. **Applicability was too convenient.** `free/exhaust-every-cook` fired in homes with no exhaust, and
   `low-cost/hvac-filter` was shown to everyone. Applicability is now fact-gated per action: cook-time and
   grille actions require a kitchen exhaust; `equipment/outdoor-vented-exhaust` requires that none exists;
   the filter action requires a **session-only** `hvac` answer (`yes`/`no`/`not-sure`, missing = unknown) that is
   never persisted or sent; purifier purchase/maintenance still split on ownership; burning actions still
   require a burning source. Promotion (`promotedIdFor`) runs only over rows that already passed applicability,
   so it cannot surface an action the facts do not support. `sensitiveMember` is still absent from
   `isApplicable`, and the set-invariance test now sweeps 270 shapes.
2. **Sizing policy was contradictory.** The input schema rejected ACH outside 1–12, which made `clampAch` dead
   code and turned a clampable value into a validation error. ACH is now owned by `clampAch` alone: finite < 1
   → 1, finite > 12 → 12, missing → 4.9, non-finite → 4.9, `achClamped` true only when a real request changed.
   `sizePurifier` validates the room **first**, so an unusable ACH can never be reported as
   `missing: "room-dimensions"`. Tested at 0, 0.5, 1, 4.9, 12, 15, NaN, ±Infinity plus missing/partial/zero/
   over-limit/non-finite rooms and a null argument.
3. **Citations were wrong or overstated.** `sizingSource` now names the publication its URL actually serves
   (_Guide to Air Cleaners in the Home_, 2nd edition). The 4.9 base is documented as **this app's rounded
   derivation** of EPA's minimum-CADR-by-room-area table at an 8-ft ceiling (0.65 × 60 ÷ 8 = 4.875), not an EPA
   or AHAM target. Grille cleaning and the HVAC filter now cite EPA's _Strategies for Improving Indoor Air
   Quality While Cooking_ (a fifth source id). The vented-exhaust action carries the professional-installation
   and combustion-backdrafting caveat. The indoor-burning action asks for less burning rather than a move
   outdoors and stays separate from the smoking advice. The airing action is conditional on outdoor air and
   weather and no longer promises a "cleanest hour". The sensitive-sleeper explanation is a general precaution,
   not a medical conclusion.
4. **Two ids said things the app cannot deliver.** `free/burn-outside` → `free/reduce-indoor-burning`,
   `free/air-out-cleanest-window` → `free/air-out-when-cleaner`, with the copy rewritten to match.
5. **Contract gaps.** Added: id prefix must equal its tier; no duplicate action id inside a plan or the
   reference file; unique and ordered tier groups; each action in a group of its own tier; `actionCount` equals
   the rows returned; source URLs must be `https`; reference dates must not postdate `updatedAt` or the present.
6. **Future-dated metadata.** `updatedAt`, every `retrievedAt` and every `verifiedAt` now carry **2026-11-24**,
   the day the citations were actually checked. Doc dates that claimed 2026-11-25 were corrected to match.

**Verification (actual output, this correction)**

| Command                                      | Result                                                                                                                                         |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `npx prettier --check .`                     | clean                                                                                                                                          |
| `npx eslint .`                               | 0 errors, 0 warnings                                                                                                                           |
| `npx tsc --noEmit`                           | clean                                                                                                                                          |
| `npx vitest run tests/unit/indoor-*.test.ts` | **100 passed** (33 plan, 25 sizing, 42 contract)                                                                                               |
| `npx vitest run`                             | **332 passed / 22 files**                                                                                                                      |
| `npx vitest run --coverage`                  | **95.85 % stmts / 90.98 % branches / 97.16 % funcs / 97.13 % lines** — thresholds unchanged, `domain/indoor.ts` 100 % lines / 96.66 % branches |
| `npx next build`                             | success, 12 routes, no indoor route                                                                                                            |

**Action sets inspected after the change** (`npx tsx .cache/indoor-scenarios.ts`): flat with no exhaust → no cook
or grille action, fitted-exhaust suggestion first in _equipment_ with its explanation, 7 rows; flat with an
exhaust and a ducted system → cook + grille + filter, no fitted-exhaust suggestion, 9 rows; exhaust + purifier +
ducted → maintenance row replaces the purchase row, 9 rows; no exhaust + wood + incense + sensitive member → the
sleeper row promoted to the top of _free_, the solid-fuel explanation on the burning row, 7 rows; burns nothing →
both burning rows gone, 6 rows.

**Verdict:** corrections complete and verified, stopping again for owner review before 3.1-b.

---

## Session 2026-11-24 — Phase 3 · Slice 3.1-b (`/indoors` screen)

### What was done

1. **Replaced the `/indoors` placeholder** with `app/(app)/indoors/page.tsx` → `IndoorsScreen`, and deleted
   `household-indoor-note.tsx`, whose four caveats moved next to the things they qualify.
2. **Built the screen from the approved engine, not from copies of its rules** (`src/features/indoors/`):
   notice → household context → session-only HVAC question → plan → sizing. The screen maps over
   `buildIndoorPlan(...)` groups and renders `planActionIds(plan)` in order; it never decides eligibility,
   ordering or promotion. `householdToIndoorInput` is a pure, tested mapping.
3. **Kept the HVAC answer and the room dimensions in component state only.** No storage key, no cookie, no
   request field. Two browser tests prove it: the answer leaves `localStorage` untouched and is gone after a
   reload; the request log collected across HVAC, sizing and clearing is empty.
4. **Made the limitation notice unmissable and non-dismissible** — the first element on the page, no close
   affordance, still visible after the question is answered.
5. **Sizing built on `sizePurifier()` alone**: three session-only dimensions (0.5–20 m), ACH 4.9 by default,
   clamped 1–12 with a visible "Sized at N" note, formula, citation, four limitations, "check the device's rated
   CADR", no product recommendation, typed unavailable state instead of `NaN`.
6. **Extended the source of truth, not a copy of it**: `INDOOR_SOURCE_LIBRARY` is derived in
   `src/domain/indoor.ts` from the same reference file that cites the actions, so a citation cannot drift
   between engine and UI. `formatWithUnit` gained an optional precision argument (default unchanged) for the
   2-dp CADR.
7. **i18n:** +73 `indoors.*` keys in each dictionary, −6 obsolete ones. **416 keys each, parity exact.**
8. **Tests:** `tests/unit/indoor-screen.test.tsx` (23) and `tests/e2e/indoors.spec.ts` (26 × 5 viewports = 130
   runs) cover the enumerated cases: empty state, prefilled household, HVAC yes/no/not-sure, not persisted, not
   transmitted, action ids/order/tiers/count equal to the domain, sensitive-member set-invariance, purifier
   ownership, no-exhaust, burning source, no indoor concentration or misleading sensor wording, sizing
   unavailable → valid, clamping, session-only dimensions, EN/HI, keyboard-only, clear-data, no horizontal
   overflow at 360/390/768/1366/1440, axe zero serious/critical at 390 and 1440 in both languages.
9. **Two legacy tests repointed** at the real screen (`household.spec.ts`), and one pre-existing dev-mode flake
   in `today.spec.ts` scoped to `:visible` (`?state=` nodes can briefly duplicate after a fast refresh).
10. **Visual QA** with `.cache/indoorsshot.cjs` at 11 viewport/state/language combinations; five defects found and
    fixed: the "1 steps" plural, a dangling em dash under the 15-minute step, the sizing source printed twice,
    native number spinners on the dimension fields, and a duplicate accessible name shared by the ACH field and
    its slider.

### Verification (actual output, this session)

| Command                                            | Result                                                                                                                                         |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `npx prettier --check .`                           | clean                                                                                                                                          |
| `npx eslint .`                                     | 0 errors, 0 warnings                                                                                                                           |
| `npx tsc --noEmit`                                 | clean                                                                                                                                          |
| `npx vitest run tests/unit/indoor-screen.test.tsx` | **23 passed**                                                                                                                                  |
| `npx vitest run`                                   | **355 passed / 23 files** (was 332 / 22)                                                                                                       |
| `npx vitest run --coverage`                        | **95.87 % stmts / 91.29 % branches / 97.18 % funcs / 97.14 % lines** — thresholds unchanged; `domain/indoor.ts` 100 % lines / 96.66 % branches |
| `npx next build`                                   | success, **12 routes**, `/indoors` dynamic                                                                                                     |
| `npx playwright test tests/e2e/indoors.spec.ts`    | **130 passed**                                                                                                                                 |
| `npx playwright test` (full suite)                 | **510 passed**, 0 failed (five viewports, 9.1 m)                                                                                               |
| Dependencies                                       | 11 runtime / 19 dev, unchanged; `@google/genai` not installed                                                                                  |
| Git                                                | 0 commits, no push/tag/deploy                                                                                                                  |

### States inspected

Empty (no household answers) · prefilled household with the plan and the three tiers · HVAC "Yes" (filter row
appears) · "No" and "Not sure" (row absent) · purifier household (maintenance replaces purchase) · no-exhaust
household (no cook or grille row, vented-exhaust suggestion first in equipment) · burning-source household
(sleeper row promoted, solid-fuel explanation) · sizing unavailable · sizing available at 4×3×2.8 (164.64 m³/h) ·
clamped at 15 → 12 and 0.5 → 1 · Hindi desktop and mobile. Every capture reported `overflow=0` and no console
errors.

**Verdict:** Slice 3.1-b built and verified, stopping for owner review before 3.2.

---

## Session 2026-11-24 — Phase 3 · Slice 3.2-a corrections (owner review round 2)

### What changed

1. **Departure timestamp.** `departureAt` accepts any ISO 8601 instant with an explicit offset (`Z`, `+05:30`,
   `-08:00`); date-only and offset-free strings are rejected. New pure `indiaDepartureIso(date, time)` encodes an
   India-local choice as `+05:30` (no DST in India, so the fixed offset is exact). Display stays Asia/Kolkata:
   one test proves `Z`, `+05:30` and `-08:00` spellings of one instant render identically. No picker UI in this
   slice; 3.2-b will use the helper.
2. **Coverage and the anchor limit.** Coverage remains the inclusive first-to-last published span. New
   `MAX_ANCHOR_DISTANCE_MINUTES = 90`: exactly 90 is valid, 91 produces the new typed absence `forecast_gap` on
   a sparse series; `minutesFromDeparture` is bounded 0–90; `ANCHOR_SELECTION_RULE` now forbids interpolation
   **and extrapolation**. A single-point series with a later departure is `outside_forecast_coverage`, tested.
3. **Meter ceiling is display-only.** `METER_CEILING_UG_M3 = 500` stays a display endpoint. The concentration is
   never clamped (an 820 µg/m³ fixture stays 820 and Severe); only the marker clips. `meterIsCapped` →
   `TodayView.meterCapped` → `AirLedger capped` renders an accessible note (`today.hero.meterCapped`) and
   `data-meter-capped`. The caption no longer implies the band is official; it says the cited ranges are 24-hour
   averages.
4. **One basis, and `ordinal`.** New `src/contracts/air-quality.ts` owns `CONCENTRATION_BAND_BASIS`,
   `BAND_AVERAGING_LIMITATION`, `BAND_AVERAGING_DISCLOSURE`, the averaging-period labels and `BandOrdinal`. The
   fixture contract and the domain import it, so the string exists once. `BandDefinition.band` →
   `.ordinal`, API `band.index` → `band.ordinal`, journey `exposure.band` → `bandOrdinal`, `BandMeter`/`AirLedger`
   props take `ordinal`; tests and docs renamed.
5. **Averaging qualification.** New limitation code `cpcb_24h_reference_3h_forecast` on the fixture, the API
   concentration evidence and every journey exposure, with EN/HI copy. API `band` gains `indicative: true` and
   `averaging: { reference: "24-hour", forecast: "three-hourly", limitationCode }`; journey exposure gains
   `bandIndicative: true`. The ledger renders the full disclosure as visible text. Published thresholds unchanged;
   the source `interval` stays a separate field.
6. **Docs.** ADR-029 amended (new §§1 and 1a, 90-minute rule, rename, rejections); `DATA_SOURCES_AND_LICENSING.md`
   §4; `API.md`; `ARCHITECTURE.md`; `INFORMATION_ARCHITECTURE.md`; `AI_ARCHITECTURE.md`; `TESTING.md`;
   `CHALLENGE_ALIGNMENT.md`; `PHASE_3_PLAN.md` (R-43/R-44); `PHASE_3_2A_CORRECTIONS.md` round 2;
   `PHASE_3_2A_REPORT.md` header and assumptions. No ADR-030 was needed.

### Verification (actual output, this session)

| Command                                            | Result                                                                                                                                                                          |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npx prettier --check src app tests messages data` | clean                                                                                                                                                                           |
| `npx eslint .`                                     | 0 errors, 0 warnings                                                                                                                                                            |
| `npx tsc --noEmit`                                 | clean                                                                                                                                                                           |
| `npx vitest run`                                   | **469 passed / 27 files**                                                                                                                                                       |
| `npx vitest run --coverage`                        | **96.26 % stmts / 91.40 % branches / 97.50 % funcs / 97.62 % lines** — thresholds unchanged (85/75/80/85)                                                                       |
| `npx next build`                                   | success, **12 routes**                                                                                                                                                          |
| E2E `today` + `freshness`                          | **155 passed** (5 viewports)                                                                                                                                                    |
| E2E `indoors` + `household` + `shell`              | **255 passed** (5 viewports)                                                                                                                                                    |
| E2E `plan-ledger`                                  | **75 passed** (5 viewports)                                                                                                                                                     |
| Visual check                                       | `.cache/band/today-band-{desktop,mobile}.png`: "62 µg/m³ · Moderate", marker in the third of six segments, caption + indicative disclosure visible, no cap note, no AQI wording |
| Dependencies / Git                                 | 11 runtime / 19 dev unchanged, no `@google/genai`; 0 commits, nothing pushed                                                                                                    |

**One flake fixed, not retried:** `freshness.spec.ts`'s `scenario-note` assertion was ambiguous under dev fast
refresh; it now filters to visible nodes and asserts exactly one.

**Verdict:** round-2 corrections complete and verified; still stopped for owner review before 3.2-b.

---

## Session 2026-11-24 — Phase 3 · Slice 3.2-a corrections (owner review round 1)

### What was corrected

1. **P0 — classification (correction A).** Audit result: the fixture value is a PM2.5 concentration in µg/m³
   (62), but `classifyBand` applied the 0–500 NAQI **sub-index** cut-offs, so 62 µg/m³ was labelled
   "Satisfactory" instead of "Moderate". `classifyConcentration(pollutant, value)` now classifies with the CPCB
   PM2.5 concentration rows (0–30 / 31–60 / 61–90 / 91–120 / 121–250 / above 250). The index table
   (`classifyBand`, `BANDS`, `BAND_THRESHOLDS`) was **deleted**, not deprecated. The fixture contract, the
   fixture data and the API now carry `bandBasis: "CPCB PM2.5 concentration category"`; Today's view carries the
   `pollutant` and the basis; the hero caption and the ledger label no longer mention an index. Every consumer was
   audited: Today view, forecast chart, plan timeline, API route and journey engine all pass the pollutant to the
   one function. A cross-surface test asserts the journey engine and the Today view classify every forecast point
   identically. Fractional rule documented and tested: above a published bound is the next band (30 Good,
   30.5 Satisfactory, 250 Very Poor, 250.5 Severe).
2. **P0 — anchor (correction B).** `startHour` is replaced by `departureAt`, an ISO 8601 instant with an explicit
   offset. Selection is by absolute instant difference; a tie goes to the earlier timestamp; a departure outside
   the published coverage is a typed `outside_forecast_coverage` absence; `forecastCoverage`/`isWithinCoverage`
   validate both edges inclusively; the anchor's own timestamp plus its India-local `localDate`/`localTime` are
   returned for the eventual UI; three-hourly resolution survives as a limitation code; nothing is interpolated.
3. **P1 — exposure stays journey-level (correction C).** `exposure` moved out of the per-mode rows and is emitted
   once; pairwise exposure stays `not-comparable`; one user-provided duration with
   `mode_duration_unavailable` stating that mode durations do not exist.
4. **P1 — no aggregate fare (correction D).** `totalEnteredCostInr` and `sumUserCost()` removed. Entered fares,
   `not-modelled`, and pairwise differences remain; ₹10,000 per mode is documented as a typo guard only.
5. **Approved decisions untouched (correction E):** seven modes, all emissions unavailable, no score/winner,
   user-only cost, no household data on the server, no AI/provider call.
6. **Tests and docs (correction F):** four journey test files rewritten, `air-quality.test.ts` rewritten,
   `today-view.test.ts` updated, `tests/e2e/today.spec.ts` expectations updated (Moderate / `मध्यम`, `data-band`
   3, new API basis). ADR-029 rewritten; `DATA_SOURCES_AND_LICENSING.md`, `ARCHITECTURE.md`, `API.md`,
   `TESTING.md`, `PHASE_3_PLAN.md`, `CHALLENGE_ALIGNMENT.md`, `INFORMATION_ARCHITECTURE.md`,
   `AI_ARCHITECTURE.md` and the historical `PHASE_2_1_REPORT.md` note updated; new
   `docs/PHASE_3_2A_CORRECTIONS.md`; `docs/PHASE_3_2A_REPORT.md` marked superseded in part.

### Verification (actual output, this session)

| Command                                                                                                    | Result                                                                                                               |
| ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `npx prettier --check .`                                                                                   | clean                                                                                                                |
| `npx eslint .`                                                                                             | 0 errors, 0 warnings                                                                                                 |
| `npx tsc --noEmit`                                                                                         | clean                                                                                                                |
| `npx vitest run tests/unit/journey-*.test.ts tests/unit/air-quality.test.ts tests/unit/today-view.test.ts` | **130 passed**                                                                                                       |
| `npx vitest run`                                                                                           | **459 passed / 27 files**                                                                                            |
| `npx vitest run --coverage`                                                                                | **96.23 % stmts / 91.32 % branches / 97.46 % funcs / 97.61 % lines** — thresholds unchanged                          |
| `npx next build`                                                                                           | success, **12 routes**                                                                                               |
| E2E `today` + `freshness`                                                                                  | **155 passed** (5 viewports)                                                                                         |
| E2E `indoors` + `household`                                                                                | **185 passed** (5 viewports)                                                                                         |
| Visual check                                                                                               | `.cache/band/today-band-{desktop,mobile}.png`: 62 µg/m³ → Moderate, marker in the third of six bands, no AQI wording |
| Dependencies / Git                                                                                         | 11 runtime / 19 dev unchanged, no `@google/genai`; 0 commits                                                         |

**Verdict:** corrections A–F complete and verified; stopped for owner review before 3.2-b. Dev server running on
`http://localhost:3201`.

---

## Session 2026-11-24 — Phase 3 · Slice 3.2-a (journey contracts and domain)

### What was done

1. **One canonical mode vocabulary** (`src/contracts/journey.ts`): seven modes (`walk`, `cycle`, `two-wheeler`,
   `bus`, `train`, `metro`, `car`), replacing the draft's two lists. Household travel answers preselect through
   an explicit 1:1 `PRESELECTED_MODE` table — `train` stays the suburban local train and is never read as
   `metro`, and no ambiguous preference is mapped to a different mode.
2. **Three dimensions, never merged.** `journeyCompareOutputSchema` is `.strict()` and carries
   `modes[].{exposure, emissions, cost}` plus `pairs[]`, `totalEnteredCostInr`, `exposureScope: "journey"`,
   `formula` and `limitationCodes`. There is no score, rating, winner, recommendation or composite field, so a
   later edit cannot add one without failing a test.
3. **Exposure from the nearest published anchor** (`nearestAnchor`, ADR-029): circular distance over the
   24-hour Asia/Kolkata clock, exact tie → earlier hour of the day, repeated hour → earlier timestamp, and
   **no interpolation**. The value is the existing CPCB band of that single point plus the journey's minutes;
   the result is `scope: "journey"` because a regional forecast cannot produce a per-mode or per-route reading.
4. **Typed absences with distinct reasons:** `insufficient_input` (no duration, checked first because it is the
   reader's own fact), `source_unavailable` (no snapshot or a failed provider), `observation_expired`,
   `no_observation`. A `stale` snapshot is still used.
5. **Emissions are unavailable for all seven modes** — `{ unavailable, no_verified_factor }`, no class, no kg,
   no qualitative ranking, and no implied zero for walking or cycling. This is the owner amendment to the plan's
   four-class design and is recorded as such.
6. **Cost is user-provided only:** `not-modeled` is a distinct state from `0`; fares are INR, bounded 0–10,000,
   rejected rather than clamped when invalid, preserved exactly, and never inferred from distance or from another
   mode. Only the displayed total is rounded.
7. **A pure engine** (`src/domain/journey.ts`): no clock, no network, no storage, no AI. Freshness arrives as an
   input, so the expired branch is a unit-testable value. Identical input and forecast produce byte-identical
   output, and the forecast point order does not matter.
8. **93 unit tests in four files** (`journey-exposure` 33, `journey-emissions` 15, `journey-compare` 31,
   `journey-contract` 20) covering every CPCB boundary, both tie-break rules, no-interpolation by value,
   duration arithmetic, the four absences, all seven modes, no emissions number, cost absent/retained/rejected,
   2–4 unique modes, start-hour validation, determinism, and the absence of any score field.
9. **Docs:** ADR-029 (new), `ARCHITECTURE.md` as-built block, `API.md` contract clarification (no route built),
   `DATA_SOURCES_AND_LICENSING.md` §8, `TESTING.md` rows + coverage, `PHASE_3_PLAN.md` 3.2-a marked done with the
   owner amendments and risks R-38–R-40, and `docs/PHASE_3_2A_REPORT.md`.

### Verification (actual output, this session)

| Command                                       | Result                                                                                                                                          |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `npx prettier --check .`                      | clean                                                                                                                                           |
| `npx eslint .`                                | 0 errors, 0 warnings                                                                                                                            |
| `npx tsc --noEmit`                            | clean                                                                                                                                           |
| `npx vitest run tests/unit/journey-*.test.ts` | **93 passed**                                                                                                                                   |
| `npx vitest run`                              | **448 passed / 27 files** (was 355 / 23)                                                                                                        |
| `npx vitest run --coverage`                   | **96.24 % stmts / 91.89 % branches / 97.41 % funcs / 97.51 % lines** — thresholds unchanged; `domain/journey.ts` 100 % lines / 97.43 % branches |
| Dependencies                                  | 11 runtime / 19 dev, unchanged; no `@google/genai`                                                                                              |
| Route / page / build                          | unchanged — no route, no page, no storage key; no dependency installed                                                                          |
| Git                                           | 0 commits, no push/tag/deploy                                                                                                                   |

**Dev server:** not started by this slice (it was stopped on request at the end of 3.1-b). The engine needs no
server; `localhost:3201` remains available for the owner to start when reviewing.

**Verdict:** Slice 3.2-a built and verified, stopping for owner review before 3.2-b.

---

## Next session (after Slice 3.2-a is reviewed)

1. **Owner review of the Slice 3.2-a corrections (rounds 1 and 2)** — `docs/PHASE_3_2A_CORRECTIONS.md`: the PM2.5
   concentration classification (and the deleted index table), the instant-based anchor with coverage and the
   90-minute `forecast_gap`, the display-only meter ceiling with its accessible note, the single shared basis
   constant with `band.ordinal`, the 24-hour-vs-three-hourly disclosure, the single journey-level exposure, and
   the removed fare total — plus the round-2 assumptions at the end.
2. On approval: **3.2-b** — `src/services/journey.ts` binding the engine to the fixture forecast with
   `no-store`, `POST /api/journey/compare` (strict body, `400`, `503`), and the `/journeys` screen with the
   three-column ledger. Still gated on the AI decisions only where AI is involved (OD-3.1, OD-3.5, OD-3.6,
   OD-3.7, OD-3.8, OD-3.10, OD-3.11).
3. **Still open before the AI slices:** OD-3.1 (`@google/genai@3.6.1`, AI off by default), OD-3.5 (two consent
   switches, both off), OD-3.6 (how AI quality can be measured at all — everything AI-quality stays
   **not measured** until one capture run is approved), OD-3.7/3.8/3.10/3.11.
4. **Still unbuilt, named honestly:** `scripts/verify-honesty.ts` (roadmap row 2.7, planned in 3.10).
   `POST /api/indoor/*` will **not** be built — ADR-028 §1 replaced it with a pure client computation.

---

## Session 2026-11-27 (later) — Gemini activation for the judged run

**Scope.** Enable genuine `gemini-3.5-flash-lite` narration over the live Open-Meteo provider, with no new dependency and
no change to the numerical contract. ADR-039 records the decisions.

**Built.**

| Area       | Change                                                                                                                                                                                                                                     |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Model      | `gemini-3.5-flash-lite` added to `MODEL_ALLOWLIST` and made the default (`DEFAULT_GEMINI_MODEL`); no id is ever substituted                                                                                                                |
| Evidence   | `src/services/ai/evidence-from-observation.ts` maps live PM10/CO/NO2/SO2/O3 and the US/European indices into `aq` evidence, nulls dropped, `provider_index_not_cpcb` on every index                                                        |
| Provenance | `evidenceFromTodayView` takes `{ observation, dataMode }`; `isDemo` now follows the snapshot instead of being hardcoded `true`                                                                                                             |
| Wiring     | Briefing and Copilot routes pass `snapshot.observation` and `snapshot.dataMode` through their services                                                                                                                                     |
| Readiness  | `/api/health/ready` derives provider mode, `liveCalls` and `dataSource.kind` from the provider registry; `getPublicConfig` reports a model only when a call is possible                                                                    |
| Docs       | README §6/§Environment, `docs/AI_ARCHITECTURE.md` §2/§2.1 (model constraints), `.env.example`                                                                                                                                              |
| Fail-safe  | `AI_ENABLED=true` with no key is a disabled state, not a boot failure: the app serves the fallback and readiness reports `ai.configured: false`                                                                                            |
| UI honesty | the deterministic Today briefing and the Settings AI card no longer say "not configured" when the real reason is "narration is switched off here"; both briefing strings also drop the fixture-era "sample file" phrase, EN + HI at parity |

**Verified locally.** `npx tsc --noEmit` 0 errors; `npx eslint .` 0 errors; `npx prettier --check .` clean; `npx vitest run`
**1021 tests / 71 files pass**; honesty gate PASS (104 files); `scripts/ai-eval.ts` 107/107 structural, 25/25 adversarial,
HINDI 12/12, quality NOT MEASURED; `npx next build` exit 0; client bundle 31 files / 1,548,298 bytes with no SDK and no
key material.

**Verified against the real endpoint, without a valid key.** A dev server with `AI_ENABLED=true` and a deliberately
invalid key received `400 API_KEY_INVALID` from `generativelanguage.googleapis.com`, and the app answered `200` with
`failureCode: PROVIDER_UNAVAILABLE`, `generated: false` and the deterministic fallback — no 500, no key in the response,
no key in any client asset. Readiness reported `ai.configured: true`, `model: gemini-3.5-flash-lite`, `provider: google`,
`provider.liveCalls: enabled`, `dataSource.kind: open-meteo-model`.

**Not verified (blocked on the owner's key).** That a valid key returns a generated answer, and the Preview/Production
AI-on behaviour. Both are recorded as R-80.
