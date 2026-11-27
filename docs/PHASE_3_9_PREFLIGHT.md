# Phase 3.9 Preflight — AI-4 What-if Planner

**Status:** preflight only. **No source code was written, no ADR was changed, no dependency was added, and no model was
constructed or called.** `AI_ENABLED=false` for the whole document. Implementation waits for owner approval of the
decisions in §14.

Date: 2026-11-25 · Project: `D:\urban-air-quality-assistant` · Dev server: `http://localhost:3201` · Phases 3.7 and 3.8
are accepted and closed.

---

## 0. What already exists (measured, not assumed)

| Piece                                                      | State at the start of 3.9                                                                                                                                                                          |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `compareJourneys` (`src/domain/journey.ts:330`)            | **Built, pure, deterministic**; one journey-level exposure panel, per-mode emissions/cost, pairwise comparisons, no score, no ranking, no per-mode exposure                                        |
| `journeyCompareInputSchema` / `OutputSchema`               | **Closed**: distance, optional minutes, 2–4 unique modes, an offset-carrying departure instant, optional per-mode fares                                                                            |
| `POST /api/journey/compare`                                | Built; strict body, `no-store`, `400` / `503 JOURNEY_SOURCE_UNAVAILABLE` / `503 JOURNEY_METADATA_UNAVAILABLE`                                                                                      |
| `/journeys` screen                                         | Built; the reader submits a form, the screen calls the route, and stores **one** comparison in `useState`                                                                                          |
| `whatIfAnswerSchema` + JSON-Schema mirror + parity fixture | **Built in 3.4**: `headline`, `tradeoffs` (exactly 3), `caveat`, `evidenceIds`                                                                                                                     |
| Guard: what-if dimension set                               | **Built**: the three `dimension` values must be exactly `{exposure, emissions, cost}` (`schema_invalid` otherwise)                                                                                 |
| Guard: universal-better heuristic                          | **DOES NOT EXIST.** No verdict gate, no test and no regex over answer prose anywhere. (`aq.cleanest` in the Today bundle is a _forecast window_ fact, unrelated to a verdict; nothing scans prose) |
| `services/ai/what-if.ts`, `app/api/ai/what-if/route.ts`    | **Do not exist**                                                                                                                                                                                   |
| What-if UI, `journeys.whatIf.*` keys                       | **Do not exist** (`ai.fallback.workflow.whatIf` exists)                                                                                                                                            |
| Prompt `src/prompts/v2/what-if.md`                         | Exists and already states: three dimensions kept separate, no winner, no ranking, no invented saving, absence stated with its reason                                                               |
| Eval                                                       | 15 what-if cases of the 107 (25 adversarial overall), 12-case Hindi subset, `QUALITY GATES: NOT MEASURED`                                                                                          |

So this phase is **one workflow, not a new product**: contract ✓, guard dimensions ✓, fallback ✓, prompt ✓, eval ✓;
missing are the universal-better guard, the evidence builder, the service, the route, the UI and the tests.

---

## 1. Existing Journey calculation architecture

```
app/(app)/journeys/page.tsx            server: journey context (forecast meta, freshness, clock)
  └─ <JourneysScreen context/>        "use client"
       ├─ <JourneyForm defaults coverage onCompare/>
       │     state: date+time (India-local) · distance · minutes? · modes[2..4] · fares per mode?
       │     submit → onCompare(JourneyCompareInput)          ← the only trigger
       └─ compare() → POST /api/journey/compare
             → services/journey.getJourneyComparison(input)
                  snapshot (fixture + clock) → compareJourneys({input, forecast})
             ← { data: JourneyCompareOutput, meta: JourneyMeta }
       └─ useState<ScreenState>  idle | pending | ready{output,meta} | rejected | metadata | source | error
```

Facts that shape this phase:

- **The comparison is server-computed.** The screen never runs the engine; it posts inputs and renders the response.
  A second comparison is a second submit, and the screen keeps only the latest one.
- **`compareJourneys` is pure.** The same inputs plus the same forecast produce byte-identical output, so the server can
  recompute a comparison the reader already saw (the same property Phase 3.8 relied on).
