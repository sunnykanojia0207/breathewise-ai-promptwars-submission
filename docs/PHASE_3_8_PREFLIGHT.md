# Phase 3.8 Preflight — AI-3 Indoor Coach

**Status:** preflight only. **No source code was written, no ADR was changed, no dependency was added, and no model
was constructed or called.** `AI_ENABLED=false` for the whole document. This file is the decision input; implementation
waits for owner approval.

Date: 2026-11-25 · Project: `D:\urban-air-quality-assistant` · Dev server: `http://localhost:3201` · Phase 3.7 is
accepted and closed.

---

## 0. Reconciliation applied before this preflight (documentation only)

| Item            | Correction                                                                                                                                                                                                                                                                                                                                                                                                      |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **R-64**        | Rewritten. It now separates the **bounded API history** (six preceding user messages, each ≤ 2 000 chars) from the **unbounded visible React thread** (every turn for as long as the tab is open). What is bounded is _persistence_, not memory. The risk stays **open** as a memory-retention risk.                                                                                                            |
| **R-69**        | Rewritten. `aq.current` and `band.current` are **shared ids** supplied to both bundles because the underlying facts are identical. Scope is identified by the selected server-generated bundle and the visible scope indicator (switcher + `ScopeChip` + disclosure) and by the response's own `scope` field — not by an id prefix. The old "ids carry their own scope prefix" wording was wrong for those two. |
| **Screenshots** | §2 of the 3.7 report said 6; §15 lists 7. Corrected to **7**.                                                                                                                                                                                                                                                                                                                                                   |

No 3.7 source file or test was touched.

---

## 1. Current indoor architecture and the actual calculation flow

`/indoors` is, today, the most strictly client-only surface in the product. That is not incidental: it is ADR-028.

### 1.1 The flow as built (Phase 3.1-a/3.1-b)

```
app/(app)/indoors/page.tsx            server component: page header only (i18n)
  └─ <IndoorsScreen/>                 "use client"
       ├─ useHousehold()              browser store bw.v1.household (localStorage) + bw.v1.profile
       ├─ const [hvac, setHvac]       React state, session-only, "unanswered" never coerced to "no"
       ├─ indoor-input.ts             householdToIndoorInput(household, hvac) -> IndoorInput
       │    └─ buildIndoorPlan(input) src/domain/indoor.ts   PURE: no clock, no random, no DOM, no storage,
       │                                                      no network, no model
       ├─ <IndoorNotice/>            "no indoor sensor" disclosure
       ├─ <IndoorContext/>           chips restating the *shape* of the stored answers + edit link
       ├─ <IndoorHvacQuestion/>      one session-only device question
       ├─ <IndoorPlanView plan/>     tier groups (free -> low-cost -> equipment), action cards, why lines,
       │                             source citations from the reference file
       └─ <PurifierSizing/>          room draft in React state -> roomFromDraft() -> sizePurifier({room, ach})
                                     -> CADR = volume × ACH, "arithmetic, not a measurement"
```

Nothing in that chain calls an API. `data-testid="indoors-screen"`, `"indoor-plan"`, `"indoors-sizing"` are the
existing hooks; `tests/e2e/indoors.spec.ts` already asserts the deterministic screen across five viewports.

### 1.2 The engine, precisely

`buildIndoorPlan(input: IndoorInput): IndoorPlan`

1. `indoorInputSchema.parse` — the input is closed: `kitchenExhaust ∈ {yes, sometimes, no}`, `hasPurifier: boolean`,
   `indoorSources[] ⊆` the closed source list with no duplicates and `"none"` exclusive, `sensitiveMember?: yes|no`,
   `hvac?: yes|no` (optional, so "unanswered" is not "no").
2. `buildContext` derives six booleans (`hasExhaust`, `hasCompatibleHvac`, `hasPurifier`, `burnsIndoors`, `solidFuel`,
   `sensitive`).
3. `isApplicable` decides the **set** from facts only. `sensitiveMember` is deliberately absent from it — it can
   reorder a tier and change one "why" line, never add or remove an action (ADR-028 §4).
4. Ordering: tier (free → low-cost → equipment) → reference `priority` (desc) → id (plain string compare, never
   `localeCompare`). Output is byte-identical for identical input.
5. Each action carries `id`, `tier`, `titleKey`, `whyKey`, `effort`, `minutes`, `sourceId`, and an evidence id
   `indoor.<id with "/" → "-">` (e.g. `indoor/free/reduce-indoor-burning` → `indoor.free-reduce-indoor-burning`).
6. `planActionIds(plan)` returns the ordered ids — the function the coach's permutation check needs.

`sizePurifier(input: PurifierSizingInput): PurifierSizing`

