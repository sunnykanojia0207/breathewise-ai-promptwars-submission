# Phase 3.9 Report — AI-4 What-if Planner

**Status:** implemented, verified, documented. **Stopped for owner review.** No commit, no push, no tag, no remote, no
deployment, no model call and no spend. `AI_ENABLED=false` for the whole phase.

Date: 2026-11-26 · Project: `D:\urban-air-quality-assistant` · Dev server: `http://localhost:3201` · Preflight:
`docs/PHASE_3_9_PREFLIGHT.md` · Decision record: **ADR-038**.

---

## 1. What the reader gets

On `/journeys`, after a **second** comparison of the **same distance**, a card appears below the comparison panels:

- **What differs** — start time / modes / fares / duration, whichever actually changed, plus "Same distance — 4.2 km".
- **Previous search** and **Current search** — the departure time and the journey-level category (or the typed absence
  with its reason), as a definition pair, not two rival cards.
- **The deterministic floor** — four sentences: the two departures · exposure is journey-level · an emissions
  comparison is not available because no verified factor is used · cost is only what the reader typed.
- **One button**, _Explain what changed_, with the disclosure that names exactly five things that would travel (the two
  start times, the distance, the selected modes, the optional duration, the entered fares) and says that household
  answers, saved plans and anything in browser storage are not sent.

In this build the button is absent, because `/api/health/ready` reports `configured:false`. That is the approved state:
the floor is complete, and nothing is posted.

When a narrator _is_ configured (mocked in tests only), one click returns a headline, **three equally weighted rows** —
Exposure opportunity · Environmental emissions · Household cost — and one caveat, never a winner. A third comparison
remounts the card, so an old explanation can never sit beside new numbers.

A different distance is not a what-if: the card explains that the two searches are different trips and offers no button,
and the route answers `400` for the same reason.

---

## 2. What was built

| Layer    | File                                                   | Role                                                                                                                                                                                                                                                      |
| -------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Domain   | `src/domain/what-if-verdict.ts`                        | `hasUniversalVerdict`, `whatIfVerdictTargets`, `answerHasUniversalVerdict`. Sentence-by-sentence keyword gate: superlatives and Hindi verdict words always reject; an English comparative rejects unless the same sentence names a dimension              |
| Domain   | `src/domain/what-if-briefing.ts`                       | `WHAT_IF_CHANGED`, state/summary Zod schemas, `whatIfChangedFields`, `summarizeComparisonPair`, `whatIfEvidenceId`, `whatIfBundleIds`, `deterministicWhatIfExplanation`. The **same** function builds the server summary and the card's pre-request block |
| Service  | `src/services/ai/evidence-from-comparison.ts`          | The bundle: departures, exposure/band per side with typed absences, **categorical** emissions, entered fares, durations, the one journey-level delta                                                                                                      |
| Service  | `src/services/ai/what-if.ts`                           | `requestWhatIf`: one resolved provider + one `now`, two `getJourneyComparison` calls, the summary, the bundle, one `answerWithAi` call, no `household` key                                                                                                |
| Route    | `app/api/ai/what-if/route.ts`                          | `POST` only; strict body; same-distance refine; `400`/`429`/`200`; `no-store`; server-owned `comparisonSummary`; handled failures at `200`                                                                                                                |
| UI       | `src/features/journeys/journey-what-if.tsx`            | `JourneyWhatIf`, `readWhatIfEnvelope`, `orderedTradeoffs`                                                                                                                                                                                                 |
| UI       | `src/features/journeys/journeys-screen.tsx`            | Remembers the previous successful `{input, output, meta}`; mounts the card keyed by both inputs                                                                                                                                                           |
| Contract | `src/contracts/errors.ts`, `src/services/ai/answer.ts` | `universal_verdict` added to `GUARD_FAILURES`, `GUARD_TO_FAILURE` and the answer path's context map                                                                                                                                                       |
| Copy     | `messages/{en,hi}.json`                                | 32 new keys (`journeys.whatIf.*`, 834 each), and the `what-if` fallback body now states the emissions absence in both languages                                                                                                                           |

**Unchanged on purpose:** `whatIfAnswerSchema`, its JSON-Schema mirror and the parity fixture; `compareJourneys` and the
journey service; `v2/what-if.md`; the 107-case dataset; every Phase 3.4–3.8 surface; `GUARD_FAILURES`' existing eight
values.

---

## 3. The owner's decisions, as implemented

