# Phase 3.4 — AI Foundations (provider abstraction, contracts, guards, fallback, consent)

**Slice:** 3.4 · **Status:** **built, verified and documented — awaiting owner review** · **Date:** 2026-11-24
**Gate:** owner review before Slice 3.5. Nothing is committed, pushed, tagged or deployed (git: zero commits).
**The one line that matters:** `@google/genai@3.6.1` is installed and imported by exactly one server module, and
**no request was made** — `AI_ENABLED=false`, no key exists, and the client bundle contains no SDK code.

Read against `AGENTS.md` §5–6, `docs/PHASE_3_PLAN.md` §9 and §16, `docs/AI_ARCHITECTURE.md` §4–9,
`docs/AI_EVALUATION.md` §2–4, `docs/SECURITY.md` §5, `docs/API.md` §4, and `docs/DESIGN.md` §14.3.

---

## 1. What the slice had to prove

Phase 3.4 adds no user-facing AI. It exists so that when a narrator does appear, it cannot produce a number, cite
something that was not supplied, hide itself, or quietly become the source of truth. Five obligations:

1. **The model cannot compute.** Every contract is a shape with no field for a value, a score, a rank, a
   percentage or a measurement. The bundle carries `EvidenceValue`s and rule records; the answer may only cite them.
2. **The model cannot invent evidence.** Evidence ids are issued by one builder, checked against the bundle, and
   scoped per workflow. A fabricated id is a guard failure with its own name.
3. **The model cannot invent numbers.** Every numeric token in an answer must exist in the bundle with a compatible
   unit. `PM2.5`, `24-hour` and clock times are exempt constants, not claims.
4. **Failure is content, not an error page.** Eight failure codes produce eight distinct deterministic fallbacks in
   both languages, and `AI_DISABLED` / `AI_REFUSED` are **200**, not 5xx.
5. **Nothing is measured that was not measured.** The harness runs 107 synthetic cases and prints
   `QUALITY GATES: NOT MEASURED (synthetic outputs)`; `recorded` and `live` refuse to run (ADR-031).

---

## 2. Owner decisions, and where each one landed

| Decision | Requirement                                                                               | Where it is implemented                                                              | Proof                                                                |
| -------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| OD-3.1   | Install exactly `@google/genai@3.6.1`, server-only, one importer, not activated           | `package.json`, `src/services/ai/client.ts`                                          | `tests/unit/ai-boundaries.test.ts`; `.next/static` scan: 0 matches   |
| OD-3.5   | Two independent consents, both default false; household omitted entirely when not both on | `src/contracts/consent.ts`, `src/lib/consent-store.ts`, `src/services/ai/context.ts` | `tests/unit/consent-store.test.ts`, `tests/unit/ai-context.test.ts`  |
| OD-3.6   | Three-mode harness (`synthetic` / `recorded` / `live`); only `synthetic` runs             | `src/services/ai/eval.ts`, `scripts/ai-eval.ts`                                      | `npx tsx scripts/ai-eval.ts`; `tests/ai/harness.test.ts`             |
| OD-3.9   | Preserve `DataKind` through the AI layer                                                  | `src/services/ai/context.ts`, `src/services/ai/evidence-from-view.ts`                | `tests/unit/ai-context.test.ts` (kind is carried, never re-labelled) |
| OD-3.10  | Exactly 107 eval cases including 25 adversarial                                           | `tests/ai/datasets/*`                                                                | report line `cases: 107 (adversarial 25)`                            |

---

## 3. Files written

**Contracts (7).** `src/contracts/errors.ts` (failure codes, statuses, guard mapping, `buildProblem`);
`src/contracts/consent.ts`; `src/contracts/ai/shared.ts`; `src/contracts/ai/briefing.ts`;
`src/contracts/ai/copilot.ts`; `src/contracts/ai/indoor-coach.ts`; `src/contracts/ai/what-if.ts`.

**Services (11).** `src/services/ai/context.ts` (the only bundle builder), `guards.ts`, `fallback.ts`, `client.ts`
(the only SDK importer), `rate-limit.ts`, `cache.ts`, `telemetry.ts`, `prompt.ts`, `answer.ts`,
`evidence-from-view.ts`, `eval.ts`.