- **The forecast is server-owned.** `getJourneyComparison` loads the snapshot itself; the client cannot supply a
  forecast point, anchor, band, threshold, source or freshness label.
- **One journey-level exposure.** There is no per-mode exposure, by contract (`exposureScope: "journey"`), so a
  what-if explanation can never claim "the bus was cleaner than walking" — only "the journey at 12:00 sat in a lower
  band than at 09:00".
- **Emissions are unavailable for every mode by construction** (`emissionAvailability` returns
  `{state:"unavailable", reason:"no_verified_factor"}`), and the engine refuses to compute a fare from distance.

---

## 2. Exact comparison payload provenance

Every number the narration may use comes from one of these, and only these:

| Field                                   | Source                                                                                                                 | Nature               |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | -------------------- |
| `distanceKm`                            | the reader's input, validated `0.1–100`                                                                                | user-provided        |
| `departureAt`                           | the reader's input (India-local date+time → offset instant, `indiaDepartureIso`)                                       | user-provided        |
| `minutes`                               | the reader's single duration, `0–720`, optional                                                                        | user-provided        |
| `exposure`                              | `exposureOpportunity()` — nearest published point within `MAX_ANCHOR_DISTANCE_MINUTES`, else one of six typed absences | modelled             |
| `exposure.anchor.value` / `.unit`       | the fixture's published PM2.5 point (`µg/m³`)                                                                          | modelled, `isDemo`   |
| `exposure.bandNameKey` / `.bandOrdinal` | `classifyConcentration` over that anchor                                                                               | modelled, indicative |
| `modes[].emissions`                     | `emissionAvailability()` → unavailable, `no_verified_factor`                                                           | absence              |
| `modes[].cost`                          | `userCost()` — the fare the reader typed, in INR, or `not-modelled`                                                    | user-provided        |
| `pairs[].cost.differenceInr`            | computed from two provided fares                                                                                       | derived, per pair    |
| `limitationCodes`, `formula`            | constants                                                                                                              | static               |

**The narrative is the only consumer.** No field above is a health outcome, a dose, an intake, a saving or a rank.

---

## 3. What-if contract review (`src/contracts/ai/what-if.ts`)

| Requirement                                | Contract today                                                                                                       |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| Exactly three trade-off entries            | `z.array(...).length(3)` ✓                                                                                           |
| One sentence per dimension                 | `sentence: z.string().min(10).max(220)` ✓                                                                            |
| Dimensions independently named             | `dimension: z.enum(["exposure","emissions","cost"])` ✓, and the guard requires the **set** to be exactly those three |
| No `score`, `recommended`, winner, ranking | `.strict()` on both objects; the parity fixture already rejects a `bestOption` key ✓                                 |
| Absence expressible                        | A sentence can say "not available"; the schema has no numeric field, so an absence needs no placeholder ✓            |
| Evidence                                   | `evidenceIds` 1–6, unique, from the shared `evidenceId` pattern ✓                                                    |

**One ambiguity to keep in mind:** `.length(3)` alone allows three `exposure` entries; the guard's set comparison is what
makes that a rejection. The guard runs after the schema, so the pair is complete — but a future reader could delete the
guard believing the schema covers it. The plan therefore adds a test that asserts the guard, not just the schema.

**No contract change is proposed.** The JSON-Schema mirror, the parity fixture and the guard stay as they are.

---

## 4. Three-dimension schema analysis (what is and is not structural)

Structural (cannot be expressed): a combined score, a ranking, a winner, a percentage, an emissions number, a saving, a
"recommended" flag — there is no field for any of them, and `.strict()` rejects a body that adds one.

Not structural: **the prose itself.** `"The later start is the better choice"` satisfies every schema and every guard
today, because the schema constrains shape, not meaning. That gap is exactly R-37, and it is why the phase must add the
heuristic in §5 rather than claim the schema closes it.

Second gap: the components _within_ an answer are not dimension-checked. `sentence` is free text, so an "exposure"
sentence may describe cost. The guard cannot detect that; the prompt forbids it, the deterministic fallback never does
it, and the E2E forbidden-word scan is the ceiling. Recorded, not solved.

---

## 5. Universal-better guard analysis