| Decision                         | Implementation                                                                                                                                                                                               | Where it is proven                                                                                                                       |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| **OD-3.22** original inputs only | Body is `{language, style, previous, current}`; one provider + one `now` for both recomputations; fourteen client-supplied comparison/delta/score fields are `400`; the summary is server-derived            | `what-if-route.test.ts` (rejections, recomputation equality, "one `forecast` block"), `what-if-evidence.test.ts` (bundle identity)       |
| **OD-3.23** explicit trigger     | Nothing on mount, submit or pair change; only the click calls `ask()`; the card remounts on a new pair; the ask box disappears once an answer stands                                                         | `what-if-screen.test.tsx` (zero POSTs on mount, one POST per click), `journeys.spec.ts` (zero POSTs before the click; one POST after)    |
| **OD-3.24** new guard code       | `universal_verdict` in `GUARD_FAILURES` and `GUARD_TO_FAILURE` (`AI_INVALID_OUTPUT`); the gate runs on headline, all three sentences and caveat, before the cache write; only the observation name is logged | `what-if-verdict.test.ts` (18), `what-if-contract.test.ts` (guard cases), `what-if-route.test.ts` (`failures === ["universal_verdict"]`) |
| **OD-3.25** same distance only   | Route `refine` → `400` with `detail:"previous and current must describe the same distance"`; the card shows the blocked panel with no button and no request                                                  | `what-if-route.test.ts`, `what-if-screen.test.tsx`, `journeys.spec.ts`, live smoke                                                       |
| **OD-3.26** keep prompt v2       | `v2/what-if.md` untouched; no `v3/`; recordings and dataset untouched                                                                                                                                        | `ai-eval` output unchanged (`107/25/12`, `QUALITY GATES: NOT MEASURED`)                                                                  |

---

## 4. Emissions: the primary path, not an edge case

- `journey.emissions.{a,b}` are categorical items (`value:null`, `unit:null`, `limitationCodes:["no_emissions_factor"]`).
- **No numeric emissions item exists anywhere in the bundle** — no value, no delta, no "0". A model that writes an
  emissions figure therefore fails `numeric_not_in_bundle` _structurally_, before any copy is rendered.
- "No change in emissions" cannot be expressed as a measured equality, because there is never a comparison to be equal.
- The deterministic floor, the shared `what-if` fallback body and the card all state the absence and its reason in
  English and Hindi; tests assert the absence in the fallback (route, exact body match) and in the floor (unit + E2E).

---

## 5. Bundle evidence (what the model may cite)

| Id                             | Kind                   | Content                                                                                          |
| ------------------------------ | ---------------------- | ------------------------------------------------------------------------------------------------ |
| `journey.departure.a` / `.b`   | text                   | previous / current departure, India time                                                         |
| `journey.exposure.a` / `.b`    | numeric or categorical | the anchor concentration in `µg/m³`, or a typed absence with its reason (`exposure_unavailable`) |
| `journey.band.a` / `.b`        | categorical            | the category name key (never a number)                                                           |
| `journey.emissions.a` / `.b`   | categorical            | `no_verified_factor`                                                                             |
| `journey.minutes.a` / `.b`     | numeric                | only when the reader stated a duration                                                           |
| `journey.cost.<mode>.a` / `.b` | numeric                | only for a mode with a fare the reader typed (unit `INR`)                                        |
| `journey.exposure-delta.a`     | numeric                | current − previous anchor, only when both are present                                            |

No `aq.*`, no `rule.*`, no `indoor.*`, no household key, no plan-ledger or storage value.

Cache identity is `sha256(promptVersion ¦ workflow ¦ bundleId ¦ language ¦ style)`; the tests prove stability for an
identical pair, and a different id for a changed hour, a changed fare, a changed mode set and a different language.

---

## 6. Tests (new and extended)

| Suite                                     | Count              | Focus                                                                                                                                                                                                                                                                                                                |
| ----------------------------------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/unit/what-if-verdict.test.ts`      | 18                 | The five English verdict phrasings, the dimension-named comparative, a superlative with a dimension, a verdict in a second sentence, `greener/cheaper/faster`, five Hindi phrases, a valid Hindi dimension sentence, all five text targets                                                                           |
| `tests/unit/what-if-contract.test.ts`     | 17                 | Three trade-offs only; type-level field set; every ranking-shaped key rejected; duplicate dimension set → `schema_invalid`; verdict → `universal_verdict`; numeric guard; guard mapping; `whatIfChangedFields`; summary schema (`no_verified_factor`, no score/winner/saving)                                        |
| `tests/unit/what-if-evidence.test.ts`     | 10                 | Journey scope only; both sides; cost only where a fare exists; emissions categorical and never numeric; delta with its unit; `whatIfBundleIds` ≡ builder ids; one shared forecast instant; identity stable/changed; Hindi separate; no household                                                                     |
| `tests/unit/what-if-screen.test.tsx`      | 13                 | Envelope reader (answer+summary, malformed answer, invalid summary); trade-off ordering; zero POSTs on mount; no button for each gate; blocked distance; identical searches render nothing; Hindi floor; one click → exact body; three dimension rows in order with filtered chips; malformed answer keeps the floor |
| `tests/integration/what-if-route.test.ts` | 21                 | Disabled runtime + the env-seam failure ladder (see §7)                                                                                                                                                                                                                                                              |
| `tests/e2e/journeys.spec.ts` (extended)   | +11 (28 × 5 = 140) | Card after a changed hour and after a changed mode set; blocked distance; emissions absence with zero POSTs; explicit click then three dimensions and one request; deterministic fallback; fresh card on a new pair; Hindi; axe 390/1440; no 360 overflow; two screenshots                                           |

Every mocked model response is labelled in the test as a mock; nothing in this report treats one as evidence of model
quality.

---

## 7. Verification (actual output)

| Check              | Command                                                                   | Result                                                                                                                                                                                                                                        |
| ------------------ | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Types              | `npx tsc --noEmit`                                                        | exit 0                                                                                                                                                                                                                                        |
| Lint               | `npx eslint src tests app`                                                | exit 0                                                                                                                                                                                                                                        |
| Format             | `npx prettier --check .`                                                  | clean                                                                                                                                                                                                                                         |
| Unit + integration | `npx vitest run`                                                          | **937 tests / 62 files, all passing** (was 858/57)                                                                                                                                                                                            |
| Coverage           | `npx vitest run --coverage`                                               | **95.62 / 88.83 / 95.37 / 97.17** — thresholds unchanged (85/75/80/85)                                                                                                                                                                        |
| Journey E2E        | `npx playwright test tests/e2e/journeys.spec.ts` (`PLAYWRIGHT_PORT=3201`) | **140 passed, 0 failed**                                                                                                                                                                                                                      |
| Build              | `npx next build`                                                          | exit 0, 17 app routes + `/_not-found`, including `ƒ /api/ai/what-if`                                                                                                                                                                          |
| Eval               | `npx tsx scripts/ai-eval.ts`                                              | `AI EVAL — mode: synthetic` · `cases: 107 (adversarial 25)` · `contract + guard conformance: 107/107` · `adversarial rejections: 25/25` · `hindi subset: 12/12 (structural only, OD-3.8)` · `QUALITY GATES: NOT MEASURED (synthetic outputs)` |
| Client bundle      | `grep -rl "GEMINI\|AIza\|genai" .next/static`                             | no matches                                                                                                                                                                                                                                    |

**Live smoke (dev server on 3201):**

```
GET  /journeys                         200
POST /api/ai/what-if (valid pair)      200 generated:false fallbackUsed:true failureCode:AI_DISABLED
                                       bundleId f05dba83b71cf156fd8d74672946e22c
                                       comparisonSummary {sameDistance:true, changed:["departureAt","fares"], …}