**Libraries (2).** `src/lib/canonical-json.ts` (sorted-key canonical JSON + content id; deliberately not
`server-only`, so tests and the harness share identity logic), `src/lib/consent-store.ts`.

**Prompts (6).** `src/prompts/v1/system.md` (`[S1]`–`[S10]`), `briefing.md`, `copilot.md`, `indoor-coach.md`,
`what-if.md`, `CHANGELOG.md`.

**App + UI (3).** `app/api/ai/copilot/route.ts` (the single AI route, disabled foundation),
`src/components/providers/consent-provider.tsx`, `src/features/settings/ai-settings-card.tsx`;
`app/layout.tsx` and `app/(app)/settings/page.tsx` patched.

**Data + tooling (3 + datasets).** `tests/ai/json-schema-lite.ts` (a small JSON-Schema interpreter that **throws**
on an unsupported keyword, so the mirror is really interpreted), `tests/ai/harness.test.ts`, `scripts/ai-eval.ts`,
`tests/ai/datasets/{briefing,copilot,indoor-coach,what-if,adversarial}.json`, `tests/ai/recordings/*`.

**Tests (13 files, 103 new cases).** `ai-contracts` 12, `ai-context` 14, `ai-guards` 17, `ai-fallback`,
`ai-rate-limit`, `ai-cache`, `ai-telemetry`, `ai-prompt` (27 combined), `ai-client` 5, `consent-store` 6,
`ai-boundaries` 7, `tests/integration/ai-copilot-route.test.ts` 8, `tests/ai/harness.test.ts`.

**Messages.** +24 keys across two rounds (`ai.fallback.*`, `settings.ai.*`); **649 keys in `en.json` and 649 in
`hi.json`, key sets identical**.

---

## 4. The contract shape (as shipped)

```ts
// src/contracts/ai/briefing.ts (abridged)
{
  summary: string,            // <= 2 sentences
  actions: [ { ruleId, because, evidenceIds } ],   // 1..3, ruleId must exist in the bundle
  limitation: string,
  evidenceIds: string[]       // 1..8, unique, all in the bundle
}
```

What is **absent by construction**, in every one of the four workflows: `value`, `number`, `score`, `rank`,
`percent`, `saving`, `recommendation`, `measurement`, `diagnosis`, `safe`, `model`, `source` (a model cannot mint a
source), and any free-form key bag (every object is `.strict()`).

`evidenceId` format is `<scope>.<slug>` with scope in `{aq, band, rule, indoor, journey, community, cov}`. Ids
allow underscores, because real plan rules are snake_case (`rule.ventilate_before_peak`); a hyphen-only pattern
rejected every genuine rule id in the first pass.

---

## 5. Guards, and what each failure is called

| Guard                | Failure code             | Example it rejects                                             |
| -------------------- | ------------------------ | -------------------------------------------------------------- |
| Contract conformance | `schema_invalid`         | An extra key, an over-long string, a duplicate rule id         |
| Evidence membership  | `evidence_unknown`       | `aq.tomorrow` when only `aq.current` was supplied              |
| Evidence duplication | `evidence_duplicate`     | The same id twice in `evidenceIds`                             |
| Workflow scope       | `evidence_foreign_scope` | `journey.metro.exposure` cited while explaining the Today view |
| Numeric fidelity     | `numeric_not_in_bundle`  | "PM2.5 will be 92" when the bundle says 62                     |
| Unit fidelity        | `unit_mismatch`          | "62 ppb" when the bundle unit is µg/m³                         |
| Structure            | `priority_mismatch`      | An indoor plan that reorders or drops a priority               |
| What-if shape        | `priority_mismatch`      | Fewer or more than the three dimensions                        |

`scanNumbers` accepts `86`, `86.0`, `86 µg/m³` and `86 ug/m3` as the same claim, and has an explicit
`KNOWN_UNITS` allowlist so that "86 this morning" does not read "this" as a unit and "86 ug/m3" does not split into
`86` and `3`.