- Room validated first: missing/partial/zero/negative/non-finite/out-of-range (0.5–20 m) → `state:"unavailable"`,
  `missing:"room-dimensions"`. **No default room is invented.**
- ACH is a target, not a measurement: a finite value is clamped into 1–12; missing or non-finite uses the documented
  base `DEFAULT_ACH = 4.9`.
- `requiredCadr = round(volumeM3 × ach, 2)`, with limitations `sizing-arithmetic`, `ach-assumption`, `not-a-measurement`,
  `single-room`, and the citation `epa-air-cleaners`.

**Measured facts for this preflight** (run against the real domain, no fixtures hand-typed):

| Probe                                                                                        | Result                                                                                                         |
| -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Plan size for a rich household (exhaust yes, burning, purifier yes, HVAC yes, sensitive yes) | **7 actions**                                                                                                  |
| Plan size for exhaust yes + burning + HVAC yes + **no** purifier                             | **9 actions** (the maximum: 6 free + 2 low-cost + 1 equipment)                                                 |
| `ACH_MIN/ACH_MAX/DEFAULT_ACH`                                                                | 1 / 12 / **4.9**                                                                                               |
| `ROOM_MIN_M/ROOM_MAX_M`                                                                      | 0.5 / 20                                                                                                       |
| Server-side import of `src/domain/indoor.ts` with Node/tsx                                   | **works**: the module graph contains no `"use client"`, no `server-only`, no DOM, no storage, no `process.env` |

That last probe is the architectural pivot for this phase: the engine is a **pure shared module**, so a route handler
can run _the same function_ instead of a second implementation.

### 1.3 What does **not** exist yet

- No `POST /api/ai/indoor-coach` route (the contract, guard, fallback template, prompt file and eval cases do exist
  from Phase 3.4).
- No request contract that carries indoor inputs.
- No evidence builder that turns a plan into `indoor.*` + `rule.*` items.
- No coach card on `/indoors`, no `indoors.coach.*` copy, no `INDOOR_COACH` UI surface tests.

---

## 2. Existing domain functions and types suitable for reuse

| Symbol                                                                                                                                  | File                                              | Reused how                                                                                                                                                              |
| --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `buildIndoorPlan(input)`                                                                                                                | `src/domain/indoor.ts`                            | Called **server-side** on validated inputs; the returned plan is the only source of action ids, tiers and order                                                         |
| `planActionIds(plan)`                                                                                                                   | `src/domain/indoor.ts`                            | Builds the bundle's action list and the permutation reference in tests                                                                                                  |
| `sizePurifier(input)`                                                                                                                   | `src/domain/indoor.ts`                            | **Not called** in this phase (no room travels); the sizing _method_ facts come from its documented constants                                                            |
| `householdToIndoorInput(household, hvac)`                                                                                               | `src/features/indoors/indoor-input.ts`            | Available to the client for parity; the server receives `IndoorInput` directly and re-validates it                                                                      |
| `indoorInputSchema`                                                                                                                     | `src/contracts/indoor.ts`                         | The request body's `inputs` field, parsed twice (route and domain) with no loosening                                                                                    |
| `indoorCoachAnswerSchema` (+ JSON-Schema mirror, parity fixture)                                                                        | `src/contracts/ai/indoor-coach.ts`                | The response contract, unchanged: `opening`, `priorityOrder`, `steps[]`, `limitation`, `evidenceIds` — no field for a new action, a percentage or a CADR                |
| `guardAnswer()` indoor branch                                                                                                           | `src/services/ai/guards.ts`                       | `priorityOrder` must be a multiset permutation of `steps[].ruleId`, and every rule id must exist as `rule.<id>` in the bundle (`priority_mismatch`, `evidence_unknown`) |
| `answerWithAi()`                                                                                                                        | `src/services/ai/answer.ts`                       | The whole pipeline: rate guard → context → cache → (disabled) → schema → guards → fallback/answer                                                                       |
| `buildFallback({workflow:"indoor-coach"})`                                                                                              | `src/domain/ai-fallback.ts`                       | The deterministic, "not AI" text for this workflow (already shipped, already Hindi)                                                                                     |
| `INDOOR_SIZING_BASIS`, `INDOOR_SIZING_SOURCE`, `DEFAULT_ACH`, `SIZING_FORMULA`                                                          | `src/domain/indoor.ts`, `src/contracts/indoor.ts` | The sizing-method evidence (`4.9` ACH, "arithmetic, not a measurement", EPA citation)                                                                                   |
| `AIR_SURFACES` (`AiSurface`, `AiBadge`, `EvidenceChips`, `ScopeChip`, `AiDisclosure`, `FallbackAnswer`, `AiUnavailable`, `RefusalCard`) | `src/features/ai/*`                               | The presentation layer, unchanged (Phase 3.5)                                                                                                                           |
| `use-ai-status` (`/api/health/ready`)                                                                                                   | `src/features/ai/ai-status.ts`                    | "AI narration not configured" in this build, so no request is made                                                                                                      |

