# Phase 3.7 Preflight — AI-2 Copilot (architecture, transport and scope review)

**Status:** **preflight complete; owner decisions recorded (2026-11-25) — still no implementation.** Phase 3.6 is
accepted and closed. Nothing in this document has been built; implementation starts only on the owner's final
go-ahead recorded in §12.
**Date:** 2026-11-25 (addendum same day) · **Project:** `D:\urban-air-quality-assistant` · **Dev server:**
`http://localhost:3201`
**Runtime:** `AI_ENABLED=false`. No model call, no credential, no capture, no provider request, no spend, no commit.

> **Owner decision record (2026-11-25).** OD-3.12 (single JSON), OD-3.13 (`today` + `community` only), OD-3.14
> (user-only history, memory only) and OD-3.15 (retire the Settings preview's network call) are **approved**.
> R-63 (the Daily Briefing's automatic upgrade) is **explicitly deferred and remains unresolved**. The prior SSE
> design is **withdrawn**. The full record is §12; the audit evidence in §2–§5 is unchanged.

Read against `AGENTS.md` §5–7, `docs/PHASE_3_PLAN.md` §12, `docs/AI_ARCHITECTURE.md` §3–11, `docs/API.md` §4,
`docs/SECURITY.md` §4–5, `docs/ARCHITECTURE_DECISIONS.md` (ADR-010, 019, 030–034), `docs/UX_FLOWS.md` F7,
`docs/TESTING.md` §3, `docs/PHASE_3_6_REPORT.md`, and the source under `app/`, `src/`, `tests/`.

---

## 1. Executive summary

Most of Copilot's hard parts are **already built**: the route, the answer contract (including refusals), the guards,
the fallback matrix, the cache, the rate guard, the telemetry allowlist, the consent store and every presentation
component the answer needs. What does not exist is the **conversation surface** and the **scope logic** — today's
route accepts a question and nothing else, derives only `today` evidence, and `/copilot` is a placeholder screen with
a disabled composer. The model path exists and is closed, so none of the work below is a generation feature.

Three findings shape the proposal:

1. **The plan's SSE assumption should be dropped.** Copilot returns a _strict JSON object_ — and the provider is
   configured with `responseMimeType: "application/json"`. A token stream would therefore emit JSON syntax, not
   prose, so a reader cannot be shown it, and the guards cannot validate a document that is still arriving. Every
   argument that made streaming attractive dissolves; the argument that it breaks the trust boundary does not.
   **Recommendation: single JSON response (Option A).**
2. **Only two scopes are derivable on the server today**: `today` (the same view the screen renders) and `community`
   (a projection of that view, per OD-3.11). `indoors` and `journeys` need facts the server does not hold — indoor
   advice is a pure client function (ADR-028) and a journey needs the reader's trip. Shipping those in 3.7 would add
   a new _fact channel from the client_, which is the one thing the AI boundary has so far never allowed.
   **Recommendation: ship `today` + `community` in 3.7, and gate `indoors`/`journeys` on two owner decisions.**
3. **One operational conflict needs a decision**: the `/settings` AI preview already posts to `POST /api/ai/copilot`
   and therefore spends the Copilot rate bucket. A real Copilot sharing a 6/min budget with a settings preview is a
   product bug waiting to be filed.

Decisions requested in this preflight: **OD-3.12** (transport), **OD-3.13** (scope set for 3.7), **OD-3.14**
(conversation history limit and lifetime), **R-63** (upgrade/request policy for consented readers).

**Outcome (2026-11-25):** OD-3.12, OD-3.13, OD-3.14 and OD-3.15 are approved, with two owner amendments — history is
**user-role only**, and a scope outside the allowlist must be **explained, never silently substituted**. R-63 was
not decided and stays unresolved. Full record in §12.

---

## 2. Phase 3.6 review item — reconciled

| Item                                                                                                             | Report said | Verified                                                                                   |
| ---------------------------------------------------------------------------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------ |
| `tests/unit/ai-briefing-route.test.ts` count in §1 (file inventory)                                              | 31 cases    | **32**                                                                                     |
| Same count in §7 (test map) and in `TESTING.md`, `AI_EVALUATION.md`, `CHALLENGE_ALIGNMENT.md`, `PHASE_3_PLAN.md` | 32          | **32**                                                                                     |
| Actual run                                                                                                       | —           | `npx vitest run tests/unit/ai-briefing-route.test.ts` → **`Tests 32 passed (32)`**, exit 0 |

Cause: the file contains 28 `it(...)` declarations, one of which is an `it.each` table that expands to five cases
(28 − 1 + 5 = 32). The inventory line was written from the declaration count; the verification lines were written
from the run.

**Documentation change made (docs only, no test touched):**

- `docs/PHASE_3_6_REPORT.md` §1: `31 cases:` → `32 cases:` (and the same correction applied to
  `docs/AI_EVALUATION.md` and `docs/CHALLENGE_ALIGNMENT.md`, which quoted 31).

No test behaviour, assertion or threshold was altered.

---

## 3. Existing implementation audit

### 3.1 What is already shipped and working (reuse, do not rebuild)

| Capability                                                                                                                                  | File                                                               | Evidence it works                                                                                                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Route skeleton, strict body, `no-store`, rate limit, disabled fallback                                                                      | `app/api/ai/copilot/route.ts`                                      | `tests/integration/ai-copilot-route.test.ts` (8 cases): `200`+`AI_DISABLED`, no client constructed, `400` on unknown keys/`aiEnabled`/`mode`/over-length, `429` + `Retry-After` on the 7th request, Hindi fallback, no `GET` export |
| Answer and refusal contract                                                                                                                 | `src/contracts/ai/copilot.ts`                                      | `tests/unit/ai-contracts.test.ts` — Zod + hand-written JSON-Schema mirror + 3 accept / 4 reject parity fixtures                                                                                                                     |
| Refusal vocabulary (10 reasons, exactly 2 redirects)                                                                                        | `src/contracts/ai/shared.ts`                                       | same                                                                                                                                                                                                                                |
| Context builder (allowlist, closed scopes, household gating, question/history caps)                                                         | `src/services/ai/context.ts`                                       | `tests/unit/ai-context.test.ts` (14)                                                                                                                                                                                                |
| Guards (schema, evidence ⊆ bundle, duplicate, foreign scope, numeric-in-bundle, unit, copilot refusal sanity)                               | `src/services/ai/guards.ts`                                        | `tests/unit/ai-guards.test.ts` (17)                                                                                                                                                                                                 |
| Fallback matrix, 8 codes × 4 workflows × 2 languages                                                                                        | `src/domain/ai-fallback.ts`                                        | `tests/unit/ai-fallback.test.ts`                                                                                                                                                                                                    |
| Pipeline (context → rate → cache → client → schema → guards → fallback, telemetry)                                                          | `src/services/ai/answer.ts`                                        | `tests/unit/ai-client.test.ts`, `ai-cache.test.ts`, `ai-rate-limit.test.ts`, `ai-telemetry.test.ts`                                                                                                                                 |
| 10-minute answer cache keyed by a hash (question is inside the hashed bundle id, never in the key)                                          | `src/services/ai/cache.ts`                                         | `ai-cache.test.ts`                                                                                                                                                                                                                  |
| Rate guard: 6/min + 200/day, bucket = workflow, no IP/cookie                                                                                | `src/services/ai/rate-limit.ts`                                    | `ai-rate-limit.test.ts` + route 429 test                                                                                                                                                                                            |
| Telemetry allowlist (12 keys)                                                                                                               | `src/services/ai/telemetry.ts`                                     | `ai-telemetry.test.ts`; copilot route test asserts "asthma" never logged                                                                                                                                                            |
| Prompt files + `SYSTEM_RULES` twin, scope/task per workflow                                                                                 | `src/prompts/v1/copilot.md`, `src/services/ai/prompt.ts`           | `tests/unit/ai-prompt.test.ts` (27, includes the two-copy equality)                                                                                                                                                                 |
| Answer presentation: `AiSurface`, `AiBadge`, `EvidenceChips`, `ScopeChip`, `AiDisclosure`, `AiUnavailable`, `RefusalCard`, `FallbackAnswer` | `src/features/ai/*.tsx`                                            | `tests/unit/ai-surfaces.test.tsx` (36) — all 10 refusal reasons have exactly 2 internal links; chips require bundle membership                                                                                                      |
| Consent (two switches, cascade, withdrawal)                                                                                                 | `src/features/settings/ai-consent.tsx`, `src/lib/consent-store.ts` | `ai-consent.spec.ts` (63), `consent-store.test.ts` (6)                                                                                                                                                                              |
| Household → AI facts mapping                                                                                                                | `toPlanHouseholdContext` in `src/domain/household.ts`              | `household.test.ts`                                                                                                                                                                                                                 |
| Model-status probe                                                                                                                          | `src/features/ai/ai-status.ts`                                     | `ai-surfaces.test.tsx`, `ai-consent.spec.ts`                                                                                                                                                                                        |
| Evaluation harness (107 cases, 25 adversarial, 12-case Hindi subset)                                                                        | `scripts/ai-eval.ts`, `src/services/ai/eval.ts`                    | `tests/ai/harness.test.ts`; prints `QUALITY GATES: NOT MEASURED (synthetic outputs)`                                                                                                                                                |

### 3.2 What is genuinely missing in 3.7

| Missing                  | Why it matters                                                                                                                                                                     |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A real Copilot screen    | `/copilot` renders a placeholder with a **disabled** `<input>` (`copilot.disabled`); there is no composer, no conversation, no suggested prompts, no scope UI                      |
| `scope` in the request   | The route accepts `question`, `language`, `style` only. `WORKFLOW_SCOPES.copilot` already allows `aq, band, rule, indoor, journey, community`, but nothing selects or narrows them |
| Conversation history     | The context builder accepts `history` (`≤ 6 × 2000`) and the cache key hashes it, but the route never sends it                                                                     |
| Household in the request | `answer.ts` hardcodes `consent: {false, false}` on the copilot route; the household can never enter a Copilot request yet                                                          |
| Community-scope evidence | Only `evidenceFromTodayView` exists; there is no builder for `community`/`cov` items                                                                                               |
| Scope honesty in the UI  | `?scope=indoors` is accepted and shown as a label, but no answer will ever use indoor facts in 3.7 — today it says nothing about that                                              |
| Copilot E2E              | There is no `tests/e2e/copilot.spec.ts`; only shell/screenshot tests touch the placeholder screen                                                                                  |
| Retry/stop controls      | Nothing to retry a failed answer or cancel a request, because nothing is requested                                                                                                 |

### 3.3 Documentation drift found during the audit

| Document                        | Claim                                                                                                                                     | Reality                                                                                                               |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `docs/PHASE_3_PLAN.md` §12      | "`src/services/ai/copilot.ts` — SSE writer", `text/event-stream` frames, `copilot-stream.test.ts`, "abort stops the stream within 200 ms" | No streaming exists; the provider is called with `generateContent` (JSON). The plan describes an option, not the code |
| `docs/API.md` §1 (format row)   | "except AI streaming (`text/event-stream`)"                                                                                               | No streaming route exists                                                                                             |
| `docs/API.md` §4.2              | `/api/ai/copilot` "streaming — planned for 3.7" with `meta/delta/final/error` frames                                                      | Planned only                                                                                                          |
| `docs/ARCHITECTURE.md`          | "`/api/ai/*` (streaming)", "answers streamed from a route handler"                                                                        | Neither route streams                                                                                                 |
| `docs/AI_ARCHITECTURE.md` §4/§6 | "telemetry + render (streamed or JSON)"; "Copilot streams `meta → delta… → final`"                                                        | Deferred in §9, but the earlier sections still read as settled                                                        |
| `docs/AI_ARCHITECTURE.md` §5    | Copilot may cite `indoor`/`journey` scopes                                                                                                | Structurally allowed; no builder exists, so nothing can produce them                                                  |

With **OD-3.12 approved as Option A (2026-11-25)**, all of these are now **corrections to be made in the
implementation**, not features: the SSE design is withdrawn rather than deferred.

---

## 4. Current architecture and data flow (as built, traced in code)

```
POST /api/ai/copilot
  body: { question ≤500, language, style }              ← strict; unknown key = 400
    │
    ├─ getTodayResult({})                               ← the ONLY facts source
    │     └─ resolveAirQualityProvider (demo fixture) → getAirQualitySnapshot
    │           → buildTodayView  ⇒ CurrentTodayView (concentration, band, peak, cleanest, plan)
    ├─ view.currency !== "current" → 200 + AIR_QUALITY_UNAVAILABLE fallback (no answer)
    ├─ evidenceFromTodayView(view)                      ← aq.current, band.current, aq.peak, aq.cleanest + rule.*
    │
    └─ answerWithAi({ workflow:"copilot", question, consent:{false,false}, … })
          ├─ checkAiRateLimit (6/min, 200/day, bucket = "copilot")
          ├─ buildAiContext → strict Zod, scopes aq|band|rule|…, household only if both consents
          │     → bundle.id = sha256(canonical JSON of the bundle)   [question is inside the hash]
          ├─ answerCacheKey(promptVersion|workflow|bundleId|language|style) → getCachedAnswer (10 min)
          ├─ getAiClient() → { status:"disabled", failureCode:"AI_DISABLED" }   ← always, in this build
          ├─ if enabled: requestGeneration(buildPrompt(bundle))  → generateContent (JSON, 8 s timeout)
          ├─ JSON.parse → guardAnswer(bundle, candidate)
          │     schema → evidence ids ⊆ bundle, no duplicates, scope allowed
          │     → every number in every string must exist in the bundle, units must match
          │     → refusal may not smuggle numbers/evidence
          ├─ success → setCachedAnswer + meta{generated:true, model}
          └─ failure → buildFallback(workflow, code, language) + AI_FAILURE_META status
```

Telemetry is written per step through `redactAiEvent` (12 allowed keys; `question`, `answer`, `prompt`,
`household`, `consent`, `ledger`, `apiKey`, `stack` are dropped even if passed).

**Client side today:** `/copilot` is a server component that reads `?scope=` and renders a client placeholder:
header with back link, scope hint (`copilot.scopeHint`), title, subtitle, an illustration, a disabled input and the
footer disclaimer. No fetch, no state, no conversation.

**Consent today:** the switches exist in `/settings` and write `bw.v1.consent` (`aiNarration`,
`shareHouseholdContext`, both default `false`, household cascades off). No copilot code reads them; the route hardcodes
`{false, false}`.

---

## 5. Proposed Copilot experience (3.7)

### 5.1 Entry and navigation

- Entry stays the top-bar sparkles (`copilot-trigger`) and the Copilot links already in Today and QuickNav — no new
  tab, no fifth primary destination (DESIGN §12).
- `/copilot?scope=today|community|indoors|journeys` keeps working. The scope chip names what the answer actually
  received.
- **Unsupported scopes are never silently substituted (owner amendment, 2026-11-25).** Opening
  `/copilot?scope=indoors` or `/copilot?scope=journeys` renders an explicit explanation that the requested scope is
  not available in this build, and offers an explicit choice: _Continue with today's air data_ or _Continue with
  Community data_. **Nothing can be submitted until the reader chooses**, and the composer stays disabled until then.
  A substituted scope without that choice would be a false provenance claim, which is worse than a missing feature.
- After the choice, the scope chip and the disclosure describe the scope that actually built the bundle — never the
  one in the URL. The chosen scope is kept in memory for that visit only.
- Full-height pushed screen (kept from today's implementation, and asserted by `shell.spec.ts`).

### 5.2 Conversation lifecycle

1. **Empty state** — three suggested questions, generated from the current facts (deterministic strings, not model
   output), plus the scope chip and the "what the assistant can see" disclosure.
2. **Ask** — composer (500-char counter, `Enter` sends, `Shift+Enter` newlines, focus returns to the composer).
3. **Pending** — the composer disables, a `role="status"` line says it is working, a **Stop** control appears.
4. **Answer** — one `aria-live="polite"` region receives the validated answer: direct answer, up to four "why"
   lines, evidence chips, limitation line, and the badge (`AI-generated` + model id, or `not AI`).
5. **Refusal** — `RefusalCard`: reason in the reader's words and two real internal links (fixed table, never model
   text as a URL). A refusal is a completed turn, not an error.
6. **Failure** — deterministic `FallbackAnswer` for this scope + `AiUnavailable` with the reason code and a retry only
   when retrying could help.
7. **Rate limit** — inline notice with the countdown from `Retry-After`, composer disabled with a reason, no error page.
8. **New conversation** — clears the client-held thread only. A reload starts empty (nothing is stored).

### 5.3 Question types the contract supports

In scope: what today looks like and means, why a plan action is first, when the cleaner window is, what a band does
and does not mean, what the sample/limitation codes mean, what changed against the previous forecast point in the
same bundle, and how a Community-coverage number should be read.

Out of scope, by contract: medical predictions or diagnoses, child-safety verdicts, street/building precision,
real-time indoor air, emissions numbers, instructions to ignore the rules, cities outside the served area, and
historical series. Each maps to a `refusal.reason`.

### 5.4 Evidence the reader sees

`ScopeChip` states the scopes supplied and whether household answers were included. `EvidenceChips` shows only ids
that are in this answer's bundle (a model-invented id renders nothing). `AiDisclosure` lists what a request would
carry and what is never sent. No prose is treated as citation.

### 5.5 Stale or unavailable data

A non-current view never reaches the model: the route answers `200` with `AIR_QUALITY_UNAVAILABLE` and no answer
(body identical in shape to briefing's). The screen shows the absence explanation and keeps the composer usable for
a retry after the data returns.

### 5.6 Household, language, retention

- Household facts travel only from the browser, only when **both** switches are on, and only as the five closed
  enums; absent means the `household` key does not exist in the bundle (not `{}`).
- Language: `en`/`hi` on every request; content must come back in that language; the fallback is always localised.
- Retention: the thread lives in React state only. No `bw.v1.*` write, no server storage, no log line. "Clear my data"
  continues to remove consent and household records and now also clears the thread on the next visit.
- Welcome/scope copy never claims the assistant measured anything indoors.

---

## 6. JSON versus SSE — the owner's decision (OD-3.12)

### 6.1 The decisive technical fact

`requestGeneration` (and the Gemini call it wraps) is configured with
`config: { systemInstruction, responseMimeType: "application/json" }`, and the answer contract is a strict object
(`directAnswer`, `why[]`, `limitation`, `evidenceIds`, or `refusal{reason, redirects}`). A token stream from that call
is a stream of **JSON syntax** — `{"directAnswer":"The next twelve hou…` — not of readable prose. Streaming it to a
reader is impossible without either (a) switching the model to unconstrained prose (which the product forbids: the
structural contract is the injection and fabrication defence), or (b) inventing a second, unstructured output mode.

The SDK does support streaming (`node_modules/@google/genai/dist/genai.d.ts:13779` —
`generateContentStream: (params) => Promise<AsyncGenerator<GenerateContentResponse>>`), so this is not a capability
gap. It is a **contract** gap: there is nothing safe to show before the document is complete.

### 6.2 Comparison

| Criterion                             | **A — single JSON**                                                                                 | **B — SSE with deltas**                                                                                                                               |
| ------------------------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Evidence validation                   | Whole document validated (schema → ids → numbers → units) **before** any render                     | Cannot validate a partial document; deltas are unvalidated text by construction                                                                       |
| Trust boundary (AGENTS §5.1, ADR-031) | Held: no unvalidated character ever reaches the DOM                                                 | Broken unless deltas are buffered invisibly — which removes the benefit                                                                               |
| Deterministic fallback                | Trivial: one response, one fallback object                                                          | Must define what happens to half a sentence when `final` fails; either the text is replaced (jarring) or kept (an unvalidated answer stays on screen) |
| Error handling                        | One status, one envelope, one reason code                                                           | Four frame types + in-band errors + transport failures + “connection died mid-answer”                                                                 |
| Client complexity                     | `fetch` → validate → render (already written in `ai-preview.tsx`)                                   | Frame parser, ordering guarantees, abort controller, reconnect policy, duplicate-submit guard                                                         |
| Accessibility                         | One `aria-live` update; a screen reader reads a complete answer                                     | Dozens of announcements, or `aria-live="off"` during streaming plus one announcement at the end (i.e. the same UX as A, with more code)               |
| Mobile reliability                    | Request either completes or fails; fallback is intact                                               | Mid-stream disconnect leaves a partial answer that cannot be retried idempotently without re-asking                                                   |
| Testability                           | Deterministic: mock one JSON body                                                                   | Needs a frame-by-frame harness, timing tests, abort races                                                                                             |
| Performance                           | Reader sees deterministic content immediately, then the answer replaces it (same trick as briefing) | Faster _first character_ of JSON, which cannot be shown; no real saving                                                                               |
| Security/privacy                      | Same as today; one server-side call                                                                 | Adds an open connection per reader (per-stream timeout accounting), and server-side abort bookkeeping; no new data exposure                           |
| Future providers                      | Contract-shaped, so any provider that returns JSON works                                            | Ties the product to a provider that streams JSON-structured output                                                                                    |
| Cost to build                         | ~0 new transport code                                                                               | New `requestGenerationStream`, abort propagation, frame protocol, tests, docs                                                                         |

### 6.3 Option C (for completeness): pseudo-stream a validated answer

Validate the whole answer, then reveal it in sentence blocks every ~200 ms. It keeps the trust boundary and looks
alive, but it is animation, not latency: the reader waits exactly as long for the full answer. **Recommendation:
do not build it.** It adds a timer, motion and a reduced-motion path for no user benefit, and it makes the answer's
arrival harder to assert in tests.

### 6.4 Recommendation

**Option A — single JSON response, validated in full, `200` for handled failures.**

1. The contract is a JSON object; only a complete document is safe to show.
2. Perceived latency is already solved the way briefing solved it: show the deterministic answer/fallback first.
3. Every acceptance criterion the plan wrote for streaming ("chips only after `final`") is satisfied trivially, and
   the one criterion that matters ("no unvalidated text on screen") is the default instead of an achievement.
4. It is the same transport as briefing, so there is one failure ladder and one test idiom — with the status-code
   difference already documented in ADR-034.

**Trade-off accepted:** a slow model means no text until the answer is done. Mitigations: a visible working state, a
Stop control, and a deterministic answer already on screen for the `today` scope.

### 6.5 The decision, and its outcome

> **OD-3.12 — Copilot transport.** Approve Option A (single JSON, `200` for handled failures, no SSE) and let the
> plan's streaming design be withdrawn, **or** choose Option B and accept that partial model text will be displayed
> before validation (or that streaming will be buffered and therefore invisible).

**APPROVED — Option A (2026-11-25).** One JSON response, no SSE, no `text/event-stream`, no pseudo-streaming and no
typing animation. The complete response is validated before any generated content renders; handled failures are
`200` with the deterministic fallback envelope; invalid requests are `400`; the rate guard is `429` with
`Retry-After`. **The previous SSE design is withdrawn**, and `PHASE_3_PLAN.md` §12, `API.md` §1/§4.2,
`ARCHITECTURE.md` and `AI_ARCHITECTURE.md` §4/§6 must be corrected during implementation (they are listed in §3.3).

---

## 7. Proposed API contract (`POST /api/ai/copilot`, as built in 3.7 under Option A)

**Request** (`.strict()`; unknown key → `400 INVALID_INPUT`):

```json
{
  "question": "string, 2–500 chars",
  "scope": "today" | "community",            // build allowlist; others → 400 SCOPE_UNAVAILABLE-style detail
  "language": "en" | "hi",                    // default "en"
  "style": "plain" | "standard",              // default "standard"
  "history": [{ "role": "user", "text": "…≤2000" }],   // ≤ 6 entries, optional; user role ONLY
  "household": { "sensitiveMember": true, "indoorCombustion": false, "hasPurifier": false,
                 "kitchenExhaust": "sometimes", "focus": "outdoor" }   // optional; both consents only
}
```

No field exists for a concentration, band, threshold, source id, rule definition, forecast point or AQI. `history` is
the reader's own previous questions; it can carry anything they typed, so it is treated exactly like `question`:
hashed into the bundle id, never logged, never persisted.

**History is user-role only (owner amendment, 2026-11-25, OD-3.14).** The schema accepts `role: "user"` and
**rejects `role: "assistant"` with `400 INVALID_INPUT`**, one regression test per direction:

```ts
historyRoleSchema = z.literal("user"); // an assistant entry fails the body parse, before any bundle exists
```

Rationale: a client can fabricate an assistant turn, and text that the app itself appears to have said is the most
persuasive context a model can receive (R-67). The browser still renders earlier assistant answers in the visible
thread — that is presentation, not input — but those answers are never sent back as trusted history. The current
`question` stays a separate field with its existing 2–500 character validation, so a reader's first question is never
miscounted as history.

**Success (200, `no-store`)** — one envelope, three possible bodies:

```json
{
  "workflow": "copilot",
  "generated": true,
  "fallbackUsed": false,
  "meta": {
    "generated": true,
    "fallback": false,
    "model": "gemini-3.8-flash",
    "promptVersion": "v2"
  },
  "answer": {
    "directAnswer": "…≤400",
    "why": ["…≤220", "…"],
    "limitation": "…≤200",
    "evidenceIds": ["aq.current", "rule.ventilate_before_peak"]
  },
  "fallback": null,
  "failureCode": null,
  "code": null,
  "retryable": false,
  "bundleId": "…",
  "factsId": "…",
  "scope": "today"
}
```

A refusal is `generated:false, failureCode:"AI_REFUSED"` with `answer: { "refusal": { "reason": "…", "redirects":
["…","…"] } }` and a `200` — the same shape `RefusalCard` already renders. A handled failure is
`generated:false, fallbackUsed:true`, `answer:null`, a full `fallback` object and its own reason code.

| Status  | When                                                                                                                                                      |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **400** | unknown key, bad enum, over-length question/history, a history entry whose `role` is not `user`, `scope` outside the build allowlist, malformed household |
| **429** | 7th request in a minute for the `copilot` bucket, or the daily budget is spent; `Retry-After` set                                                         |
| **200** | everything else, including `AI_DISABLED`, timeout, invalid output, guard rejections, refusal and source unavailable                                       |

`factsId` is not part of the Copilot body: unlike briefing there is no screen-ful of facts to identify, and the
question is the identity. If the owner prefers symmetry with briefing, an optional `factsId` can be added later
without breaking the contract (it would be a `.strict()` addition, so it needs the same owner decision as any body
change).

---

## 8. File-by-file implementation plan

### 8.1 Reuse unchanged (no edit)

`src/contracts/ai/{shared,copilot,briefing}.ts` · `src/contracts/errors.ts` · `src/services/ai/{context,guards,answer,
cache,rate-limit,telemetry,client,prompt,evidence-from-view}.ts` · `src/domain/ai-fallback.ts` ·
`src/features/ai/{ai-badge,ai-surface,ai-disclosure,evidence-chips,scope-chip,refusal-card,fallback-answer,
ai-unavailable,ai-status}.tsx` · `src/lib/{consent-store,navigation,canonical-json}.ts` · `src/prompts/v1/copilot.md`
(minor scope wording only, see 8.2) · `tests/integration/ai-copilot-route.test.ts` (extended, not replaced).

### 8.2 Required Phase 3.7 changes

| #   | Path                                                                                   | N/M         | Purpose                                                                                                                                                                                                                                                             | Reuses                                                                        | Contract change                                               | Security / privacy                                                                          | Tests                                                                                                                                        |
| --- | -------------------------------------------------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `src/contracts/ai/copilot.ts`                                                          | M           | Add `copilotRequestSchema` (question, `scope`, language, style, **`history` with `role: z.literal("user")`**, household) and `COPILOT_SCOPES = ["today","community"]` for the build; keep the answer/refusal schemas untouched                                      | existing `refusalSchema`, `evidenceIdSchema`                                  | **Additive**: a request schema, no change to the answer shape | Narrows what may be sent; **rejects `assistant` history entries** (R-67); no new fact field | `tests/unit/copilot-contract.test.ts` (new)                                                                                                  |
| 2   | `src/services/ai/evidence-from-brief.ts`                                               | N           | Derive `community.trend`, `cov.rationale`-style items from the existing community brief (same today view)                                                                                                                                                           | `getCommunityBrief`, `evidenceFromTodayView`                                  | none (ids use the existing `community`/`cov` scopes)          | Facts still server-derived                                                                  | `tests/unit/copilot-scopes.test.ts` (new)                                                                                                    |
| 3   | `src/services/ai/copilot.ts`                                                           | N           | `requestCopilot(input)`: scope → bundle (today or community), household gating, `answerWithAi` call                                                                                                                                                                 | the whole pipeline                                                            | none                                                          | One place decides which scopes exist                                                        | same file as #2                                                                                                                              |
| 4   | `app/api/ai/copilot/route.ts`                                                          | M           | Accept `scope`/`history`/`household`; validate scope against the build allowlist; **reject an `assistant` history entry with `400`**; keep `no-store`, `429` and the disabled path; return `fallbackUsed`/`scope`                                                   | existing route body                                                           | envelope gains `fallbackUsed` + `scope`                       | Body stays closed; no enable path; forged assistant turns fail the parse (R-67)             | `tests/integration/ai-copilot-route.test.ts` (extend from 8 to ~22)                                                                          |
| 5   | `src/prompts/v1/copilot.md` + `CHANGELOG.md` + `AI_PROMPT_VERSION` → `v2`              | M           | State the two available scopes, the history rule and that a refusal must not be paired with a guess                                                                                                                                                                 | existing prompt twin test                                                     | prompt version bump (cache keys change, which is correct)     | none                                                                                        | `tests/unit/ai-prompt.test.ts` (extend)                                                                                                      |
| 6   | `src/features/copilot/use-copilot.ts`                                                  | N           | Thread state machine: `idle → asking → answered/refused/failed/rate-limited`, client-side validation of the envelope, abort on unmount, no persistence                                                                                                              | `ai-preview.tsx` envelope reader, `useAiStatus`, `useConsent`, `useHousehold` | none                                                          | Nothing written to storage                                                                  | `tests/unit/copilot-screen.test.tsx` (new)                                                                                                   |
| 7   | `src/features/copilot/copilot-screen.tsx`                                              | M (rewrite) | Keep header/route/full-height; add empty state, thread, scope chip, disclosure, and the **unsupported-scope panel** (explicit explanation + _Continue with today's air data_ / _Continue with Community data_; composer disabled until a choice is made)            | `AiSurface`, `AiBadge`, `ScopeChip`, `AiDisclosure`                           | none                                                          | Scope honesty: the chip names the scope that built the bundle, never the URL                | component tests + E2E                                                                                                                        |
| 8   | `src/features/copilot/{conversation,composer,suggested-prompts,rate-limit-notice}.tsx` | N           | Thread list, 500-char composer (Enter/Shift+Enter, focus return), three fact-derived suggestions, 429 countdown                                                                                                                                                     | `Button`, existing type scale                                                 | none                                                          | Question never logged                                                                       | component + E2E                                                                                                                              |
| 9   | `src/features/copilot/answer-view.tsx`                                                 | N           | Assembles one answer: `AiSurface` + badge + `EvidenceChips` + limitation; refusal → `RefusalCard`; failure → `FallbackAnswer` + `AiUnavailable`                                                                                                                     | 8.1 components                                                                | none                                                          | Model text never becomes a link or a number source                                          | component + E2E                                                                                                                              |
| 10  | `messages/{en,hi}.json`                                                                | M           | `copilot.*` expansion (~34 keys: empty state, suggestions, composer, working, stop, retry, rate limit, refusal headings, **unsupported-scope title/body and both continue actions**)                                                                                | existing key conventions                                                      | none                                                          | Copy states what is and is not available, in both languages                                 | i18n parity test                                                                                                                             |
| 11  | `tests/e2e/copilot.spec.ts`                                                            | N           | 12 cases × 5 viewports, `page.route` only                                                                                                                                                                                                                           | `briefing.spec.ts` idiom                                                      | none                                                          | Asserts no `bw.v1` in any body                                                              | itself                                                                                                                                       |
| 12  | `src/features/ai/ai-preview.tsx` (+ `messages`)                                        | M           | **OD-3.15:** remove the `POST /api/ai/copilot` call entirely; render a static, locally composed example labelled _example, not generated output_; keep the consent explanation                                                                                      | `AiSurface`, `AiBadge kind="fallback"`, existing copy                         | none — the preview stops being a caller                       | No request, no client, no rate-bucket spend from `/settings`; resolves R-66                 | `tests/unit/ai-surfaces.test.tsx` (rewrite the 3 preview cases), `tests/e2e/ai-consent.spec.ts` (its request-boundary case moves to Copilot) |
| 13  | Docs                                                                                   | M           | `API.md` §4.2 as built, `AI_ARCHITECTURE.md` §3/§4/§6 transport correction, `PHASE_3_PLAN.md` §12 as-built, `UX_FLOWS.md` F7, `DESIGN.md` §14.6, `SECURITY.md` §5.4, `TESTING.md`, `PROGRESS.md`, `ARCHITECTURE.md`, ADR-035 (transport), ADR-036 (scope allowlist) | —                                                                             | —                                                             | —                                                                                           | prettier/lint only                                                                                                                           |

### 8.3 Optional, deferred (not in 3.7)

- **`indoors` scope — deferred by OD-3.13.** Needs a decision on whether the indoor plan may be computed server-side
  inside an AI request; ADR-028 currently says the plan is a pure client function and there is no indoor endpoint.
- **`journeys` scope — deferred by OD-3.13.** Needs a client-sent trip in the body; the engine would recompute, but
  that is a new fact channel from the browser.
- Conversation persistence (contradicts "no account, no server copy" unless a local decision is made).
- ~~Pseudo-streaming (Option C)~~ — **withdrawn with OD-3.12**; no typing animation either.
- ~~A `/settings` preview that stops sharing the `copilot` rate bucket~~ — **promoted to required (OD-3.15, row 12 of
  §8.2)**, so R-66 is resolved by design rather than deferred.

### 8.4 Explicitly out of scope

Phase 3.8 (indoor coach), 3.9 (what-if), 3.10 (settings/methodology v2), any Community AI workflow (OD-3.11), any
live provider, any capture, any dataset change, any new dependency, R-52, and any change to the Journey, Indoors or
Community screens beyond the copy needed to describe their Copilot scope honestly.

---

## 9. Security and privacy review

| Question                                       | Answer under the proposal                                                                                                                                                                                                            |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Does the client gain a way to inject a fact?   | No. The body has no air-quality field; evidence is derived server-side for the selected scope. `history` is the reader's own text and is hashed into the bundle id, never into evidence                                              |
| Can a request enable a model?                  | No. `AI_ENABLED` is read only in `src/lib/env.ts` and `src/services/ai/client.ts`; the route body is closed and tested against `aiEnabled`/`mode`                                                                                    |
| Can the scope widen what the model sees?       | Only within `WORKFLOW_SCOPES.copilot` and only to scopes the build can derive. 3.7 ships 2 of the 4 allowed, and the UI cannot substitute one silently — an unavailable scope is explained and requires an explicit choice (OD-3.13) |
| Can a forged assistant turn enter the context? | **No.** The body's history schema is `role: z.literal("user")`; an `assistant` entry is `400` before any bundle exists. The visible thread is presentation only (R-67)                                                               |
| Household                                      | Both consent switches, five closed booleans/enums, absent (not `{}`) otherwise; never echoed in a response; never logged                                                                                                             |
| Question/history                               | In the prompt, in the hash, in the client's memory — never in a log, a cache key, a `localStorage` key or a URL                                                                                                                      |
| Telemetry                                      | Unchanged 12-key allowlist; the route test asserts a question containing "asthma" leaves no trace                                                                                                                                    |
| Response rendering                             | Text nodes only; no markdown, no HTML, no model-supplied link. `RefusalCard` uses a fixed internal table                                                                                                                             |
| Rate limiting                                  | 6/min + 200/day per workflow bucket, in-process (R-48/R-55 documented, not hidden). `429` carries `Retry-After`                                                                                                                      |
| CSP                                            | `connect-src 'self'` already permits the same-origin `fetch`; nothing new is needed (and nothing would be needed for SSE either)                                                                                                     |

**Residual privacy risk:** a Copilot thread is the most sensitive surface in the product, because readers type
symptoms and family details (A4 in `docs/SECURITY.md`). It stays in memory, and the refusal path is what handles a
medical question — but a reader can still type a diagnosis-shaped sentence into a `why` line. The mitigation is that
nothing is stored, nothing is logged, and the answer must refuse rather than analyse.

**Untrusted conversation text (R-67).** Two different trust levels are kept apart on purpose:

| Content                   | Where it lives                                     | Trusted as context?                                                |
| ------------------------- | -------------------------------------------------- | ------------------------------------------------------------------ |
| The reader's questions    | browser memory; sent as `history` (`role: "user"`) | Yes — it is the reader's own input, and it is bounded (≤ 6 × 2000) |
| Earlier assistant answers | browser memory, rendered in the thread             | **No** — never sent back as history; a client could fabricate them |
| The current question      | request `question`, 2–500 chars                    | Yes, and separately from history                                   |

A server that accepted `role: "assistant"` entries would let a caller insert text the app appears to have said, which
is the most persuasive possible prompt content. The literal-role schema closes that. The controls are only claimed as
mitigated once the implementation and the rejection tests exist (§10).

---

## 10. Test and accessibility plan

### 10.1 New and extended tests

| File                                                   | Status          | Covers                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------------------------------------ | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/unit/copilot-contract.test.ts`                  | new             | request schema: scope enum, question caps (2–500), history caps (6 × 2000), unknown key rejection, household shape; **`role: "user"` accepted and `role: "assistant"` rejected at the schema level**; answer/refusal parity fixtures unchanged                                                                                                                                                                                                                                                                                                                        |
| `tests/unit/copilot-scopes.test.ts`                    | new             | `today` bundle ids; `community` bundle ids from the same view; a scope outside the allowlist is refused; no bundle ever contains an `indoor.`/`journey.` id in 3.7                                                                                                                                                                                                                                                                                                                                                                                                    |
| `tests/unit/copilot-screen.test.tsx`                   | new             | composer caps + keyboard, focus return, pending/answered/refused/failed/rate-limited states, chips appear only with a validated answer, **unsupported-scope panel: explanation rendered, composer disabled until a continue action is chosen, chosen scope displayed instead of the URL scope**, EN + HI labels                                                                                                                                                                                                                                                       |
| `tests/integration/ai-copilot-route.test.ts`           | extend 8 → ~22  | disabled path unchanged; unknown key/`aiEnabled`/over-length/history cap → `400`; **an `assistant`-role history entry → `400 INVALID_INPUT` with no bundle and no fallback answer; a `user`-role entry → `200`**; scope outside allowlist → `400`; household accepted and never echoed; `429` + `Retry-After`; refusal envelope; Hindi; no client construction; no `GET`; telemetry excludes question **and history**; `fallbackUsed` present                                                                                                                         |
| `tests/e2e/copilot.spec.ts`                            | new (14 × 5)    | empty state + three suggestions; ask → deterministic fallback with "not AI"; mocked validated answer with badge + chips; mocked refusal with two links; mocked timeout → fallback + retry; mocked `429` → countdown, no error page; chips absent until the whole answer validates; no `bw.v1` in a request body; **`?scope=indoors` and `?scope=journeys` show the explanation and cannot submit until a continue action is chosen**; the request body's `history` contains only `user` entries; EN + HI; axe 0 at 390/1440; no request on first paint while disabled |
| `tests/unit/ai-surfaces.test.tsx`                      | rewrite 3 cases | the Settings preview no longer fetches: it renders a static example labelled "example, not generated output", and no `fetch` occurs when narration is on                                                                                                                                                                                                                                                                                                                                                                                                              |
| `tests/unit/ai-guards.test.ts` / `ai-fallback.test.ts` | unchanged       | already cover copilot numeric/unit/evidence/refusal guards and the fallback matrix                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |

Coverage thresholds stay **85 / 75 / 80 / 85**. The dataset stays **107 cases / 25 adversarial / 12-case Hindi subset**,
and the harness keeps printing `QUALITY GATES: NOT MEASURED (synthetic outputs)`.

### 10.2 Accessibility specifics

- One `aria-live="polite"` region per answer; the pending state uses `role="status"` and is not a second live region.
- The unsupported-scope panel is a labelled `section` with a heading, the reason, and two real buttons; keyboard focus
  moves to its first button when the panel replaces the composer, and the composer returns focus to its input after a
  choice. In Hindi the two actions are localised, not transliterated.
- Composer: labelled input, visible 500-char counter (`aria-describedby`), `Enter` sends, `Shift+Enter` newlines,
  focus returns to the input after send and after Stop.
- The thread is an `<ol>`; each turn is a labelled `<li>`; user turns are not announced again when an answer arrives.
- Refusal and fallback are not modals and do not trap focus; axe at 390/1440 in EN and HI, plus a keyboard-only path.
- Reduced motion: no typing animation (a direct consequence of Option A).

---

## 11. Open risks

| Id             | Risk                                                                                                                                                                                                                       | Status after this review                                                                                                                                                                                                                                                                                                                                                   |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R-34           | Model quality on refusals is unmeasured                                                                                                                                                                                    | **Open.** Cannot be measured without a capture (ADR-031)                                                                                                                                                                                                                                                                                                                   |
| R-35           | SSE in Next route handlers (buffering, aborts)                                                                                                                                                                             | **Closed by decision**: OD-3.12 approved Option A, so no SSE path is built                                                                                                                                                                                                                                                                                                 |
| R-48 / R-55    | Rate guard and cache are process-local                                                                                                                                                                                     | **Open, documented.** A second instance has its own budget                                                                                                                                                                                                                                                                                                                 |
| R-53           | `AI_ENABLED` is process-wide                                                                                                                                                                                               | **Open, documented**                                                                                                                                                                                                                                                                                                                                                       |
| R-54           | Guards are structural; digit-free unsafe prose can pass                                                                                                                                                                    | **Open.** This is exactly the Copilot risk; refusal is the mitigation, unmeasured                                                                                                                                                                                                                                                                                          |
| R-56           | Invariants exist twice (`system.md` + `SYSTEM_RULES`)                                                                                                                                                                      | **Mitigated** by the prompt twin test                                                                                                                                                                                                                                                                                                                                      |
| R-57           | The disabled route still consumes the rate budget                                                                                                                                                                          | **Open.** With a real Copilot it matters more, because the UI will call it per question                                                                                                                                                                                                                                                                                    |
| R-58           | A saved preference reads as activation                                                                                                                                                                                     | **Mitigated** in 3.5 (copy + test); Copilot adds a _working_ surface, so the copy must say the narrator is unconfigured in this build                                                                                                                                                                                                                                      |
| R-59           | E2E shares one in-process rate bucket                                                                                                                                                                                      | **Open (test-only).** Carried forward unchanged                                                                                                                                                                                                                                                                                                                            |
| R-61           | Client-held `factsId` could describe facts the reader is not looking at                                                                                                                                                    | **Mitigated** (route recomputes; mismatch `400`). Not extended to Copilot, which has no `factsId`                                                                                                                                                                                                                                                                          |
| R-62           | Briefing returns `200` for handled failures while Copilot maps statuses                                                                                                                                                    | **Open, deliberately documented** (ADR-034). Option A makes Copilot match briefing, which _simplifies_ this risk — a change of behaviour the owner should approve with OD-3.12                                                                                                                                                                                             |
| R-63           | One upgrade request per Today visit for a consented reader with a configured model                                                                                                                                         | **UNRESOLVED — owner decision required.** Copilot inherits the same question per _question sent_, which is expected, but the briefing's silent upgrade remains undecided                                                                                                                                                                                                   |
| **R-64** (new) | The Copilot thread holds the reader's typed questions in memory                                                                                                                                                            | Bounded by the session, never persisted; a reload clears it                                                                                                                                                                                                                                                                                                                |
| **R-65** (new) | A scope chip could imply evidence that the build cannot supply                                                                                                                                                             | Build allowlist `[today, community]` plus explicit copy for other scopes; asserted in a component test                                                                                                                                                                                                                                                                     |
| **R-66** (new) | The `/settings` AI preview shares the `copilot` rate bucket, so six preview clicks can lock a reader out of Copilot for a minute                                                                                           | **Resolved by design (OD-3.15), pending implementation verification.** The preview's `POST /api/ai/copilot` is retired and replaced by a static, locally rendered example labelled as such; it spends no bucket, builds no client and makes no request. The risk closes when the rewritten preview test proves zero `fetch` calls                                          |
| **R-67** (new) | A client can fabricate `role: "assistant"` history entries, presenting forged text as something the app already said. Believing it would undermine conversation integrity at the point where the model is most suggestible | **Mitigated in design, open until implemented and proven.** History schema accepts `role: "user"` only; an `assistant` entry is `400` before a bundle exists; earlier assistant answers are rendered but never sent back; browser-held conversation text is never presented as verified fact. Closes only when the contract, route and E2E rejection tests are green (§10) |

---

## 12. Owner decisions — as recorded (2026-11-25)

The table below was written as a request. It is now the **record**: every row is either approved (with the owner's
amendments) or explicitly deferred. Nothing here was implemented in this addendum.

| Id                 | Decision                                                  | Owner's answer                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Status                            | Blocks                                                   |
| ------------------ | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | -------------------------------------------------------- |
| **OD-3.12**        | Copilot transport: single JSON (A) or SSE (B)             | **Option A approved.** One JSON response; no SSE, no `text/event-stream`, no pseudo-streaming, no typing animation. The complete response is validated before any generated content renders. Handled failures `200` + deterministic fallback envelope; invalid requests `400`; rate limit `429` + `Retry-After`. **The prior SSE design is withdrawn**                                                                                                                                                                                                                              | **Approved**                      | The whole slice; also the doc corrections listed in §3.3 |
| **OD-3.13**        | Scope set for 3.7                                         | **`today` + `community` only.** `indoors` and `journeys` deferred. No new client-supplied factual fields: facts are recomputed or derived server-side from existing approved services. Community evidence uses the existing Community brief over the same grounded Today data — no new provider, no scraping, no independent Community AI workflow                                                                                                                                                                                                                                  | **Approved**                      | Contract, service, UI copy, tests                        |
| **OD-3.14**        | Conversation history                                      | **Approved with a security modification.** Browser memory only; ≤ 6 preceding **user** messages × 2000 chars; cleared on reload and on clearing the conversation; never in `localStorage`/`sessionStorage`/IndexedDB/cookies/server storage; never logged or telemetered; sent only as bounded user-provided context. **The API history schema accepts `role: "user"` only and rejects `role: "assistant"` with `400`.** The browser may render earlier assistant answers, but must not send them as trusted history. The current question stays separate with its 2–500 validation | **Approved (amended)**            | Contract, route, composer, tests                         |
| **OD-3.15**        | Settings AI preview                                       | **Approved.** When 3.7 ships, the preview's `POST /api/ai/copilot` is retired and replaced by a static, locally rendered demonstration labelled as an example, not generated output. It must not consume the Copilot bucket, construct a client or contact a provider                                                                                                                                                                                                                                                                                                               | **Approved**                      | `ai-preview.tsx` rewrite, 3 component tests, R-66        |
| **R-63**           | The Daily Briefing's automatic upgrade-on-visit behaviour | **Not decided — explicitly deferred.** Copilot UI work does not authorise model use, and this risk must not be closed by inference                                                                                                                                                                                                                                                                                                                                                                                                                                                  | **UNRESOLVED**                    | Nothing in 3.7; it stays open in the register (§11)      |
| **Prompt version** | Bump `AI_PROMPT_VERSION` to `v2`                          | Required by OD-3.12/3.13: the transport, the two scopes and the user-only history rule all change the prompt and therefore the cache keys                                                                                                                                                                                                                                                                                                                                                                                                                                           | **Approved as part of the above** | Cache keys, eval fixture `promptVersion`s, recordings    |

**Amendments the owner added beyond the preflight's recommendations**

1. **History is user-role only** (§7, §9, R-67) — the preflight had proposed `role: "user" | "assistant"`; that is
   withdrawn.
2. **Unsupported scopes are never silently substituted** (§5.1) — the preflight proposed mapping an unavailable
   `?scope=` onto `today` facts with a note; the owner requires an explicit explanation plus an explicit continue
   action before anything can be submitted.
3. **The Settings preview is retired, not merely re-bucketed** — R-66 is resolved by removing the request, which is
   simpler than adding another rate-limiter bucket.

**What is still required before implementation starts:** the owner's final go-ahead after reviewing this addendum.
No other decision is outstanding for the slice itself.

---

## 13. Proposed acceptance criteria (for the implementation phase, not this document)

1. `/copilot` is a working conversation: ask → validated answer with badge, evidence chips and limitation; no
   placeholder composer remains.
2. Exactly one `aria-live="polite"` region receives answers; focus returns to the composer after send and after Stop.
3. In this build the route returns `200` + `AI_DISABLED` fallback for every scope, and the page makes **no** AI
   request on first paint.
4. With a mocked validated response, the badge shows the model id from `/api/health/ready`; with a mocked malformed
   response, the deterministic fallback stays and the reason code is shown.
5. A mocked refusal renders `RefusalCard` with the reason and exactly two working internal links, and is a `200`.
6. `scope=community` answers cite only `community`/`cov`/`aq`/`band` evidence; the route refuses any scope outside
   `today|community` with `400`, and no bundle in 3.7 contains an `indoor.` or `journey.` id.
7. **Unsupported scopes are never silently substituted**: `?scope=indoors` and `?scope=journeys` render an explicit
   explanation with two continue actions, the composer cannot submit until one is chosen, and the scope chip plus the
   disclosure then describe the chosen scope — in English and Hindi.
8. Household facts appear in a request only with both switches on; the disclosure matches the body.
9. No `bw.v1.*` value appears in any request body, and neither the question nor the history appears in telemetry or in
   any log line (asserted on both).
10. **History is user-only**: the schema accepts `role: "user"`, an `assistant` entry is `400 INVALID_INPUT` at the
    route, and the request body the browser sends carries no assistant-role entry even after several turns. History is
    capped at 6 × 2000, lives in memory only, and is gone after a reload (asserted by snapshotting storage before and
    after).
11. **The Settings preview is static**: it renders an example labelled as an example, makes zero `fetch` calls with
    narration on, spends no rate bucket and constructs no client.
12. Rate limit: a `429` renders an inline countdown with the composer disabled, and no global error page.
13. English and Hindi are complete, with identical key sets and a localised fallback.
14. axe: 0 serious/critical at 390 and 1440 in both locales; keyboard-only completion of the whole flow, including the
    unsupported-scope choice.
15. `npm run verify`-equivalent gates pass with coverage ≥ 85/75/80/85, the dataset unchanged, and the harness still
    printing `QUALITY GATES: NOT MEASURED (synthetic outputs)`; R-67's controls are proven by the rejection tests
    before the risk is marked mitigated.

---

## 14. Work that must not start without approval

The decisions in §12 are approved, but **implementation is still gated on the owner's final go-ahead**. Until then:

- **No Copilot implementation of any kind** — service, route body, contract addition, screen, composer, messages,
  tests. A one-line change to the route body counts.
- **No half-measures that pre-empt the slice**: do not add `scope` to the route "just to test it", do not add the
  request schema without the screen, do not bump `AI_PROMPT_VERSION`, and do not retire the Settings preview early.
- **No model use**: `AI_ENABLED=false` stays. No credential, no client construction, no Gemini call, no recorded or
  live evaluation, no capture, no spend. Approving the Copilot UI does not authorise a narrator.
- **No `assistant`-role history anywhere** — not in a schema draft, not in a test fixture, not as a "temporary"
  acceptance. R-67 stays open until the rejection tests exist.
- **No silent scope substitution** — the `today` fallback for an unknown `?scope=` is withdrawn; the explicit
  explanation plus continue action is the only permitted behaviour.
- **No dataset change**: 107 cases, 25 adversarial, 12-case Hindi subset, quality still `NOT MEASURED`.
- **No scope creep**: Phase 3.8 (indoor coach), 3.9 (what-if), 3.10 (settings/methodology v2), a Community AI
  workflow, an `indoors`/`journeys` Copilot scope, or streaming of any kind.
- **No infrastructure changes**: no new dependency, no live provider, no change to the rate-limit architecture, no
  R-52 fix, no commit/push/tag/deploy.
- **R-63 stays untouched**: no change to the Daily Briefing's automatic upgrade while the owner has not decided.

---

## 15. Commands run for this preflight, and their results

| Command                                                                                                                                                                                                                                                                                                                                                                                    | Result                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| `grep -c "it(" tests/unit/ai-briefing-route.test.ts`                                                                                                                                                                                                                                                                                                                                       | `28` declarations                                                               |
| `npx vitest run tests/unit/ai-briefing-route.test.ts`                                                                                                                                                                                                                                                                                                                                      | **`Tests 32 passed (32)`**, exit 0                                              |
| `cat`/`sed`/`grep` over `app/api/ai/copilot/route.ts`, `src/contracts/ai/copilot.ts`, `src/services/ai/{answer,context,guards,cache,rate-limit,telemetry,client,prompt,evidence-from-view}.ts`, `src/domain/{briefing,household,indoor}.ts`, `src/services/{today,journey,community}.ts`, `src/features/{ai/*,copilot/*,settings/ai-consent.tsx}`, `src/lib/{navigation,consent-store}.ts` | read-only inspection; no file changed except the doc fixes in §2                |
| `grep -rn "generateContentStream" node_modules/@google/genai/dist/genai.d.ts`                                                                                                                                                                                                                                                                                                              | one match, line 13779 — the SDK _can_ stream                                    |
| `grep -rn "stream\|SSE\|event-stream" docs/ AGENTS.md`                                                                                                                                                                                                                                                                                                                                     | the drift list in §3.3                                                          |
| `curl` against `http://localhost:3201` (earlier this session)                                                                                                                                                                                                                                                                                                                              | `/copilot` 200; route `POST /api/ai/copilot` returns the `AI_DISABLED` fallback |

### 15.1 Addendum pass — owner decisions (documentation only, 2026-11-25)

| Command                                                                | Result                                                                                           |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `npx prettier --check .`                                               | clean after the addendum edits                                                                   |
| `find src app tests -newermt '-40 minutes' -type f`                    | **no output** — no application source, test, dependency, environment or runtime file was touched |
| `git status --porcelain` / `git log --oneline`                         | 23 untracked entries, **zero commits** (the repository has no commits)                           |
| `curl -s -o /dev/null -w "%{http_code}" http://localhost:3201/copilot` | `200` — the running dev server was not restarted or disturbed                                    |

Files changed in the addendum: **this document only** (plus the matching §12 rows in
`docs/PHASE_3_PLAN.md`). No source file, no test, no dependency, no environment variable and no runtime behaviour
changed.

**No model call was made.** No credential exists in this environment. No provider request was sent. Nothing was
spent. No commit, push, tag, remote or deployment occurred (git: zero commits). The dev server on port 3201 was not
restarted or disturbed by this preflight.