---

## 6. Fallback: eight reasons, two languages, no digits

`buildFallback(workflow, code, language)` composes text from two dictionary keys (a code sentence and a workflow
sentence), so the 8 × 4 × 2 = 64 combinations are distinct, carry `kind:"fallback"`, `generated:false`,
`model:null`, and contain **no digit, no percentage and no unit**. A block that says `generated:false` while a
model wrote it is impossible: the field is only set on that path.

---

## 7. Consent (OD-3.5, ADR-030)

```ts
// bw.v1.consent
{ v: 1, savedAt: "2026-11-24T…", aiNarration: false, shareHouseholdContext: false }
```

- Both default **false**; the two values move independently (`updateConsent({ aiNarration: true })` leaves the
  other untouched).
- An unparsable record is **discarded**, not migrated — a half-understood consent is not consent.
- Household facts are attached only when **both** are true, and then by the **presence of the key**; otherwise the
  key is absent from the object, not `{}` and not `null`, because an empty object still tells a model that a
  household exists.
- The five facts that may travel are closed enums: `sensitiveMember`, `indoorCombustion`, `hasPurifier`,
  `kitchenExhaust`, `focus`. There is no name, age, address, diagnosis, ledger key or room dimension in the schema.
- "Clear my data" removes the record with everything else in `bw.v1.*` (asserted).

---

## 8. The route that exists (`POST /api/ai/copilot`)

| Request                                                                    | Result                                                                                                                             |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `{question:"Should we ventilate tonight?",language:"en",style:"standard"}` | **200**, `generated:false`, `code:"AI_DISABLED"`, a full fallback with derived evidence ids, `bundleId`, `cache-control: no-store` |
| Any unknown key (`aiEnabled`, `mode`, `scope`, `factsId`, …)               | **400** `INVALID_INPUT`                                                                                                            |
| Empty question or > 500 characters, bad enum                               | **400** `INVALID_INPUT`                                                                                                            |
| 7th request within a minute (bucket = workflow)                            | **429** `RATE_LIMITED` + `Retry-After`                                                                                             |
| No current observation (expired / unavailable scenario)                    | **503** `AIR_QUALITY_UNAVAILABLE`, no data                                                                                         |
| `GET`                                                                      | Not exported                                                                                                                       |

Evidence is derived **server-side** from the same `getTodayResult` view the screen renders
(`evidence-from-view.ts`), so a client cannot put a number into a prompt. The body has no parameter that can
enable the model.

---

## 9. Eval harness (OD-3.6, OD-3.10, ADR-031)

```
$ npx tsx scripts/ai-eval.ts
AI EVAL — mode: synthetic
cases: 107 (adversarial 25)
contract + guard conformance: 107/107
adversarial rejections: 25/25
QUALITY GATES: NOT MEASURED (synthetic outputs)
```

The middle two numbers are real: every case parses against its contract and either passes the guards or is rejected
for the expected reason. The last line exists because a synthetic recording is text this build wrote, not text a
model wrote — so schema validity, numeric fidelity, refusal quality, readability, latency and cost measured against
it would be a fabricated gate. `--mode recorded` and `--mode live` exit non-zero with "NOT AVAILABLE".

---

## 10. No model call — the evidence, not the promise

| Claim                                | Evidence                                                                                                                                                                              |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Exactly one SDK importer             | `tests/unit/ai-boundaries.test.ts` walks the source tree; a second import fails                                                                                                       |
| No client constructed while disabled | `resolveAiClient` is injected-tested: 0 constructions with flag off, 0 with flag on and no key, 1 with both; `aiClientStats.requests` stays 0                                         |
| No client code in the browser        | `.next/static` scan for `GEMINI`, `AIza`, `google/genai`: **0 files**; the SDK appears only under `.next/server`                                                                      |
| No `generateContent` call anywhere   | Grep-level assertion in `ai-boundaries.test.ts`; the disabled branch returns before any SDK call                                                                                      |
| Telemetry cannot leak a question     | `redactAiEvent` copies 12 allowlisted keys; `question`, `answer`, `household`, `consent`, `ledger`, `apiKey`, `payload`, `headers`, `stack` are dropped even when passed deliberately |
| No spend                             | No key, no request, no account beyond the free tier; `npm audit` 0 vulnerabilities                                                                                                    |