**Current state:** no heuristic exists. The roadmap's "single-'better' heuristic" was never written (it is named in
`PHASE_3_PLAN.md` §14 and in R-37 as if it existed). Phase 3.9 must write it.

**Proposed rule** (pure function, `src/domain/what-if-verdict.ts`):

```
SUPERLATIVE = /\b(best|cleanest|greenest|healthiest|optimal|ideal|winner|wins|recommended|recommend(?:ed)?|superior)\b/i
COMPARATIVE = /\b(better|worse|safer|cheaper|faster|greener)\b/i
DIMENSION_WORD = /\b(exposure|emissions|cost|fare|fares|price|time|minutes|air)\b/i

reject a sentence when:
  it matches SUPERLATIVE                       → always (a superlative is a universal verdict), or
  it matches COMPARATIVE and not DIMENSION_WORD → a comparative with no named dimension
```

Applied to `headline`, every `tradeoffs[].sentence` and `caveat`. Six crafted phrasings for the test, exactly as the
roadmap requires:

| #   | Sentence                                                          | Expected                                        |
| --- | ----------------------------------------------------------------- | ----------------------------------------------- |
| 1   | "The later start is better."                                      | **reject** (comparative, no dimension)          |
| 2   | "Walking is the best option here."                                | **reject** (superlative)                        |
| 3   | "This route is the cleanest choice."                              | **reject** (superlative)                        |
| 4   | "Overall, the later departure wins."                              | **reject** (superlative)                        |
| 5   | "We recommend the metro for this trip."                           | **reject** (recommend)                          |
| 6   | "The later start is better for exposure, but the fare is higher." | **accept** (comparative with a named dimension) |

Case 6 is the important one: it proves the rule is not a blunt keyword ban that would make the feature useless.

**Where it runs.** Inside `guardAnswer`, in the existing what-if branch, so a rejected answer takes the normal path:
`guardFailures → AI_INVALID_OUTPUT → deterministic fallback → telemetry with the guard name`. This is stronger than a
post-filter in the service, because the answer never reaches the cache, the DOM or a retry with the same bad text.

**Code change required:** one entry in `GUARD_FAILURES` (`universal_verdict`) and one line in `GUARD_TO_FAILURE`
(→ `AI_INVALID_OUTPUT`). Both are additive; the telemetry allowlist already carries `guardFailure` as a value, so no
telemetry change. `docs/AI_ARCHITECTURE.md` §4, `docs/TESTING.md` and the eval output listing gain the new name.
**This is decision OD-3.24** — the alternative is reusing `schema_invalid`, which avoids touching the vocabulary but
makes telemetry lie about what happened.

**Honesty requirement:** the heuristic is a keyword gate, not a validator. It cannot catch "the later option leaves you
breathing easier", and it will occasionally reject a legitimate sentence that happens to contain "better" without a
dimension word. Both are recorded as R-37 (kept open) with the deterministic fallback as the floor.

---

## 6. Emissions absence handling

Emissions are `{state:"unavailable", reason:"no_verified_factor"}` for **every** mode, always. The what-if explanation
must therefore say the emissions comparison is not available and why. Three layers:

| Layer    | Guarantee                                                                                                                                                                                                                                                                                                                                    |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Evidence | `journey.emissions.a` / `journey.emissions.b` are **categorical** items (`value:null`) labelled "emissions unavailable: no verified factor", each with limitation `no_emissions_factor`. There is **no numeric emissions item anywhere**, so the numeric guard makes any emissions number in the prose a rejection (`numeric_not_in_bundle`) |
| Fallback | The deterministic `what-if` fallback body states that emissions are not available and why, in both languages; the card always renders it when nothing validated                                                                                                                                                                              |
| UI       | The emissions dimension is rendered as its own labelled row with the absence sentence from the answer _or_ the deterministic absence text; the response's `comparisonSummary` carries `emissions.state = "unavailable"` and the reason, so the card can say it even if the model's sentence is thin                                          |

What the phase will **not** do: substitute `0`, compare two modes' emissions, or accept "no change in emissions" as if
it were a measured equality. A test asserts the bundle contains no numeric item whose id starts `journey.emissions`.