**Not reused, deliberately:** `evidenceFromTodayView` for the plan itself (its `rule.*` ids are Today's plan rules),
the Copilot `history` mechanism (the coach is one-shot), the Copilot screen (no conversation here).

---

## 3. Proposed server-derived evidence contract

The bundle is built **inside the route** from the recomputed plan. Nothing from the request becomes an item.

### 3.1 Items

| id                                    | scope    | kind             | value                                       | unit   | label                              | Source of truth                                                    |
| ------------------------------------- | -------- | ---------------- | ------------------------------------------- | ------ | ---------------------------------- | ------------------------------------------------------------------ |
| `band.current`                        | `band`   | `modelled`       | `null` (categorical)                        | `null` | the band name key                  | `getTodayResult` view — supplied **only** when the view is current |
| `indoor.<slug>` (one per action, ≤ 6) | `indoor` | `modelled`       | `null` (categorical)                        | `null` | the action's own `titleKey`        | `buildIndoorPlan(inputs)`                                          |
| `rule.<slug>` (one per action, ≤ 6)   | `rule`   | — (`AiRuleItem`) | `ruleId = <slug>`, `period: "indoor"`       | —      | —                                  | same plan                                                          |
| `indoor.sizing-ach`                   | `indoor` | `estimated`      | `4.9`                                       | `null` | "documented air-change assumption" | `DEFAULT_ACH`                                                      |
| `indoor.sizing-method`                | `indoor` | `estimated`      | `null` (categorical)                        | `null` | "CADR = volume × ACH, arithmetic"  | `SIZING_FORMULA` + `INDOOR_SIZING_BASIS`                           |
| `rule.<today-rule>` (optional, one)   | `rule`   | —                | `period: "morning"\|"afternoon"\|"evening"` | —      | —                                  | Today's plan, only when the indoor plan contains an airing action  |

Where `<slug>` is the domain's own `evidenceIdFor` output with the `indoor.` prefix removed
(`free/reduce-indoor-burning` → `free-reduce-indoor-burning`).

### 3.2 Rules encoded in the builder

1. **Cap.** The bundle carries the **first six actions of the plan in plan order** (the order the reader sees). The
   answer contract caps `priorityOrder`, `steps` and `evidenceIds` at six, and a real plan can reach nine. A cap is
   stated in the prompt and in the limitation, not hidden (`OD-3.18`).
2. **No room, no volume, no CADR, no minutes.** There is no item whose value is a room dimension or a purifier size.
   Action `minutes` are _not_ in the bundle either, so the coach cannot restate a duration the guard would then
   reject — the cards keep the durations, the coach explains why each action applies.
3. **No plan check state.** The ledger (`bw.v1.planLedger`) never enters the request, so the coach cannot learn what
   the reader marked done.
4. **No `aq.current`.** The coach may describe _today's band_ and _which of the reader's own actions relates to it_
   (via the plan's own rule ids), but it is never given an outdoor concentration to paraphrase — indoor guidance
   must not become an outdoor reading.
5. **Categorical values are `null`, never `0`.** A band name or an action is not a number. The only numeric item is
   the documented ACH assumption.
6. **Cap on `limitationCodes`** (existing `AiEvidenceItem` rule): the view's own codes, sliced to six.
7. **Determinism.** Two identical `inputs` produce a byte-identical bundle id, so the answer cache behaves exactly as
   it does for the briefing.

### 3.3 Provenance, stated plainly

Every item carries `isDemo: true`, a `resolution` (`"regional model grid"` for the band; `"household answers + cited
action library"` for the plan items), `at` = the view's effective time (or the request time when no view exists) and
limitation codes.

Two constraints were verified in the context contract rather than assumed: `limitationCodes` is
`z.array(z.string().min(2).max(48)).max(6)` (not the fixture's `LIMITATION_CODES` enum), and `resolution` is
`z.string().min(2).max(64).nullable()`. So `indoor.sizing-*` can carry the domain's own
`["sizing-arithmetic", "ach-assumption", "not-a-measurement", "single-room"]` unchanged (longest 20 chars, four items)
and the plan items can carry their two-line resolution (41 chars). `kind` is `"estimated"` for the sizing items and
`"modelled"` for the plan items, both from the existing `DATA_KINDS`.

---

## 4. Request and response schema

### 4.1 Request — `POST /api/ai/indoor-coach`

```json
{
  "language": "en",
  "style": "plain",
  "inputs": {
    "kitchenExhaust": "sometimes",
    "hasPurifier": true,
    "indoorSources": ["incense", "mosquito-coil"],
    "sensitiveMember": "yes",
    "hvac": "yes"
  }
}
```

- `.strict()` at every level, so `plan`, `actions`, `priorityOrder`, `cadr`, `volumeM3`, `room`, `roomDimensions`,
  `ach`, `question`, `history`, `household`, `aiEnabled`, `mode`, `factsId` are all `400`.
- `inputs` is `indoorInputSchema` **verbatim** (no loosening, no defaults added): the same validation the client
  already runs, and the same one `buildIndoorPlan` re-runs.
- `hvac` and `sensitiveMember` remain optional, so "unanswered" is still not "no".
- `language ∈ {en, hi}`, `style ∈ {plain, standard}`, both defaulted.
- There is **no room field and no CADR field** (`OD-3.16`). There is no consent field: presence of the request _is_
  the reader's assertion, exactly as with the Copilot household key (ADR-030).
- The body carries no id of any kind. If a caller posts an invented action id, the schema rejects it because the
  input vocabulary has no field for an action.

### 4.2 Response — one JSON document, no stream (OD-3.12 already applies)

```json
{
  "workflow": "indoor-coach",
  "generated": false,
  "fallbackUsed": true,
  "meta": { "generated": false, "fallback": true, "model": null, "promptVersion": "v2" },
  "answer": null,
  "fallback": {
    "kind": "fallback",
    "code": "AI_DISABLED",
    "workflow": "indoor-coach",
    "language": "en",
    "...": "…"
  },
  "failureCode": "AI_DISABLED",
  "code": "AI_DISABLED",
  "retryable": false,
  "bundleId": "0123456789abcdef0123456789abcdef",
  "planSummary": {
    "actionCount": 7,
    "bundleActions": 6,
    "tiers": ["free", "low-cost", "equipment"]
  }
}
```

`planSummary` is server-computed metadata (what the bundle actually covered) so the UI can say "the explanation covers
the first six of your seven steps" without trusting a client number. A generated answer replaces `answer` with the
existing `indoorCoachAnswerSchema` shape.

| Condition                                                                                                        | Status                                                              |
| ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Unknown key, bad enum, bad `indoorSources` (duplicate, `none` combined, empty array), room/CADR/id field present | `400 INVALID_INPUT`, no answer, no fallback                         |
| 7th request in a minute (bucket `indoor-coach`)                                                                  | `429` + `Retry-After` + deterministic fallback                      |
| AI disabled                                                                                                      | `200` + fallback (`AI_DISABLED`)                                    |
| Timeout, provider down, invalid output, `priority_mismatch`, `evidence_unknown`, `numeric_not_in_bundle`         | `200` + fallback with the precise code                              |
| Today's view unavailable / expired                                                                               | `200` **and still a real indoor bundle** (no band item) — `OD-3.19` |
| Valid answer                                                                                                     | `200` with `generated:true`                                         |

### 4.3 Why not "plan ids only" (the text in `PHASE_3_PLAN.md` §13)

§13 says: _"The request carries plan ids and tiers only (plus household enums if consented)."_ That was written when
the plan was assumed to be the payload. It is **weaker** than what this preflight proposes and it conflicts with the
same section's own privacy criterion 3 (household answers on the client, ids on the wire):

- ids-only means the bundle contains **client-chosen ids**. They come from a closed vocabulary and carry no number, so
  the blast radius is small — but the server could be asked to narrate a purifier purchase for a household that owns
  one, which is exactly the recommendation the engine would never make;
- inputs-only means the server **recomputes** the plan with the shipped engine and the bundle is server-derived, which
  satisfies §13's acceptance criteria 1, 2, 4 and 5 unchanged and strengthens 3.

So §13's _workflow_ is authorised; its _transport sentence_ needs an explicit amendment (`OD-3.17`). That amendment is
a documentation change to §13 and one new ADR (ADR-037), not an architecture change: the engine, guard, contract,
surface components and fallback all stay exactly as they are.

---

## 5. Household-consent and privacy assessment

### 5.1 The consent question this phase actually has to answer

The indoor plan's inputs **are** household answers: exhaust existence, purifier ownership, indoor burning sources, the
sensitive-member flag and the HVAC answer. There is no way to explain a plan without the answers that produced it.

| Option                                                                       | Behaviour                                                                                                                                                                 | Verdict                                                                                                                                                                                                                                    |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A. Require **both** consents (`aiNarration` **and** `shareHouseholdContext`) | With either off: the plan stays deterministic, the coach shows the not-AI explanation, **no request is made**. With both on: inputs travel, household context is included | **Recommended.** It is honest (the answers being shared are the answers being explained), it keeps `ai.disclosure.sent.household`'s wording true, and it makes §13 criterion 3 _stricter_ ("no request") rather than vaguer ("omits them") |
| B. Require narration only, send inputs anyway                                | The user shares household answers under a switch that says "share household context" is off                                                                               | Rejected: a consent statement that describes the opposite of the request                                                                                                                                                                   |
| C. Send plan ids only (§13 as written)                                       | No household answers travel; the server cannot verify the set                                                                                                             | Rejected for the reason in §4.3                                                                                                                                                                                                            |

### 5.2 What a request carries, and what it never carries

| Travels (both consents on, button pressed)                          | Never travels                                                                  |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| The five indoor/household enum answers + the HVAC answer            | Room length, width, height, volume or the computed CADR                        |
| The question-free workflow marker (`indoor-coach`), language, style | Plan check state (the ledger)                                                  |
| —                                                                   | Names, ages, addresses, diagnoses, accounts, `savedAt`, any `bw.v1.*` key name |
| —                                                                   | A plan, an action id, a tier or a percentage from the client                   |

The on-screen disclosure added by this phase names exactly that list, above the button, before the click
(`indoors.coach.disclosure`), and reuses `AiDisclosure`'s "never sent" column unchanged — including the line
"Room dimensions you typed for purifier sizing", which stays **true** because of `OD-3.16`.

### 5.3 Storage and logs

- No persistence: inputs live in the request body, the plan stays in React state, and the route writes nothing.
- Telemetry: the existing 12-key allowlist. The route logs `workflow:"indoor-coach"`, `outcome`, `failureCode`,
  `guardFailure`, `generated`, `cacheHit`, `model`, `language`, `promptVersion`, `evidenceCount`, `durationMs` — never
  an input, never the plan, never a room number. A route test sends `incense`, `sensitiveMember`, a room-sized number
  and an address-like string and scans the serialised events.
- Cache key: `sha256(promptVersion ¦ workflow ¦ bundleId ¦ language ¦ style)`. The bundle id is a hash of derived
  items; no input value is recoverable from it and no household word appears in a key.

---

## 6. UI integration plan

One new card on the existing screen, between the plan and the sizing calculator, in the established visual rhythm
(`DESIGN.md` §13/§14). No new page, no new navigation entry, no score, no meter, no chart.

```
/indoors
  IndoorNotice
  IndoorContext
  IndoorHvacQuestion
  IndoorPlanView          (unchanged)
  ➕ IndoorCoach          <section data-testid="indoor-coach">
  PurifierSizing          (unchanged)
```

`src/features/indoors/indoor-coach.tsx` states:

| State                                                                  | What is rendered                                                                                                                                                                                                                                                                                                  |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No household / no plan (`planState.kind !== "ready"`)                  | Nothing. There is nothing to explain, and an empty coach would be furniture                                                                                                                                                                                                                                       |
| Either consent off                                                     | `AiSurface kind="fallback"` + the not-AI explanation + one sentence saying narration is off and a link to `/settings`; **no button** and no request                                                                                                                                                               |
| Both consents on, `/api/health/ready` says not configured (this build) | The same deterministic card, with the reason stated; **no button**, no request                                                                                                                                                                                                                                    |
| Both on, model configured (future build)                               | Disclosure + `button` "Explain my plan" → pending → validated answer in `AiSurface kind="generated"` with `AiBadge` (model), `priorityOrder` rendered as the same action cards' titles in the coach's order, `steps` sentences beside them, `limitation`, and `EvidenceChips` filtered to the locally derived ids |
| Failure                                                                | Deterministic text stays; `AiUnavailable` with the reason code and a retry only when retryable                                                                                                                                                                                                                    |
| Refusal                                                                | `RefusalCard` (the fixed reason/redirect table)                                                                                                                                                                                                                                                                   |

Rules the component keeps:

1. **The tile list is the source of truth.** The coach never renders an action the plan does not contain: each
   `steps[].ruleId` is mapped back to a plan action by id, and an id that is not in the local plan is dropped (the
   guard should have caught it; the UI does not rely on that).
2. **No numbers from the model.** The only numeric item in the bundle is the ACH assumption, and the guard enforces
   it; the card renders model text as text.
3. **One live region**, on the answer, and the plan is not re-announced.
4. **The deterministic version is the floor**, not a placeholder: it lists the plan's own tiers and order, the sizing
   method and the limitation.
5. **Stop** cancels the browser request (`AbortController`), as on `/copilot`.
6. Copy is complete in EN and HI; the coach never says "measured", never names a pollutant concentration and never
   gives a health verdict.

Deterministic text lives in `src/domain/indoor-briefing.ts` (ADR-032 pattern: presentation text in `domain/`, not
`services/`), so the first paint, the post-failure render and the server fallback are the same function.

---

## 7. Files to create or modify

**Create**

| File                                       | Purpose                                                                                                                                                      |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/services/ai/indoor-coach.ts`          | `requestIndoorCoach({ inputs, language, style, view? , nowMs? })`: recompute the plan, build the bundle, one `answerWithAi` call                             |
| `src/services/ai/evidence-from-indoor.ts`  | `evidenceFromIndoorPlan(plan, view?)` → `{ evidence, rules, planSummary }` (caps, ids, categorical values, sizing method)                                    |
| `src/domain/indoor-briefing.ts`            | Deterministic explanation + `bundleIds` + the "covers the first six" sentence                                                                                |
| `app/api/ai/indoor-coach/route.ts`         | `POST`, strict body, recompute, status mapping (`400`/`429`/`200`), `no-store`                                                                               |
| `src/features/indoors/indoor-coach.tsx`    | The card, six states                                                                                                                                         |
| `tests/unit/indoor-coach-contract.test.ts` | Request schema: closed fields, rejected computed/id fields, indoor source edge cases, both-consent gating in the component                                   |
| `tests/unit/indoor-coach-evidence.test.ts` | Bundle: ≤ 6 actions, well-formed ids, rule ids match the guard's strip rule, no room/CADR/volume/minute value anywhere, sizing item exactly 4.9, determinism |
| `tests/unit/indoor-coach-screen.test.tsx`  | Component states: no plan, consent off, not configured, answer (mocked), refusal, failure/retry, chips, Hindi                                                |
| `docs/PHASE_3_8_REPORT.md`                 | Final report (after implementation)                                                                                                                          |
| `docs/PHASE_3_8_PREFLIGHT.md`              | This file                                                                                                                                                    |

**Modify**

| File                                      | Change                                                                                                                                                                                                  |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app/(app)/indoors/page.tsx`              | No change needed (client screen keeps everything); the coach is mounted inside `IndoorsScreen`                                                                                                          |
| `src/features/indoors/indoors-screen.tsx` | Render `<IndoorCoach plan={plan} hvac={hvac} />` when the plan is ready; pass the view-derived band from the server? — **no**: the band comes from the route, so the client needs only `plan` + consent |
| `messages/{en,hi}.json`                   | ~26 `indoors.coach.*` keys per locale                                                                                                                                                                   |
| `tests/e2e/indoors.spec.ts`               | Extended, or a new `tests/e2e/indoor-coach.spec.ts` (recommended: separate file, ~13 cases × 5)                                                                                                         |
| `docs/API.md`                             | §4.2 as-built for `/api/ai/indoor-coach`                                                                                                                                                                |
| `docs/AI_ARCHITECTURE.md`                 | §3 AI-3 as-built (transport, evidence, cap, consent)                                                                                                                                                    |
| `docs/ARCHITECTURE.md`                    | File inventory rows                                                                                                                                                                                     |
| `docs/SECURITY.md`                        | §5.5 (indoor inputs, no room, both consents, telemetry)                                                                                                                                                 |
| `docs/UX_FLOWS.md`                        | F3 as-built block                                                                                                                                                                                       |
| `DESIGN.md`                               | §14.7 (the coach card)                                                                                                                                                                                  |
| `docs/TESTING.md`                         | Phase 3.8 actual counts                                                                                                                                                                                 |
| `docs/PHASE_3_PLAN.md`                    | §13 status + the amended transport sentence (§4.3)                                                                                                                                                      |
| `docs/CHALLENGE_ALIGNMENT.md`             | R2 status                                                                                                                                                                                               |
| `docs/PROGRESS.md`                        | Session entry                                                                                                                                                                                           |
| `docs/ARCHITECTURE_DECISIONS.md`          | **ADR-037**: indoor inputs recomputed server-side; no room dimensions; both consents                                                                                                                    |

No dependency, no schema change to existing contracts, no change to the indoor engine, the guard, the Copilot route or
the briefing.

---

## 8. Tests and acceptance criteria

### 8.1 Acceptance criteria (mapped to the approved §13)

| #         | Criterion                                                                                                           | How it is proven                                                                                                                            |
| --------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| 1         | `priorityOrder` is a multiset permutation of the supplied plan ids; an added/removed/duplicate id falls back        | Guard already implements it; route test posts a mocked invalid answer through the env seam and asserts the fallback + `priority_mismatch`   |
| 2         | The coach lists exactly the plan's actions (no extra row)                                                           | Component test maps ids back to the local plan and asserts no unknown id renders; E2E asserts the rendered coach rows ⊆ `indoor-action` ids |
| 3         | With `shareHouseholdContext` (or `aiNarration`) off, **no request is made** and no household vocabulary is rendered | Component test + E2E: zero POSTs; the rendered deterministic text is scanned for purifier/incense/exhaust vocabulary                        |
| 4         | The limitation states "guidance, not a measurement" and "no indoor sensor"                                          | Component test on the limitation string; route test on the fallback body                                                                    |
| 5         | No `µg/m³` anywhere in coach text                                                                                   | Guard + a route test with a crafted answer containing a concentration → fallback (`numeric_not_in_bundle`)                                  |
| 6 _(new)_ | The request contains no room dimension and no CADR                                                                  | Contract test rejects `room`, `roomDimensions`, `cadr`, `volumeM3`, `ach`, `plan`, `actions`; E2E inspects the actual POST body keys        |

### 8.2 Test plan

| Suite                                      | Cases   | Assertions                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------------------------ | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `indoor-coach-contract.test.ts` (unit)     | ~14     | `inputs` is exactly `indoorInputSchema`; ten invented fields rejected; duplicate/`none`-combined sources rejected; `hvac`/`sensitiveMember` optional; language/style defaults; no id field anywhere                                                                                                                                                                                                                                       |
| `indoor-coach-evidence.test.ts` (unit)     | ~10     | Plan of 9 → 6 bundle actions in plan order; ids well-formed and unique; `rule.<slug>` matches the guard's strip rule and `period:"indoor"`; sizing item value exactly 4.9 and categorical method item; **no** numeric item that could be a room or a CADR (scan every `value` against the room vocabulary); same inputs → same bundle id; band item present only with a current view                                                      |
| `indoor-coach-route.test.ts` (integration) | ~20     | `AI_DISABLED` at 200 with exact fallback equality; **zero** client constructions and zero provider requests; Hindi; `429` + `Retry-After`; `400` for six malformed bodies; `planSummary` counts; telemetry carries no input/plan/room word; no `GET`; with the env seam: valid mocked answer, `priority_mismatch`, invented step id, `numeric_not_in_bundle`, timeout, provider 429                                                       |
| `indoor-coach-screen.test.tsx` (unit)      | ~16     | No plan → nothing rendered; either consent off → deterministic card, no button, zero fetch; not configured → same, with the reason; both on + configured → button, pending, mocked generated answer with badge + chips, unknown id dropped; refusal; failure + retry; Hindi; keyboard reachable button; single live region                                                                                                                |
| `tests/e2e/indoor-coach.spec.ts`           | ~13 × 5 | Deterministic first paint with zero POSTs; consent gating in both directions; button sends exactly `{language, style, inputs}` (no room, no cadr, no plan); disabled fallback labelled "not AI"; mocked validated answer with plan-derived chips; mocked `priority_mismatch` → fallback; `429` countdown; retry; EN + HI; axe 0 at 390/1440; no horizontal overflow at 360; the plan cards and the sizing card are unchanged by the coach |

Coverage thresholds stay 85/75/80/85; the eval dataset stays 107 cases / 25 adversarial / 12-case Hindi subset, and the
harness keeps printing `QUALITY GATES: NOT MEASURED (synthetic outputs)`.

---

## 9. New risks and mitigations

| Id       | Risk                                                                                                                                                        | Mitigation planned                                                                                                                                                                                                                                                                        |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **R-70** | The client could post a household profile it does not have (a fabricated `sensitiveMember: "no"`) and receive a plan explanation for someone else's answers | Accepted and bounded: the response only re-explains a plan the requester described; no reading, no third party, no account. The plan is recomputed from the same closed enums, so a fabricated profile yields _that profile's_ guidance — the same thing the local engine would show them |
| **R-71** | A 9-action plan is only half narrated (6), and a reader could think the rest were rejected                                                                  | `planSummary.bundleActions` + the deterministic sentence "this explanation covers the first six steps" and the limitation line; E2E asserts the sentence when `actionCount > 6`                                                                                                           |
| **R-72** | The coach could imply the plan _is_ a measurement of their rooms                                                                                            | Limitation is required by the contract, the guard forbids a concentration, and the card repeats "guidance, not a measurement" in the deterministic floor as well                                                                                                                          |
| **R-73** | Sending the sensitive-member flag widens what leaves the browser compared with the rest of the product                                                      | Gated on both consents, named in the on-screen disclosure before the click, never persisted, never logged; ADR-037 records it                                                                                                                                                             |
| **R-74** | `/indoors` becomes a second surface that consumes its own rate bucket, so an E2E suite can 429 (R-59 pattern)                                               | Separate `indoor-coach` bucket; E2E sends at most two requests per test and asserts the body, not the status, where a limit could interfere                                                                                                                                               |

Existing risks unchanged: R-2 (licence), R-34 (quality unmeasured), R-48/R-55 (in-process guards), R-52 (narrow
overflow), R-53 (`AI_ENABLED` process-wide), R-54 (structural guards), R-63 (**unresolved**), R-64 (memory retention),
R-65, R-68 (mocks ≠ evidence).

---

## 10. Owner decisions required

| Id          | Question                                                                                | Recommendation                                                                                                                                                                                                                               | If the alternative is chosen                                                                                                                                                                                                                                                                                      |
| ----------- | --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **OD-3.16** | Do room dimensions travel so the coach can explain the computed CADR?                   | **No.** The coach explains the sizing _method_ (CADR = volume × ACH, 4.9 ACH assumption, "arithmetic, not a measurement") from constants, and the CADR number stays on the device. Keeps `ai.disclosure.never.rooms` true and ADR-028 intact | Opt-in room sharing needs: a second explicit control on the sizing card, a new request field, a new disclosure line (deleting "Room dimensions" from the never-list), and a sizing evidence item — roughly **+6 files touched and +6 tests**; it also makes the request carry a genuinely identifying measurement |
| **OD-3.17** | Is the request `inputs` only (server recomputes) instead of §13's "plan ids and tiers"? | **Yes, inputs only**, with §13's transport sentence amended in the same change                                                                                                                                                               | Staying with ids-only leaves client-chosen ids in the bundle and keeps criterion 3 as "omit them"                                                                                                                                                                                                                 |
| **OD-3.18** | Cap the bundle at the first six plan actions?                                           | **Yes**, deterministic prefix in plan order, disclosed in `planSummary` and the limitation                                                                                                                                                   | Raising the answer caps to 9 means changing `indoorCoachAnswerSchema`, its JSON-Schema mirror, the parity fixture and the synthetic recordings — more risk for no reader benefit                                                                                                                                  |
| **OD-3.19** | Behaviour when Today's view is unavailable                                              | **Still answer from the indoor bundle** (no band item, no cross-reference)                                                                                                                                                                   | Falling back to `AIR_QUALITY_UNAVAILABLE` would block indoor guidance because an _outdoor_ source is stale — the indoor plan does not depend on it                                                                                                                                                                |
| **OD-3.20** | Both consents, or narration only?                                                       | **Both.** With either off: no request at all                                                                                                                                                                                                 | Narration-only would send household answers under a "do not share" household switch                                                                                                                                                                                                                               |
| **OD-3.21** | Trigger                                                                                 | **Explicit "Explain my plan" button**, never on mount                                                                                                                                                                                        | Auto-request on the `/indoors` visit would repeat the R-63 pattern on the most personal screen                                                                                                                                                                                                                    |

None of these changes an existing ADR. ADR-037 is new and only records what §7 says.

---

## 11. Implementation estimate (scope, not elapsed time)

| Stage                  | Scope                                                                                                                                                                                                 |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Contract + evidence | `evidence-from-indoor.ts` (~120 lines), `indoor-briefing.ts` (~90), `indoor-coach.ts` service (~90), route (~120): **4 new files**                                                                    |
| 2. UI                  | `indoor-coach.tsx` (~230), `indoors-screen.tsx` (+8), ~26 keys × 2 locales: **1 new component + 2 dictionary edits**                                                                                  |
| 3. Tests               | 4 new suites (~60 cases) + 1 E2E file (~13 × 5): **5 new test files**                                                                                                                                 |
| 4. Docs + ADR          | API §4.2, AI_ARCHITECTURE §3, ARCHITECTURE inventory, SECURITY §5.5, UX_FLOWS F3, DESIGN §14.7, TESTING, PHASE_3_PLAN §13, CHALLENGE_ALIGNMENT, PROGRESS, ADR-037, PHASE_3_8_REPORT: **11 documents** |
| 5. Verification        | tsc, eslint, prettier, unit+coverage, E2E (new file + `indoors.spec.ts` regression), build, screenshots, live smoke                                                                                   |

Roughly **half the size of Phase 3.7**: ~9 new source/test files versus 17, one route versus a rewritten route, no
conversation state, no streaming-adjacent concerns, and every contract already exists from Phase 3.4.

---

## 12. Blockers and confirmation

**Blockers:** none technical. Two decisions gate implementation:

1. **OD-3.16–3.21** (§10) — chiefly the room question, because it decides whether `ai.disclosure.never.rooms` changes.
2. The §13 transport amendment (§4.3) — a documentation change that the owner authorises, not an architecture change.

**Confirmed for this preflight:** `AI_ENABLED=false`, no credentials, no model-client construction, no Gemini call, no
provider request, no recorded/live evaluation, no capture, no spend, no dependency change, no source implementation, no
commit, no push, no tag, no remote, no deployment, and no work started on Phase 3.9 or 3.10. The only files changed in
this turn are `docs/PHASE_3_7_REPORT.md` (three §0 corrections) and this document.