POST /api/ai/what-if (+delta)          400 INVALID_INPUT
POST /api/ai/what-if (distance 9)      400 INVALID_INPUT "previous and current must describe the same distance"
GET  /api/ai/what-if                   405
cache-control                          no-store
GET  /api/health/ready                 checks.ai = {configured:false, model:null}
```

---

## 8. Defects found while looking, and fixed

1. **The forbidden-word scan caught our own copy.** The lead read "none of them is **ranked**", so the DOM scan for
   `rank` failed on all five viewports. Fixed by rewriting the copy to "none of them is placed above another" rather
   than by adding a negation exception to the test.
2. **Element screenshots overlapped the sticky chrome** — the top bar and mobile tab bar painted over the card's box and
   the heading looked clipped. Switched the capture to full-page shots at 390/1440; a visual re-read confirms no
   clipping, clean stacking and the emissions sentence present.
3. **A card with nothing to explain.** A repeated identical submit produced an empty "what differs" list; the card now
   renders nothing for two identical searches.
4. **The ask box survived an answer**, inviting a second click on the same pair. It is now replaced by the answer until
   the pair changes, and the E2E asserts one POST per pair.

---

## 9. Risks

**New:** R-75 (the keyword gate cannot catch a subtly ranked sentence — R-37 stays open), R-76 (a legitimate comparative
without a dimension word is rejected and the fallback answers), R-77 (the recomputed "previous" can differ from what the
reader saw if the fixture rolled between submits; both states come from one snapshot and the card says so), R-78 (the
reader's fares travel to a route — named in the disclosure, never logged, never stored).

**Unchanged:** R-2 (Open-Meteo licence, blocks live data), R-34 (model quality unmeasured), R-48/R-55 (rate guard and
cache are process-local), R-52 (page overflow below ~310 px, deferred), R-53 (**`AI_ENABLED` is process-wide**), R-54
(guards are structural), **R-63 (still unresolved — Daily Briefing upgrade-on-visit)**, R-64, R-65, R-68, R-70…R-74.
**R-37 stays open.**

---

## 10. Honest limitations

- **No model produced anything in this build.** Every rendered answer in the suite is a mock; `ai-eval` still prints
  `QUALITY GATES: NOT MEASURED (synthetic outputs)`. Nothing here is evidence about Gemini's wording.
- The heuristic is a keyword rule. It will reject some legitimate sentences (R-76) and will let a subtle ranking through
  (R-75). The deterministic floor is the guarantee; the gate is an added filter.
- A recomputed "previous" is not a replay of what the reader saw (R-77): the pair is described from one present
  forecast, and the card says exactly that.
- The card depends on the reader making a **second** comparison; there is no "save this comparison" affordance, by
  design (no storage, no accounts).

---

## 11. Suggested next step

**Phase 3.10 preflight** (hardening, parity, production readiness): `scripts/verify-honesty.ts`, complete Hindi copy,
keyboard and screen-reader paths across the new surfaces, the 360/390/768/1366/1440 sweep, and the readiness conditions
list — on the owner's word, and after R-2 (Open-Meteo licence) is either resolved or explicitly deferred in writing.