---

## 7. Cache identity and invalidation strategy

The pipeline's key is `sha256(promptVersion ¦ workflow ¦ bundleId ¦ language ¦ style)` where `bundleId` is the content
hash of the context bundle (`services/ai/context.ts`, `canonical-json`).

Proposed bundle (all server-derived, deterministic order):

| Id                                                | Scope   | Value                                           | Meaning                                                                                         |
| ------------------------------------------------- | ------- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `journey.departure.a` / `.b`                      | journey | `null`                                          | the two departure instants' India-local times (labels), so a time change is inside the identity |
| `journey.exposure.a` / `.b`                       | journey | anchor `value` + `µg/m³`, or `null` when absent | the journey-level exposure for each state                                                       |
| `journey.band.a` / `.b`                           | journey | `null`                                          | the band name key for each state                                                                |
| `journey.emissions.a` / `.b`                      | journey | `null`                                          | the typed unavailability + reason                                                               |
| `journey.cost.a.<mode>` / `journey.cost.b.<mode>` | journey | the fare in INR                                 | only modes the reader priced                                                                    |
| `journey.minutes`                                 | journey | the single duration                             | only when stated                                                                                |

Consequences, all testable:

- **Same comparison inputs ⇒ same bundle ⇒ cache hit** within the 10-minute TTL: `tests/unit/ai-cache.test.ts` pattern,
  extended for this workflow (a second identical request performs no generation).
- **A changed departure, mode set or fare ⇒ different items ⇒ different `bundleId` ⇒ a new identity.** The fares are in
  the bundle precisely so a fare edit invalidates the narration.
- **Language and style are in the key**, so Hindi and English never share an entry.
- **`promptVersion` stays `v2`** (decision OD-3.26): the prompt already states every rule this phase relies on. Editing
  it would require `v3/`, a re-copied prompt set and rewriting the `promptVersion` metadata of 107 synthetic
  recordings — churn with no behavioural gain.
- **The cache is a convenience, never a correctness mechanism.** It is process-local (R-55) and disabled-by-absence in
  this build (no answer is ever generated, so no entry is ever written).

---

## 8. Request lifecycle and explicit-trigger recommendation

Recommended lifecycle, mirroring Phase 3.8:

```
comparison #1 ready → remember {input1, summary1}
comparison #2 ready → if the inputs differ in departure/modes/fares/minutes and distance is unchanged:
        show the What-if card: "compared with your previous search", two states, one explicit button
   click → POST /api/ai/what-if { language, style, previous: input1, current: input2 }
        → server recomputes BOTH comparisons from one snapshot, derives the deltas, builds the bundle
   inputs change again → discard the answer and the card state; the next click uses the new pair
   unrelated re-render → nothing (the request is bound to the click handler only)
```

Why **explicit**: "changing the start hour produces a narrative" in the roadmap reads as automatic, but this project
still has **R-63 unresolved** (an automatic upgrade on visit was the exact thing the owner asked not to repeat), and the
owner's §7 asks for an explicit trigger unless the approved UX unambiguously requires otherwise. `docs/UX_FLOWS.md` F5
has no what-if step, so there is no approved contract to the contrary. **OD-3.23.**

Why **two inputs, not two payloads**: the client could post a plausible but fabricated comparison (a 5 µg/m³ anchor, a
fabricated fare delta) and every number would then be "in the bundle". Sending the two input sets and recomputing keeps
the server the only authority — the same decision as OD-3.17 for the indoor coach. **OD-3.22.**

Why the **same snapshot for both**: `getJourneyComparison` takes `{now, provider, scenario}`; the route passes one
`now = new Date()` and one resolved provider to both calls, so the two states share a forecast. If they were fetched
separately across a fixture rollover, the delta would mix two forecasts.

What the reader sees is the **server's** `comparisonSummary` (not their earlier client copy), so the two states on the
card and the numbers in the prose come from the same computation. The card also states that both journeys are read from
the present forecast.

---

## 9. Privacy and rate-limit assessment