---

## 11. Verification (commands and results, this session)

| Command                            | Result                                                                                                                                                                                      |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npx tsc --noEmit`                 | clean                                                                                                                                                                                       |
| `npx eslint src tests app scripts` | **0 errors, 0 warnings**                                                                                                                                                                    |
| `npx prettier --check .`           | clean                                                                                                                                                                                       |
| `npx vitest run`                   | **674 passed / 48 files** (was 571/35)                                                                                                                                                      |
| `npx vitest run --coverage`        | **94.83 / 89.35 / 94.89 / 96.58** (lines / branches / functions / statements); thresholds 85/75/80/85 unchanged                                                                             |
| `npx tsx scripts/ai-eval.ts`       | 107 cases, 25 adversarial, 107/107 conformance, 25/25 rejections, not-measured line                                                                                                         |
| `npx next build`                   | success, **14 app routes** (+ `/_not-found` in the table); the new one is `/api/ai/copilot`                                                                                                 |
| `npm ls @google/genai`             | `3.6.1`                                                                                                                                                                                     |
| `npm audit`                        | 0 vulnerabilities                                                                                                                                                                           |
| Dev smoke (`localhost:3201`)       | `POST /api/ai/copilot` 200 + `AI_DISABLED` + `no-store`; `/`, `/settings`, `/community` 200; `/settings` HTML contains "AI narration", "Not configured in this build", `settings-ai-status` |

Coverage moved **down** (97.19 → 94.83 lines) and that is reported rather than hidden: the phase adds guard and
failure branches a disabled build cannot reach, and padding tests to move a number would be the exact dishonesty
this phase guards against. Thresholds did not move.

---

## 12. What is deliberately not built

No generation path, no enabling flag, no key, no second dependency, no paid service, no accounts, no server-side
household storage, no per-user answer history, no Community workflow change, no `POST /api/ai/{briefing,indoor-coach,
what-if}` (3.6–3.9), no consent **switches** (3.5/3.7 — the card is read-only, because a control that does nothing
is worse than no control), no streaming, no trust-surface components (`AiBadge`, `EvidenceChips`, `FallbackAnswer`),
no `scripts/verify-honesty.ts` (roadmap 2.7, planned 3.10), and no fix for **R-52**. `http://localhost:3201` is
free. Slice 3.5 was not started.

---

## 13. Risks added this phase

| Risk | Statement                                                                          | Mitigation                                                                                                                                                  |
| ---- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R-53 | `AI_ENABLED` is process-wide, so a future enabled deploy narrates for every reader | Default `false`; enabled branch also requires a key; per-reader consent read before any bundle in 3.7; `AI_DISABLED` is 200 with deterministic text         |
| R-54 | Guards are structural; unsafe **prose** with no digits can pass them               | Pre-generation rules in `system.md` `[S3]`/`[S7]`; quality gates explicitly **not measured** (ADR-031); the fallback is always available as a visible floor |
| R-55 | Cache and rate guard are process-local                                             | Documented in the modules and in the plan; a shared store is a Phase 4 task                                                                                 |
| R-56 | The invariants exist twice (`system.md` and `SYSTEM_RULES`)                        | `ai-prompt.test.ts` compares both directions and fails on drift                                                                                             |
| R-57 | The disabled route still consumes the rate budget                                  | No caller exists in this build; 3.7 must call it on submit only                                                                                             |

---

## 14. Stop point

Slice 3.4 is **implemented, verified and documented**. It awaits owner review. The next slice is the owner's
choice: 3.5 (Copilot shell without a model), 3.6 (briefing route) or the consent switches. OD-3.7, OD-3.8, OD-3.11
and any live-provider approval remain open, and no measured AI quality claim exists or can exist until a capture is
approved.