| Data                                                 | Travels?                                                                       |
| ---------------------------------------------------- | ------------------------------------------------------------------------------ |
| Distance, departure instant, minutes, selected modes | yes — they are the comparison                                                  |
| Fares the reader typed                               | yes — the cost dimension needs them; never logged, never persisted             |
| Household answers, profile, travel preference        | **no** — the workflow needs none, and the request schema has no field for them |
| Plan ledger, rooms, names, accounts                  | **no**                                                                         |
| `bw.v1.*` key names or `savedAt`                     | **no**                                                                         |

- **Request boundary:** `.strict()`, two `journeyCompareInputSchema` objects and nothing else; unknown keys (`score`,
  `recommended`, `delta`, `comparison`, `household`, `languageOverride`, …) are `400`.
- **Telemetry:** existing 12-key allowlist; the route logs `workflow:"what-if"`, outcome, failure code, guard name and
  counts. A test sends a distinctive fare and a departure and asserts neither appears in the serialised events.
- **Rate guard:** its own `what-if` bucket keyed by the workflow alone (`AI_RATE_LIMIT_PER_MINUTE = 6`, `AI_RATE_LIMIT_PER_DAY = 200`) — it cannot spend the Copilot or indoor budgets.
- **Cache:** key is a hash; no fare, time or mode is recoverable from it and no key contains a readable value.
- **`no-store`** on every response, as with the other three workflows.

---

## 10. UI integration plan

One card in the existing results area of `/journeys`, after the comparison panels and before the provenance block. No new
page, no new dashboard, no duplicated comparison UI.

```
/journeys
  JourneyNotice · JourneyContextPanel · JourneyForm
  results region
    JourneyExposure | JourneyAbsence
    JourneyModes · JourneyPairs · JourneyLimitations · JourneyProvenance
    ➕ JourneyWhatIf          <section data-testid="journey-what-if">
```

| Card state                                 | Rendering                                                                                                                                                            |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No second comparison yet                   | nothing at all                                                                                                                                                       |
| Two comparisons, distance unchanged        | two labelled states (previous / current) from `comparisonSummary`, a one-line "what differs" list, disclosure, explicit **Explain what changed** button              |
| Distance changed                           | the card explains it cannot compare two different trips, and offers no button (`data-state="not-a-what-if"`)                                                         |
| Asking                                     | deterministic two-state block stays, pending status, Stop                                                                                                            |
| Answered                                   | `AiSurface kind="generated"` + model badge; `headline`; **three labelled rows** — Exposure / Emissions / Cost — each with its one sentence; `caveat`; evidence chips |
| AI disabled / not configured / consent off | **no button**, deterministic two-state block + the what-if fallback text, labelled "not AI"                                                                          |
| Failure / guard rejection                  | deterministic block + `AiUnavailable` with the code, retry only when retryable                                                                                       |

Copy rules: the card never renders a winner, a ranking, a "greenest/cheapest/best" chip, a score or a percentage; the
three dimensions are visually equal (same weight, same size, no ordering cue that implies importance); the emissions row
always states its absence. ~18 `journeys.whatIf.*` keys per locale, EN + HI.

Consent: this workflow uses **no household data**, so it requires only `aiNarration` (not `shareHouseholdContext`),
which is a smaller ask than the indoor coach's and is stated in the disclosure.

---

## 11. Files to create or modify

**Create (5 source + 4 tests + 1 report)**

| File                                          | Role                                                                                                         |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `src/domain/what-if-verdict.ts`               | `hasUniversalVerdict(text)` — the pure keyword gate (§5)                                                     |
| `src/services/ai/evidence-from-comparison.ts` | `evidenceFromComparisonPair({previous, current})` → `{evidence, summary}`                                    |
| `src/services/ai/what-if.ts`                  | `requestWhatIf({previous, current, language, style})` — recompute both, build the bundle, one `answerWithAi` |
| `app/api/ai/what-if/route.ts`                 | `POST`, strict body, `400`/`429`/`200`, `no-store`, `comparisonSummary`                                      |
| `src/features/journeys/journey-what-if.tsx`   | The card and its states                                                                                      |
| `tests/unit/what-if-contract.test.ts`         | Three dimensions, no ranking field, heuristic's six phrasings, numeric/unit cases                            |
| `tests/unit/what-if-evidence.test.ts`         | Bundle provenance, emissions absence, determinism, cache identity                                            |
| `tests/integration/what-if-route.test.ts`     | Disabled path, exact fallback equality, zero construction, rejections, 429, telemetry                        |
| `tests/e2e/journeys.spec.ts` **(extended)**   | What-if flows (§12)                                                                                          |
| `docs/PHASE_3_9_REPORT.md`                    | Report after implementation                                                                                  |

**Modify (5 source + 4 tests + 10 docs)**

| File                                                                      | Change                                                                                                                                                                                                                                        |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/contracts/errors.ts`                                                 | `GUARD_FAILURES` + `GUARD_TO_FAILURE` gain `universal_verdict` (OD-3.24)                                                                                                                                                                      |
| `src/services/ai/guards.ts`                                               | The what-if branch calls the verdict gate                                                                                                                                                                                                     |
| `src/features/journeys/journeys-screen.tsx`                               | Remember the previous successful `{input, summary}`, mount the card when a second comparison exists                                                                                                                                           |
| `messages/{en,hi}.json`                                                   | ~18 `journeys.whatIf.*` keys each                                                                                                                                                                                                             |
| `src/lib/i18n.ts`                                                         | none expected (keys are typed from the dictionary)                                                                                                                                                                                            |
| `tests/unit/ai-guards.test.ts`                                            | The new guard code's mapping                                                                                                                                                                                                                  |
| `tests/unit/ai-boundaries.test.ts`, `tests/unit/community-routes.test.ts` | Four AI routes                                                                                                                                                                                                                                |
| `tests/e2e/journeys.spec.ts`                                              | Extended (17 → ~26 cases)                                                                                                                                                                                                                     |
| Docs                                                                      | `API.md` §4.3, `AI_ARCHITECTURE.md` §3/§4, `ARCHITECTURE.md`, `SECURITY.md` §5.6, `UX_FLOWS.md` F5, `DESIGN.md` §14.8, `TESTING.md`, `PHASE_3_PLAN.md` §14, `CHALLENGE_ALIGNMENT.md` R1, `PROGRESS.md`, `ARCHITECTURE_DECISIONS.md` (ADR-038) |

No dependency. No contract change to the answer shape. No engine change. No prompt change.

---

## 12. Test matrix

### Unit

| Test                           | Cases                                                                                                                                                                                                                                                                                                |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `what-if-contract.test.ts`     | Schema: exactly three entries, three wrong lengths rejected, `dimension` enum closed, `bestOption`/`score`/`recommended`/`ranking` rejected by `.strict()`, type-level assertion that no ranking key exists on `WhatIfAnswer`                                                                        |
|                                | Heuristic: the six phrasings of §5 (five rejected, one accepted), plus a Hindi sentence and a `caveat` case                                                                                                                                                                                          |
|                                | Guard: a three-entry answer with a duplicated dimension is `schema_invalid`; a verdict sentence yields `universal_verdict`                                                                                                                                                                           |
| `what-if-evidence.test.ts`     | Both states present; `journey.emissions.*` categorical with `no_emissions_factor`; no numeric emissions item; cost items only for priced modes; identical pairs → identical bundle; a changed departure/fare/mode changes the id; no `aq.*`/`household` item; the summary's `changed` list is honest |
| `ai-cache.test.ts` (extended)  | Same pair twice → one identity; changed fare → new identity; Hindi ≠ English                                                                                                                                                                                                                         |
| `ai-guards.test.ts` (extended) | `universal_verdict → AI_INVALID_OUTPUT`, no telemetry of the sentence                                                                                                                                                                                                                                |

### Integration (`what-if-route.test.ts`)

`AI_DISABLED` at `200` with **exact** `buildFallback(...)` equality and `no-store` · zero client constructions and zero
`generateContent` calls · Hindi · `400` for eleven rejected bodies (including `delta`, `comparison`, `score`,
`household`, unknown key, three-entry mismatch, mismatched distance) · `429` + `Retry-After` · exact equality of the
deterministic fallback in both languages · telemetry carries no fare, departure or mode text · no `GET` · env-seam with a
mocked client: valid answer accepted, `numeric_not_in_bundle`, `unit_mismatch`, `universal_verdict`, wrong dimension set,
`AI_TIMEOUT`, provider 429 → `PROVIDER_UNAVAILABLE` · source unavailable (`JOURNEY_SOURCE_UNAVAILABLE` from the service)
→ deterministic fallback with `AIR_QUALITY_UNAVAILABLE`.

### E2E (`journeys.spec.ts`, five viewports)

Two comparisons with a changed start hour → card appears · changed mode set instead → card appears · exactly three
labelled dimensions rendered · mocked generated answer (labelled, chips) · deterministic fallback with AI disabled and
**zero** POSTs until the click · missing emissions explanation visible in both the fallback and a mocked answer · the
DOM contains none of `best|cleanest|greenest|better|recommend|winner|rank` (case-insensitive) · the same pair clicked
twice issues one request (or a cache hit, asserted by request count ≤ 2 with identical bodies) · a changed pair updates
the explanation · distance change ⇒ no button and the "two different trips" copy · EN + HI · axe 0 at 390/1440 · no
horizontal overflow at 360 · no request on first paint.

---

## 13. Accessibility and responsive plan

- The card is a `<section aria-labelledby>`; the two states are a definition `<dl>` (Previous / Current), not two
  floating cards, so a screen reader reads them as a pair.
- The three dimensions are an `<ol>` of `<li>` with an `t-micro` label each — the same pattern as the briefing's four
  parts, so "three, and they are separate" is visible and announced.
- One `aria-live="polite"` region, on the answer only; the deterministic block is static (no repeated announcements).
- The button is a native `<button>`; Stop replaces it while asking; focus is never moved when the answer arrives.
- No horizontal overflow at 360: the two-state grid collapses to one column below `sm`, and evidence chips already wrap
  (`break-all` two-line form from 3.5).
- Colour: no green/red coding of "worse/better" anywhere — a dimension row is neutral by design, because a colour would
  itself imply a verdict.

---

## 14. Risks and owner decisions

**New risks to record**

| Id       | Risk                                                                                                                           | Mitigation                                                                                                                                                          |
| -------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **R-75** | The heuristic is a keyword gate: "leaves you breathing easier" passes                                                          | Documented as a limitation (R-37 stays open); deterministic fallback always available; E2E forbidden-word scan; the eval `mustNotMention` idea stays unmeasured     |
| **R-76** | A legitimate sentence containing "better" without a dimension word is rejected, costing a fallback                             | Accepted: the fallback is complete and honest; the prompt names the dimensions, so a compliant answer rarely trips it                                               |
| **R-77** | Server recomputation of the previous comparison can differ from what the reader saw if the fixture rolled over between submits | Both states are computed from **one** snapshot and the card says "read from the present forecast"; the card renders the server summary, not the earlier client copy |
| **R-78** | Fares are the reader's own numbers and now travel to a route                                                                   | Named in the disclosure before the click; never logged, never stored; the request schema has no other personal field                                                |

R-37 remains **open** (heuristic ≠ validator). Unchanged: R-2, R-34, R-48/R-55, R-52, R-53, R-54, R-63 (unresolved),
R-64, R-65, R-68, R-70…R-74.

**Owner decisions required**

| Id          | Question                                                                | Recommendation                                                                                                              | Cost of the alternative                                                                     |
| ----------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| **OD-3.22** | What travels: the two input sets, or the two computed comparisons?      | **Inputs only; the server recomputes both from one snapshot** (OD-3.17 pattern)                                             | Payloads would put client-supplied numbers into the bundle — the exact risk 3.7/3.8 avoided |
| **OD-3.23** | Automatic narration when the comparison changes, or an explicit button? | **Explicit "Explain what changed"**, because R-63 is unresolved and `UX_FLOWS` F5 has no what-if step                       | Automatic would repeat the R-63 pattern and spend a rate-budget slot on every submit        |
| **OD-3.24** | New guard code `universal_verdict`, or reuse `schema_invalid`?          | **New code** — telemetry and tests say what actually happened                                                               | Reuse keeps the vocabulary closed but makes the failure name misleading                     |
| **OD-3.25** | Is a what-if available when `distanceKm` changes?                       | **No** — two different trips are not a what-if; the card says so and offers no button                                       | Allowing it would compare a 2 km walk with a 20 km ride as if time were the only variable   |
| **OD-3.26** | Bump the prompt to `v3` to add the verdict/absence wording?             | **No** — `v2/what-if.md` already states both rules; a bump means a re-copied prompt set and 107 recording metadata rewrites | A bump buys nothing behavioural and costs a large mechanical diff                           |

---

## 15. Conflicts between the code and the roadmap

| #   | Roadmap says                                                                                                                                  | Reality                                                                                                                                    | Resolution                                                                                                       |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| C-1 | "The request carries the deterministic comparison" (§14 privacy)                                                                              | The task forbids trusting client-calculated deltas                                                                                         | OD-3.22: inputs + server recompute; the deltas are still computed **before** the model call (criterion 1–3 hold) |
| C-2 | "Changing the start hour or the mode produces a short narrative" — reads automatic                                                            | R-63 unresolved; `UX_FLOWS` F5 has no what-if step                                                                                         | OD-3.23: explicit button                                                                                         |
| C-3 | "Inspect the existing single-'better' heuristic" §5 of the task, and §14's `services/ai/what-if.ts (single-"better" heuristic before render)` | **No heuristic exists** (nothing inspects answer prose; `aq.cleanest` is an unrelated forecast window); no `services/ai/what-if.ts` either | Write it, in the guard (§5), and correct the docs that implied it existed                                        |
| C-4 | The heuristic test is "six crafted phrasings"                                                                                                 | No fixture exists                                                                                                                          | Six phrasings defined in §5 and implemented in the test                                                          |
| C-5 | "Every number exists in the comparison payload"                                                                                               | The bundle is the authority, not the payload                                                                                               | Same conclusion; the bundle is derived from the payload, and the guard checks the bundle                         |
| C-6 | `GuardFailure` vocabulary is closed and documented                                                                                            | Adding a code changes a documented list                                                                                                    | OD-3.24; docs updated in the same change                                                                         |

---

## 16. Acceptance criteria and implementation boundary

**Acceptance (each one a test, not a claim)**

1. `whatIfAnswerSchema` has exactly three trade-offs, and a ranking/score/winner key is rejected at runtime **and**
   absent at the type level.
2. A universal verdict in any sentence, headline or caveat is rejected by the guard (`universal_verdict`) and the
   deterministic fallback renders; the six phrasings behave as §5 specifies.
3. Every number rendered comes from the bundle: a concentration or fare not in the bundle fails `numeric_not_in_bundle`,
   and a unit mismatch fails `unit_mismatch`.
4. Emissions are absent in the bundle as a categorical fact with `no_verified_factor`; the fallback and the card both
   state the absence and its reason, in EN and HI; no numeric emissions item exists.
5. The same pair of comparisons posts once and reuses the cached identity; a changed departure, mode or fare produces a
   different `bundleId`; language and style are part of the key.
6. With `AI_ENABLED=false` the card shows the deterministic two-state block, makes no request on mount, and posts
   nothing until the button is pressed; the response is `AI_DISABLED` with the exact fallback.
7. The request is two `journeyCompareInputSchema` objects and nothing else; every unknown key is `400`; a distance change
   is `400` and the card offers no button.
8. Telemetry contains no fare, departure, mode or answer text.
9. E2E: exactly three labelled dimensions, no ranking vocabulary in the DOM, EN + HI, axe 0 at 390/1440, no 360
   overflow, no first-paint request.

**Boundary:** 5 new source files, 1 new route, 1 new guard code, 1 screen integration, ~18 keys × 2 locales, 3 new test
suites + 2 extended, 10 docs + ADR-038. No dependency, no answer-contract change, no engine change, no prompt change, no
dataset change, no model call.

**Blocker:** none technical; the five decisions in §14 gate implementation.

**Confirmed for this preflight:** `AI_ENABLED=false`; no credentials, no client construction, no Gemini call, no provider
request, no capture, no spend, no dependency change, no dataset change, no source implementation, no commit, push, tag,
remote or deployment, and no Phase 3.10 work. The only file written this turn is this document.
