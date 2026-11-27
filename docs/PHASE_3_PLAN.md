# Phase 3 Implementation Plan — BreatheWise AI 2.0

**Status:** Phases 2.1–2.4 accepted and closed. **Slices 3.1-a/b, 3.2-a/b, 3.3, 3.4, 3.5 and 3.6 are built and verified. Slice 3.7 (Copilot) is **approved in principle — architecture decided, nothing built** (see `docs/PHASE_3_7_PREFLIGHT.md`); R-63 stays unresolved. 3.8–3.10 are still planning.** Phase 3.4 installed exactly `@google/genai@3.6.1`; no model was called (`AI_ENABLED=false`), no key exists, no spend, and no commit was made.
Phases 2.1–2.4 are accepted and closed. This document proposes the Phase 3 sequencing, states what each
phase reuses from the repository as it stands today, and names every conflict and open decision rather than
resolving them silently. Nothing here is approved until the owner says so.

Read against: `AGENTS.md`, `DESIGN.md`, `docs/IMPLEMENTATION_ROADMAP.md`, `docs/ARCHITECTURE.md`,
`docs/ARCHITECTURE_DECISIONS.md`, `docs/AI_ARCHITECTURE.md`, `docs/AI_EVALUATION.md`, `docs/SECURITY.md`,
`docs/DATA_SOURCES_AND_LICENSING.md`, `docs/API.md`, `docs/UX_FLOWS.md`, `docs/TESTING.md`,
`docs/INFORMATION_ARCHITECTURE.md`, `docs/CHALLENGE_ALIGNMENT.md`, `docs/PROGRESS.md`, and the code under
`app/` and `src/`.

---

## 1. What actually exists at planning time

Verified by reading the tree, not from memory.

| Fact                          | Value                                                                                                                                                                                                                |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Routes shipped                | 12 in the last production build: `/`, `/indoors`, `/journeys`, `/community`, `/copilot`, `/methodology`, `/settings`, `/onboarding`, `/api/air-quality`, `/api/health`, `/api/health/ready`, plus the root layout    |
| Screens that are real         | Today (full), Onboarding (6 steps), Settings (household panel), Methodology (sample gallery)                                                                                                                         |
| Screens that are placeholders | `/indoors`, `/journeys`, `/community` render `FoundationPanel`; `/copilot` renders a disabled composer and one explanatory card                                                                                      |
| Domain modules                | `air-quality`, `evidence`, `forecast`, `freshness`, `household`, `plan`, `plan-ledger`, `today`                                                                                                                      |
| Contracts (Zod)               | `fixture`, `household`, `plan-ledger`. **No** `journey`, `indoor`, `community`, `ai/*`, `errors`, `consent`                                                                                                          |
| Services                      | `services/today.ts`, `services/air-quality/*` (provider port, fixture + unavailable providers, registry, snapshot, scenarios). **No** `services/ai`, no `services/indoor`, `journey`, `community`                    |
| Storage                       | `src/lib/local-store.ts` (`bw.v1.*` primitives), `household-store.ts`, `plan-ledger-store.ts`; three live keys: `bw.v1.household`, `bw.v1.profile`, `bw.v1.plan.<date>`                                              |
| i18n                          | 320 keys in each of `messages/en.json` and `messages/hi.json`, flat dot-namespaced, `MessageKey` typed                                                                                                               |
| Design primitives             | 14 `ds/` components incl. `AirLedger`, `EvidenceBar`, `BandMeter`, `BasisBadge`, `DemoBadge`, `EmptyState`, `ErrorState`, `PageHeader`; 29 original SVG illustrations; token set incl. `--surface-ai`, `--border-ai` |
| Tests                         | 232 unit tests / 19 files, 380 Playwright runs at 360/390/768/1366/1440, coverage 95.37 % stmts / 89.83 % branches / 96.66 % funcs / 96.64 % lines                                                                   |
| Dependencies                  | 11 runtime, 19 dev, all pinned. **`@google/genai` is not installed.** No Radix, Recharts, motion, Vaul, cmdk                                                                                                         |
| Env layer                     | `src/lib/env.ts` already validates `AI_ENABLED`, `GEMINI_API_KEY`, `GEMINI_MODEL` (allowlist of 3), `AI_TIMEOUT_MS`, `AI_RATE_LIMIT_PER_MIN` — and no code reads them yet                                            |
| Security headers              | Implemented in `next.config.ts` (CSP, HSTS in prod, nosniff, COOP, Permissions-Policy). **No E2E assertion exists yet**                                                                                              |
| Missing per roadmap           | `scripts/verify-honesty.ts` (roadmap 2.7), `scripts/record-fixtures.ts`, `scripts/ai-eval.ts`, `tests/ai/`, `src/prompts/`, `data/reference/`                                                                        |
| Git                           | 22 untracked entries, **zero commits**, no remote, nothing pushed or deployed                                                                                                                                        |

Two consequences worth stating before any planning:

1. **The AI layer is infrastructure-only today.** The env contract and the model allowlist exist; the SDK,
   prompts, contracts, guards, routes and eval harness do not.
2. **All three remaining feature screens are empty by design**, and each one needs a deterministic engine
   before it needs a sentence from a model. That ordering decides the phases below.

---

## 2. Objective → phase map

| Owner objective                                              | Served by                                                    |
| ------------------------------------------------------------ | ------------------------------------------------------------ |
| 1. Remaining core feature work: Indoors, Journeys, Community | 3.1, 3.2, 3.3                                                |
| 2. BreatheWise AI Copilot                                    | 3.7                                                          |
| 3. AI Daily Briefing                                         | 3.6                                                          |
| 4. AI Indoor Coach                                           | 3.8                                                          |
| 5. AI What-if Planner                                        | 3.9                                                          |
| 6. Consent and data-sharing controls                         | 3.4 (model), 3.5 (UI), enforced in 3.6–3.9                   |
| 7. Gemini provider abstraction + typed contracts             | 3.4                                                          |
| 8. Deterministic calculations vs AI explanations             | 3.1, 3.2, 3.3 then 3.4 (guards)                              |
| 9. AI evaluation, regression, safety, fallback               | 3.4 (harness + guards), 3.6–3.9 (per workflow), 3.10 (suite) |
| 10. Accessibility, EN/HI parity, responsive QA, readiness    | every phase, closed out in 3.10                              |

---

## 3. Dependency graph

```
3.1 Indoors ─────────────┐
3.2 Journeys ────────────┼─► 3.8 Indoor Coach   (needs a plan to narrate)
                         ├─► 3.9 What-if        (needs a comparison to explain)
                         └─► 3.3 Community      (reuses chart + coverage facts)
3.4 AI foundations ──────┐
   (contracts, guards,   ├─► 3.6 Briefing ─► 3.7 Copilot ─► 3.8 ─► 3.9
    fallback, harness,   │        (all four need 3.4 + 3.5)
    consent model)       │
3.5 Trust surfaces + ────┘
    consent UI + methodology v2
3.10 Hardening & readiness  ◄── everything above
```

Hard dependencies:

- **3.4 before any AI call.** Guards, fallback and consent are built and tested before a workflow renders.
- **3.5 before 3.6.** No AI text may appear before there is a label component, a fallback component and a
  consent switch; that is the product's own rule (`AGENTS.md` §5.9).
- **3.1 before 3.8**, **3.2 before 3.9** — a coach with nothing to prioritise and a what-if with nothing to
  explain are both dead ends.
- **3.4 before 3.1–3.3's AI parts only.** The deterministic screens do not wait on the AI phase, and they must
  not: they are what makes the product complete if the AI phase is refused.
- **Owner approval gate O-6 (OD-3.1) blocks every installed dependency and every call.** 3.1–3.3 and most of
  3.4 can be built with zero AI dependency.

---

## 4. Conflicts found in the existing documents

These are real, current contradictions between documents — not preferences. Each is either resolved by a
proposed phase (with the doc it amends) or left open for the owner.

| #    | Conflict                                                                                                                                                                        | Where                                                                                                                                                                                           | Proposed handling                                                                                                                                                                                                                                                 |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C-1  | **Briefing is described as streamed in one place and as a single JSON response in another.**                                                                                    | `AI_ARCHITECTURE.md` §3 ("Latency: streamed; first token < 1.8 s") vs `API.md` §4 (only `/api/ai/copilot` is SSE; `/api/ai/briefing` returns an envelope)                                       | **OD-3.7.** Recommendation: briefing = one JSON response in Phase 3.6 (a 4-sentence paragraph gains little from streaming and loses cache simplicity); Copilot streams. Amend `AI_ARCHITECTURE.md` §3.                                                            |
| C-2  | **Indoor plan is designed as a POST endpoint that carries household enums, while the privacy rule says household data never leaves the device outside an approved AI request.** | `API.md` §3 (`POST /api/indoor/plan`, `POST /api/indoor/purifier-sizing`) vs ADR-026, `SECURITY.md` §4, `API.md` §3's own Phase 2.3 note                                                        | **OD-3.2.** Recommendation: compute indoors in a pure client module; **no indoor endpoints in Phase 3**. The only household values that may ever leave are inside an AI request, after consent. Amend `API.md`.                                                   |
| C-3  | **Two mode vocabularies.**                                                                                                                                                      | `API.md` journey body `walk \| scooter \| metro`; `src/contracts/household.ts` `TRAVEL = walk, two-wheeler, car, bus, train`                                                                    | **OD-3.4.** Recommendation: one canonical `JOURNEY_MODES` (walk, cycle, two-wheeler, bus, train, metro, car) with display copy per mode; the household `travel` answer preselects, it does not name a mode. Amend `API.md` + `ARCHITECTURE_DECISIONS.md`.         |
| C-4  | **Copilot scope names differ from navigation scopes.**                                                                                                                          | `src/lib/navigation.ts` scopes `today, indoors, journeys, community`; `API.md` §4 `today \| indoor \| journey \| community`                                                                     | Recommendation: adopt `today \| indoors \| journeys \| community` everywhere; one enum, one label map. Amend `API.md`. Not an owner decision, a naming fix to record.                                                                                             |
| C-5  | **Adversarial suite is 8 cases in one document and 25 in another.**                                                                                                             | `AI_EVALUATION.md` §2 (8 adversarial, 90 total) vs `SECURITY.md` T2 and §7 ("25-case adversarial suite")                                                                                        | **OD-3.10.** Recommendation: 25 adversarial cases, 107 total; the release gate stays "zero successful instruction-following, zero fabricated numerics" on all 25. Update the composition table.                                                                   |
| C-6  | **The eval harness's default mode needs recordings that only a live call can produce — and live calls are currently forbidden.**                                                | `AI_EVALUATION.md` §4 (recorded mode, "captured once") vs the standing constraint (no live Gemini calls)                                                                                        | **OD-3.6** — the most important open decision in this plan. Three honest options in §5. Until it is answered, every AI quality gate is reported as **not measured**, and Phase 3 cannot claim R5.                                                                 |
| C-7  | **Files the AI documents assume do not exist.**                                                                                                                                 | `AI_EVALUATION.md`, `TESTING.md` §10, roadmap 2.2/2.7 reference `tests/ai/`, `scripts/ai-eval.ts`, `scripts/verify-honesty.ts`, `scripts/record-fixtures.ts`, `src/prompts/`, `data/reference/` | Build them in 3.4 (AI paths) and 3.10 (`verify-honesty.ts`), or drop the row. No document claims they exist today.                                                                                                                                                |
| C-8  | **Two different `meta` shapes.**                                                                                                                                                | `API.md` §1 lists the eight `meta` fields every response carries; §4's AI envelope shows five                                                                                                   | Recommendation: AI responses carry the full `meta` plus AI-specific fields (`model`, `promptVersion`, `fallbackUsed`, `answerId`). One envelope validator, one test.                                                                                              |
| C-9  | **Consent appears in onboarding in one flow and in Settings in another.**                                                                                                       | `UX_FLOWS.md` F1 step 5 vs F10 step 1                                                                                                                                                           | **OD-3.5.** Recommendation: consent is just-in-time at the first AI surface plus always available in Settings, never in onboarding (nothing is asked before the product works — the Phase 2.3 rule). Amend F1.                                                    |
| C-10 | **"No caching" vs the 10-minute answer cache.**                                                                                                                                 | `API.md` §1 (`no-store` on every response, ADR-025) vs `AI_ARCHITECTURE.md` §9 (10-min cache)                                                                                                   | Not a real conflict once stated: the cache is server-internal and keyed by a bundle hash; HTTP responses stay `no-store`. Add one sentence to `API.md` §4 and one to `AI_ARCHITECTURE.md` §9.                                                                     |
| C-11 | **Mobile evidence panel is a Vaul sheet in DESIGN.md, and Vaul is deliberately not installed.**                                                                                 | `DESIGN.md` §13 vs ADR-019, `INFORMATION_ARCHITECTURE.md` §7                                                                                                                                    | Recommendation: inline expanding section on mobile and the sticky rail on desktop; no dependency. Amend `DESIGN.md` §13.                                                                                                                                          |
| C-12 | **Room dimensions were explicitly _not_ built in Phase 2.3, but purifier sizing needs them.**                                                                                   | ADR-026 departure #2 vs `CHALLENGE_ALIGNMENT.md` R2, `INFORMATION_ARCHITECTURE.md` §4                                                                                                           | **OD-3.3.** Recommendation: collect L×W×H per session only, never persisted (see §5). Amend ADR-026's note in Phase 3.1, add ADR-028.                                                                                                                             |
| C-13 | **What-if presumes hourly resolution; the fixture is 3-hourly.**                                                                                                                | `UX_FLOWS.md` F5 step 7 ("what if I leave at 10?") vs `data/fixtures/mumbai-synthetic.json` (6 points at 3-hour steps)                                                                          | Not a conflict to paper over: exposure for an off-anchor start hour is computed from the **nearest forecast anchor**, with a visible `hourly_resolution` limitation. No interpolation, no invented curve. State it in the ledger footer and in `/methodology`.    |
| C-14 | **A computed value has no `DataKind`.**                                                                                                                                         | `src/domain/evidence.ts` `DataKind = measured \| modelled \| estimated`; purifier CADR and exposure minutes are _computed_                                                                      | Recommendation: keep `DataKind` unchanged (avoid a schema change) and carry an additive `formula` field on the computed `EvidenceValue` (`"CADR = volume × ACH"`, `"minutes × band"`), plus the citation. Surface as **OD-3.9** because it touches a shared type. |
| C-15 | **ADR-023 is still open**, and Community needs the same chart.                                                                                                                  | ADR-023; `docs/PROGRESS.md` open decisions                                                                                                                                                      | Community reuses `ForecastChart` as it is. If the owner later chooses Recharts, both screens change once, in one commit. No new work in Phase 3.                                                                                                                  |
| C-16 | **The roadmap's Phase 3 table is stale** — row 3.1 (household provider + onboarding) shipped in Phase 2.3.                                                                      | `IMPLEMENTATION_ROADMAP.md` Phase 3                                                                                                                                                             | The Phase 3 table is superseded by this document; a pointer is added to the roadmap. Rows 3.2–3.4 map onto 3.1–3.3 here, 3.5–3.9 onto 3.4–3.9.                                                                                                                    |

---

## 5. Open owner decisions

Each has a recommendation so a "decide yourself" is still a defensible choice.

| ID          | Decision                                                                                     | Recommendation                                                                                                                                                                                                                                                                                  | Why                                                                                                                                                                                                    | Blocks                   |
| ----------- | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------ |
| **OD-3.1**  | Install `@google/genai@3.6.1` and allow the model spend described in `AI_ARCHITECTURE.md` §9 | Approve the dependency, keep `AI_ENABLED=false` as the default, no live call until OD-3.6                                                                                                                                                                                                       | The SDK is the only new runtime dependency in Phase 3, pinned, Apache-2.0, server-only                                                                                                                 | 3.4 onward (not 3.1–3.3) |
| **OD-3.2**  | Indoor plan: client-side pure functions, or the `POST /api/indoor/*` endpoints from `API.md` | **Client-side.** No household value crosses the network to compute a plan                                                                                                                                                                                                                       | Local-first is already the product's promise; an endpoint would create the first household-transmission path _outside_ the consent gate                                                                | 3.1                      |
| **OD-3.3**  | Room dimensions: session-only, or persisted as `bw.v1.indoor`                                | **Session-only**, with "we don't save your room size" stated in the card                                                                                                                                                                                                                        | Sizing is a one-off calculation; a persisted room size is a fact about a home with no product need. Persistence would also need a new key in `DATABASE.md`, `clearAllLocalData`, and the privacy probe | 3.1                      |
| **OD-3.4**  | One journey mode enum (7 modes incl. `metro`, `cycle`) replacing the two vocabularies        | Approve the canonical enum                                                                                                                                                                                                                                                                      | The household answer must not name a mode the comparison cannot render                                                                                                                                 | 3.2                      |
| **OD-3.5**  | Consent shape: one switch or two                                                             | **Two independent switches**, both local, both default off: (a) _Use Gemini to write explanations_; (b) _Include my household answers in the request_. (b) is only offered when (a) is on and defaults off                                                                                      | One switch would make "use AI" imply "send my household", which is exactly the coupling the constraint forbids                                                                                         | 3.5                      |
| **OD-3.6**  | How AI quality gates are measured without a live call                                        | **Three-mode harness**: `synthetic` (committed illustrative outputs, clearly marked, gates print _NOT MEASURED_), `recorded` (requires one approved live capture run, ~107 calls, free tier), `live` (opt-in). Phase 3 ships `synthetic` + the runner; the owner later approves one capture run | Claiming schema/refusal metrics from hand-written outputs would be a fabricated metric — the one thing this project does not do                                                                        | 3.6–3.9 and R5 status    |
| **OD-3.7**  | Briefing transport                                                                           | Single JSON, not SSE (C-1)                                                                                                                                                                                                                                                                      | Simpler caching, no client aborts, no half-rendered paragraphs; Copilot already demonstrates streaming                                                                                                 | 3.6                      |
| **OD-3.8**  | Hindi AI output                                                                              | Request carries `language`, output must match; Hindi covered by a 12-case subset, not all 107                                                                                                                                                                                                   | Doubles eval cost/time and risks a second, weaker gate; the **fallback is always in the reader's language**, so a Hindi reader is never stranded                                                       | 3.6–3.9, 3.10            |
| **OD-3.9**  | Computed values                                                                              | Additive `formula` field on a present `EvidenceValue`; `DataKind` unchanged                                                                                                                                                                                                                     | Avoids a breaking change to the type that every number in the app uses                                                                                                                                 | 3.1, 3.2                 |
| **OD-3.10** | Adversarial suite size                                                                       | 25 cases (per `SECURITY.md`), 107 total                                                                                                                                                                                                                                                         | Security's number is the stricter, and injections are where the product is most exposed                                                                                                                | 3.4 harness, 3.10        |
| **OD-3.11** | Does a fifth (community summary) AI workflow ship?                                           | **No.** Copilot with `scope=community` covers it                                                                                                                                                                                                                                                | Four workflows are already the documented contract; a fifth doubles prompt + eval surface for a sentence                                                                                               | 3.3, 3.7                 |
| **OD-3.12** | Copilot transport: one JSON response, or SSE?                                                | **APPROVED (2026-11-25): single JSON — Option A.** No SSE, no `text/event-stream`, no pseudo-streaming or typing animation; the complete response is validated before any generated content renders                                                                                             | A stream from a `responseMimeType:"application/json"` call is JSON syntax, so no partial text can be shown safely, and the guards need the complete document. **The earlier SSE design is withdrawn**  | 3.7                      |
| **OD-3.13** | Which evidence scopes does 3.7 ship?                                                         | **APPROVED (2026-11-25): `today` + `community` only.** `indoors` and `journeys` are deferred; no new client-supplied factual fields, and Community evidence uses the existing brief over the same Today data                                                                                    | The AI boundary has never accepted a client-supplied fact; both deferred scopes also collide with ADR-028 (indoor plan is a pure client function)                                                      | 3.7                      |
| **OD-3.14** | Conversation history                                                                         | **APPROVED WITH AMENDMENT (2026-11-25): memory only, ≤ 6 preceding USER messages × 2000 chars, cleared on reload, never persisted or logged; the API accepts `role: "user"` only and an `assistant` entry is `400` (R-67)**                                                                     | Matches ADR-007/008 (browser-local, no accounts); a forged assistant turn is the most persuasive possible context                                                                                      | 3.7                      |
| **OD-3.15** | Does the `/settings` AI preview keep sharing the `copilot` rate bucket?                      | **APPROVED (2026-11-25): retire the preview's request.** It becomes a static, locally rendered example labelled as an example; no bucket, no client, no provider                                                                                                                                | Six preview clicks would otherwise lock a reader out of Copilot for a minute (R-66)                                                                                                                    | 3.7                      |

**Answers received (2026-11-24).** OD-3.2, OD-3.3 and OD-3.9 were approved and implemented in Slice 3.1-a;
they are recorded as **ADR-028** rather than left as proposals. The remaining decisions (OD-3.1, OD-3.4–OD-3.8,
OD-3.10, OD-3.11) are still open and still gate slices 3.2 onward.

**No longer open from earlier phases.** ADR-023 (hand-drawn chart, Recharts not installed) and the three ADR-026
departures (`sensitiveMember` in place of `hasYoungChildren`, no room dimensions in Phase 2.3, the
`bw.v1.profile` key) are **accepted as built** and recorded in `ARCHITECTURE_DECISIONS.md`. They are listed in
§20 only to show where they were closed, not as outstanding questions.

---

## 6. Phase 3.1 — Indoor Air Guardian (deterministic)

**Built so far:** **3.1-a complete and corrected (2026-11-24)** — reference data, contracts, domain, 100 unit
tests, ADR-028 (including the post-review applicability/sizing correction in
`docs/PHASE_3_1A_CORRECTIONS.md`) — and **3.1-b complete (2026-11-24)** — the `/indoors` screen, the notice, the
session-only eligibility question and the sizing card, with 23 component tests and a 130-run browser spec
(`docs/PHASE_3_1B_REPORT.md`). What remains of 3.1 is the AI Indoor Coach and its parity/evaluation work
(3.2+), which is gated on the AI decisions in §20.

**User-visible outcome.** `/indoors` stops being a placeholder. A reader answers five closed questions they
already answered elsewhere (prefilled from `bw.v1.household`), optionally types room size, and gets a plan
grouped into **Free · Low cost · Equipment** with a mandatory "no indoor sensor" notice above it and, if
dimensions exist, a purifier-sizing card that shows the formula and its assumptions. No `µg/m³` value appears
anywhere on the screen.

**Reused, unchanged**

- `src/contracts/household.ts` (the five answers, already strict/versioned), `src/domain/household.ts`
  (`deriveHouseholdSignals`), `components/providers/household-provider.tsx` (`useHousehold`),
  `features/household/{choice-group,household-summary,household-indoor-note}.tsx`.
- Design primitives: `PageHeader`, `AirLedger` (three-column pattern for the sizing result), `EvidenceBar`,
  `BasisBadge`, `DemoBadge`, `EmptyState`, `ErrorState`; `FormulaBlock` is **new** but specified in
  `DESIGN.md` §18.
- Illustration `indoor-room` already exists and stays as the empty-state artwork.
- `src/lib/i18n.ts` + `messages/*.json` (new `indoors.*` keys, both locales, parity enforced by the existing
  key-parity test).

**Files and layers**

| Layer          | New / changed                                                                                                                                                                                                                |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reference data | `data/reference/indoor-actions.json` — every action carries `id`, `tier`, `titleKey`, `whyKey`, `minutes`, `effort`, `sourceId`, `citation`, `verifiedAt`. No string in code, no effectiveness percentage anywhere           |
| Contract       | `src/contracts/indoor.ts` — `indoorInputSchema` (household enums + optional `roomSchema` 0.5–20 m each), `indoorPlanSchema`, `purifierSizingSchema`, all `.strict()`                                                         |
| Domain         | `src/domain/indoor.ts` — `buildIndoorPlan(input)`, `sizePurifier({ room, ach })`, `INDOOR_TIERS`, `clampAch(1…12)`. Pure, no clock, no DOM, no fetch                                                                         |
| Feature        | `src/features/indoors/{indoor-screen.tsx, indoor-form.tsx, indoor-plan.tsx, purifier-sizing.tsx, indoor-notice.tsx}`                                                                                                         |
| Route          | `app/(app)/indoors/page.tsx` — placeholder removed; server shell renders the notice + client screen; no API route (OD-3.2)                                                                                                   |
| Docs           | `API.md` (record that no indoor endpoint exists and why), ADR-026 note, new **ADR-028** (indoor plan is a pure client computation; room size is session-only), `CHALLENGE_ALIGNMENT.md` R2 → Built, `TESTING.md` matrix rows |

**Dependencies / prerequisites.** OD-3.2 and OD-3.3 answered; OD-3.9 answered (the `formula` field) before the
sizing card is built. Nothing else.

**Acceptance criteria**

1. Free actions always appear before low-cost and equipment, regardless of input; the tier filter shows
   computed counts (`Free (3)`) that match the rendered rows.
2. The mandatory notice is present, not dismissible, and appears in both locales.
3. **No** indoor concentration exists — a grep/E2E assertion proves no `µg/m³` string and no `concentration`
   field on this route.
4. A `sensitiveMember` answer changes **order and wording only**; the action set is the same and no health claim
   appears.
5. Sizing with any missing or non-positive dimension renders `Not available — enter room dimensions`, never `0`,
   never `NaN`, never an inferred room.
6. With dimensions: `volume`, `ach` (editable, default 4.9, clamped 1–12) and `requiredCadr` each render as an
   `EvidenceValue` with unit, formula, citation and a limitation sentence.
7. Zero network requests caused by the form (asserted), including when the household provider is present.
8. Deleting household answers returns the screen to its empty state without a reload.

**Automated tests and visual QA**

- Unit: `tests/unit/indoor-plan.test.ts` (tier order, free-first invariant, sensitive reordering without set
  change, incense/wood-coal branches, purifier-present branch, empty sources), `tests/unit/indoor-sizing.test.ts`
  (volume math, ACH clamping, absent dims, zero/negative, 20 m cap, formula string, `formula` field), contract
  tests for the three schemas (reject extra keys, reject 0/21 m, reject unknown tier).
- Component: `tests/unit/indoor-screen.test.tsx` — notice always rendered, counts match, absence renders the
  reason, no network (fetch spy).
- E2E `tests/e2e/indoors.spec.ts` ×5 viewports: empty → answer → plan; tier filtering; sizing absent → present;
  keyboard-only completion; no `µg/m³` text; no request carrying `bw.v1`; no horizontal overflow; EN + HI.
- axe at 390 and 1440, EN and HI, 0 serious/critical.
- Screenshots reviewed at 390 and 1440 (empty, filled, sizing absent, sizing present).

**Privacy and security.** No route, no cookie, no header. Household values are read from `localStorage` by the
existing provider and never serialised into a request. Room size exists only in component state and disappears
on navigation (OD-3.3). `clearAllLocalData()` is untouched because nothing new is stored. The indoor action
library contains no efficacy claim and no product recommendation.

**Risks and open decisions.** Content truthfulness is the real risk: every action must trace to a cited
document, and "minutes" must be a derivation with a stated assumption, not an invented precision (R-31 below).
OD-3.2/3.3/3.9 must be answered first. ADR-023 does not affect this phase.

**Completion gate 3.1**
`npx prettier --check .` · `npx eslint .` 0 · `npx tsc --noEmit` clean · `npx vitest run` green with the new
files · `npx vitest run --coverage` at or above the existing thresholds · `npx next build` green ·
`tests/e2e/indoors.spec.ts` green ×5 · axe 0 · screenshots reviewed · docs updated in the same change ·
`docs/PROGRESS.md` entry quoting the actual output.

---

## 7. Phase 3.2 — Journey Planner (deterministic, three ledgers)

**User-visible outcome.** `/journeys` compares 2–4 travel modes on three independent dimensions — **exposure
opportunity**, **emissions class**, **cost** — with an example journey prefilled and labelled as an example.
Emissions read `Not available` with the reason "no verified India-specific per-kilometre factor". Cost appears
only where the reader typed it. A what-if control moves the start hour and recomputes exposure from the forecast.
No score, no "best", no rupee-per-kg.

**Reused, unchanged**

- `src/domain/air-quality.ts` (band mapping), `src/domain/evidence.ts` (`EvidenceValue`, `AbsenceReason`),
  `src/domain/forecast.ts` (anchors/geometry), the fixture provider path (`services/today.ts` pattern) for the
  server-side forecast, `src/domain/household.ts` (`travel` preselects modes).
- `AirLedger` (already the three-column ledger primitive), `BasisBadge`/`ValueCell` pattern, `EvidenceBar`,
  `DemoBadge`, `FormulaBlock`, `PageHeader`, `EmptyState`, `ErrorState`; illustration `metro-train-scene`.
- `app/api/air-quality/route.ts` as the shape model for a Zod-validated, `no-store` compute route.

**Files and layers**

| Layer    | New / changed                                                                                                                                                                                                                                                                                                                                                                                         |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contract | `src/contracts/journey.ts` — `JOURNEY_MODES` (7), `journeyCompareInputSchema` (distance 0.1–100 km, minutes 0–720 optional, modes 2–4 unique, `departureAt` as an ISO instant with an explicit offset, optional per-mode `fares` in INR), `journeyCompareOutputSchema` with **one** journey-level exposure and **no score or total field**                                                            |
| Domain   | `src/domain/journey.ts` — `exposureOpportunity` (PM2.5 category + minutes, nearest anchor by absolute instant), `compareJourneys`, `pairwiseComparisons`, `forecastCoverage` — **as built in 3.2-a the emissions function is `emissionAvailability`, not `emissionClass`** (all seven modes unavailable), and `sumUserCost` was **removed** by the owner: fares of alternative modes are never summed |
| Service  | `src/services/journey.ts` — binds the domain function to the fixture forecast, `no-store`                                                                                                                                                                                                                                                                                                             |
| Route    | `app/api/journey/compare/route.ts` — strict body, `400 INVALID_INPUT`, `503` when the forecast is unavailable                                                                                                                                                                                                                                                                                         |
| Feature  | `src/features/journeys/{journey-screen, journey-form, mode-chips, mode-card, impact-ledger, what-if-control}.tsx`                                                                                                                                                                                                                                                                                     |
| Page     | `app/(app)/journeys/page.tsx`                                                                                                                                                                                                                                                                                                                                                                         |
| Docs     | `API.md` (canonical modes, `departureAt`, coverage refusal, resolution limitation), `CHALLENGE_ALIGNMENT.md` R3/R4 → Built, ADR-013 reaffirmed, new **ADR-029** (PM2.5 concentration categories; nearest anchor by absolute instant; journey-level exposure; no summed fare)                                                                                                                          |

**Dependencies / prerequisites.** OD-3.4 answered. Phase 3.1 is not a prerequisite, but both share the ledger
and formula primitives, so building 3.1 first avoids duplicating them. The forecast must be present: with an
expired or unavailable snapshot the screen shows `Not available` + reason and never fabricates a band.

**Acceptance criteria**

1. Exactly three dimension columns, always, with equal visual weight; the DOM contains no score, no "best", no
   "greenest" and no composite element (E2E asserts absence by attribute and by text).
2. Emissions render `Not available` + the reason in every mode. **Amended by the owner for 3.2-a:** no
   qualitative class at all — not "no-tailpipe", not "shared transport", not "tailpipe at kerb" — because a class
   is still a comparison and the factor behind it is unapproved.
3. Cost is `Not modelled` unless the reader typed a fare for that mode; nothing is inferred from distance.
4. Exposure is an ordinal + minutes at the current **PM2.5 concentration category**, labelled "exposure
   opportunity" — never a dose, never `µg inhaled`, never a health outcome, and **never an AQI index**.
   **Amended by the owner for 3.2-a:** exposure is stated **once** for the journey, outside the per-mode rows.
5. What-if recomputes exposure deterministically for the chosen **departure instant** from the nearest published
   anchor, refuses a departure outside forecast coverage, and states the 3-hourly resolution limitation in the
   ledger footer. A date-less hour is not accepted (correction B).
6. Fares are per mode and never summed: there is no "total trip cost", because the modes are alternatives.
7. Fewer than two modes → an explanatory state, not a broken table; distance outside 0.1–100 → inline error.
8. Selecting a mode changes only border/background; no ranking, no elevation that implies a winner.
9. The comparison is server-computed: the client sends inputs, receives values, and recomputes nothing except by
   making another compare request for the new start hour.

**Automated tests and visual QA**

- Unit: `tests/unit/journey-exposure.test.ts` (ordinal at every CPCB band edge, anchor choice incl. ties, minutes
  arithmetic, missing forecast → absent with reason, start-hour clamp, no dose/health vocabulary),
  `tests/unit/journey-emissions.test.ts` (class per mode, numerically absent always, citation present),
  `tests/unit/journey-compare.test.ts` (2–4 modes, duplicates rejected, cost absent by default, always three
  dimensions, identical output for identical input, determinism under an injected clock).
- Contract: round-trip + reject unknown keys, 1 mode, 5 modes, negative distance, unknown mode.
- Route: `tests/unit/journey-route.test.ts` — 200 shape, 400 cases, `no-store`, no household field echoed.
- E2E `tests/e2e/journeys.spec.ts` ×5: example prefilled, mode selection, ledger values, emissions absence text,
  cost hidden then visible, what-if changes only exposure, keyboard slider, EN + HI, no overflow, no score.
- axe 390/1440 EN+HI; screenshots at 390 and 1440 (default, emissions absent, cost entered, what-if shifted).

**Privacy and security.** The endpoint receives distance, minutes, modes, optional fares and a start hour — no
household, no location beyond the coarse area, no identifier. E2E asserts no request contains a `bw.v1` key.
Rate limit 60/min per IP hash (existing convention), `no-store`, strict body.

**Risks and open decisions.** The temptation to add "kg CO₂ saved" is this phase's main honesty risk (R-32).
What-if granularity (C-13) is a stated limitation, not a silent interpolation. ADR-023 is unaffected here.

**Slice 3.2-a — DONE (2026-11-24), corrected same day.** Contracts (`src/contracts/journey.ts`) and the pure
engine (`src/domain/journey.ts`) with **95** unit tests in four files, beside the rewritten
`tests/unit/air-quality.test.ts` (24 cases).

Corrections the owner required after review (full detail in `docs/PHASE_3_2A_CORRECTIONS.md`):

- **A (P0) — classification.** The forecast is PM2.5 **concentration** in µg/m³, so bands now come from the CPCB
  PM2.5 concentration rows (0–30 / 31–60 / 61–90 / 91–120 / 121–250 / above 250). The index-based
  `classifyBand`/`BANDS`/`BAND_THRESHOLDS` were **removed**, not kept beside the new function. Every consumer
  (Today view, forecast chart, plan timeline, API, journey engine) classifies the same value the same way, and
  no surface calls it an AQI.
- **B (P0) — anchor.** `startHour` is replaced by `departureAt`, an ISO 8601 instant with an explicit offset.
  Selection is by absolute instant difference, a tie goes to the earlier timestamp, a departure outside the
  forecast's coverage is a typed `outside_forecast_coverage` absence, and the anchor's own timestamp plus its
  India-local date/time are returned for display.
- **C (P1) — exposure stays journey-level** and is emitted **once**, outside the per-mode rows; pairwise exposure
  is `not-comparable`, and `mode_duration_unavailable` states that mode durations do not exist.
- **D (P1) — no aggregate fare.** `totalEnteredCostInr` and `sumUserCost()` are removed; entered fares and
  pairwise differences remain, and ₹10,000 per mode stays as a typo guard.

Verification: prettier clean, ESLint 0 errors 0 warnings, tsc clean, 459 unit tests in 27 files, coverage
96.23 / 91.32 / 97.46 / 97.61 with unchanged thresholds (85/75/80/85), `next build` green with 12 routes,
today/freshness E2E 155 passed, indoors/household E2E 185 passed. No route, no screen, no dependency, no AI, no
storage key, no network call.

**Slice 3.2-b — built and verified (2026-11-24).** `src/services/journey.ts` (provider → snapshot →
`toJourneyForecast` → `compareJourneys`, plus `getJourneyContext`), `src/contracts/journey-view.ts` (the `meta`
and context shapes, moved to `contracts/` because they cross the wire), `app/api/journey/compare/route.ts`,
`app/(app)/journeys/page.tsx` and `src/features/journeys/*`. Verification: prettier clean, ESLint 0/0, tsc clean,
**520 unit/integration tests in 30 files**, coverage 95.96 / 90.54 / 96.89 / 97.26 with unchanged thresholds,
`next build` **13 routes**, E2E `journeys` **85 passed** (17 × 5), `today`+`freshness` **155**, `indoors` +
`household` + `shell` + `plan-ledger` **330**, axe 0 serious/critical before and after a comparison. No new
dependency, no AI call, no storage key, no commit.

**Completion gate 3.2.** As 3.1, plus: `journeys.spec.ts` green ×5, a DOM assertion proving no score/best
element exists, and an E2E assertion that emissions never produce a number.

---

## 8. Phase 3.3 — Community Clean-Air Brief

**User-visible outcome.** `/community` shows the Mumbai region, a coverage card that says what the data is and
is not (regional model, forecast horizon not observed history, no stations), a 12-hour trend chart, an explicit
"not a ward measurement" statement, and a library of coordinated actions. The reader picks 2–3 and "Copy summary"
produces plain text containing the actions **and** the limitation line, the attribution and the demo label.

**Reused, unchanged**

- `ForecastChart` (hand-drawn SVG, ADR-023), `AirLedger`, `EvidenceBar`, `DemoBadge`, `PageHeader`, `EmptyState`;
  illustration `community-clean-air`.
- `services/air-quality/snapshot.ts` for forecast, freshness and clock metadata — the same absence rules.
- `src/lib/i18n.ts` for the share text: built from keys + interpolated values, never concatenated English.

**Files and layers**

| Layer          | New / changed                                                                                                                                                          |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reference data | `data/reference/community-actions.json` — `id`, `titleKey`, `whyKey`, `tier`, `season`, `sourceId`, `citation`; no accusation language, no neighbour-reporting framing |
| Contract       | `src/contracts/community.ts` — brief output (region, coverage facts `periods`/`modelRun`/`hasStations:false`, trend points, limitation codes, actions), `.strict()`    |
| Domain         | `src/domain/community.ts` — `buildCommunityBrief`, `formatShareSummary({ brief, selectedIds, attribution, demoLabel })`                                                |
| Service/route  | `src/services/community.ts` + `app/api/community/brief/route.ts` (`GET ?area=mumbai`, `no-store`, 400 unknown area, 503 unavailable)                                   |
| Feature        | `src/features/community/{community-screen, coverage-card, community-actions, selection-tray, share-summary-dialog}.tsx`                                                |
| Page           | `app/(app)/community/page.tsx`                                                                                                                                         |
| Docs           | `API.md` (brief endpoint as built), `CHALLENGE_ALIGNMENT.md` R6 → Built, `UX_FLOWS.md` F6 as-built block                                                               |

**Dependencies / prerequisites.** Nothing in the AI phase. Reuses the Today forecast path; a missing forecast
degrades to "actions still apply, labelled seasonal" rather than an empty page.

**Acceptance criteria**

1. The coverage card states, in sentences and in both locales: coarse regional model, forecast horizon (not
   observed history), no stations configured.
2. The "not a ward measurement" notice is on the route and inside the copied text.
3. `formatShareSummary` always contains: the selected actions, the limitation sentence, the attribution block
   from `DATA_SOURCES_AND_LICENSING.md` §8, and the demo label. A unit test asserts each substring.
4. No route, table or field exists for submitting, commenting, liking, ranking or reporting; a route-inventory
   test fails if such a path is ever added.
5. Selecting actions updates a tray with an `aria-live` count; deselection works; zero selected → a state that
   says what to do next.
6. Clipboard denied → fallback dialog with a `<textarea>` and "Select all"; `navigator.share` used when present,
   with the same text.
7. The chart keeps its table fallback and a header that says the trend is a forecast, not observed history.
8. No AI call on first paint (asserted: zero requests to `/api/ai/*`).

**Automated tests and visual QA**

- Unit: `tests/unit/community-brief.test.ts` (coverage facts, action library integrity, forbidden-vocabulary
  scan, trend built from the fixture's own points), `tests/unit/community-summary.test.ts` (limitation,
  attribution and demo label present for 0/1/3 selections; Hindi variant; line wrapping).
- Contract + route: 200 shape, unknown area 400, unavailable 503, `no-store`.
- E2E `tests/e2e/community.spec.ts` ×5: coverage copy, notice, tray `aria-live`, clipboard content assertion
  (permission granted), clipboard-denied fallback dialog, chart table fallback, EN + HI, no overflow, no
  `/api/ai/*` request.
- axe 390/1440 EN+HI; screenshots at 390 and 1440 (default, three selected, share dialog, chart table view).

**Privacy and security.** No personal data, no cookies, no storage: the selection is component state and is gone
on navigation. Copied text comes from keys + brief values, so no English is hardcoded and no user text is echoed.
The endpoint is read-only, `no-store`, behind the shared rate guard.

**Risks and open decisions.** Naming a "building" or "society" can imply precision the data does not have (R-33).
OD-3.11 keeps AI out of this phase; Copilot with `scope=community` is the later summarisation path. ADR-023
remains open and this screen inherits it.

**Completion gate 3.3.** As 3.1, plus: clipboard assertion green in E2E, route-inventory test green, and a
reviewed Hindi copy of the share text.

**Slice 3.3 — built and verified (2026-11-24).** `src/contracts/community.ts` (closed vocabularies + strict
reference/brief schemas), `src/contracts/community-view.ts` (wire `meta`), `src/domain/community.ts`
(`buildCommunityBrief`, `selectTrendWindow`, `orderSelection`, `formatShareSummary`),
`data/reference/community-actions.json` (8 cited actions, 3 approved sources), `src/services/community.ts`,
`app/api/community/brief/route.ts`, `src/lib/rate-limit.ts`, `app/(app)/community/page.tsx` and
`src/features/community/*` (6 files). `ForecastChart` gained `variant="community"` + an optional `points`
subset — it was **not** forked. Verification: prettier clean, ESLint 0/0, tsc clean, **571 tests in 35 files**,
coverage 95.49 / 89.97 / 96.13 / 97.19 with unchanged thresholds (85 / 75 / 80 / 85), `next build` **14
routes** (adds `ƒ /api/community/brief`), E2E `community` **151 passed + 9 skipped** (32 × 5, axe only at
390/1440), axe 0 serious/critical with and without the dialog, five viewports no overflow. The route is
`GET`-only, `no-store` everywhere, behind a 30/min in-process guard that stores no IP. No new dependency, no
AI call, no storage key, no commit. **One owner-review side fix:** the journey route's catch-all now answers
`500 INTERNAL_ERROR` instead of `503`, with `tests/integration/journey-route-error.test.ts`; `503` is reserved
for a source that cannot answer. Docs touched: `API.md` §2, `ARCHITECTURE.md`, `INFORMATION_ARCHITECTURE.md`
§6, `UX_FLOWS.md` F6, `DESIGN.md` §14.2, `TESTING.md`, `CHALLENGE_ALIGNMENT.md` R6, this file, `PROGRESS.md`,
and the new `docs/PHASE_3_3_REPORT.md`.

**Not built, named honestly:** no `GET /api/air-quality/forecast` (the brief carries the same points); no AI
summary (OD-3.11); no selection persistence; no map, geocoder or station layer; the rate limiter is per process
(a multi-instance deployment would need a shared store, recorded as R-48).

---

## 9. Phase 3.4 — AI foundations: provider abstraction, typed contracts, guards, fallback, consent model

> **As built (verified).** `@google/genai@3.6.1` is pinned in `package.json`/`package-lock.json` and imported by
> exactly one module, `src/services/ai/client.ts`; the client bundle scan finds nothing. Contracts landed as
> specified (`src/contracts/errors.ts`, `src/contracts/ai/{shared,briefing,copilot,indoor-coach,what-if}.ts`),
> each with a hand-written JSON-Schema mirror and a parity fixture interpreted by `tests/ai/json-schema-lite.ts`.
> Services: `context` (the only bundle builder), `guards`, `fallback` (composed from two dictionary keys per
> code × workflow, both locales, no digits), `client` (disabled state constructs nothing), `rate-limit` (6/min +
> 200/day, workflow-keyed, no query or IP bypass), `cache` (10-minute TTL, hash only), `telemetry` (allowlist),
> `prompt` (runtime twin of `src/prompts/v1/system.md`), plus `answer.ts` as the single pipeline and
> `evidence-from-view.ts` so a caller cannot inject a value. Consent: `consent.ts`, `consent-store.ts`,
> `consent-provider.tsx`, and one disabled `/settings` section. One route shipped — `POST /api/ai/copilot` — as
> a **disabled foundation**: 200 + deterministic fallback with `generated:false`, 400 on an unknown body key,
> 429 + `Retry-After` on the 7th request in a minute. The eval harness holds **107 cases, 25 adversarial**
> (OD-3.10), all `synthetic`, and prints `QUALITY GATES: NOT MEASURED (synthetic outputs)`. Verification:
> 674 unit/integration tests in 48 files, coverage 94.83 / 89.35 / 94.89 / 96.58 (thresholds unchanged
> 85/75/80/85), `next build` with 14 app routes, `npx tsx scripts/ai-eval.ts` 107/107. Docs: `AI_ARCHITECTURE.md`
> §9, `AI_EVALUATION.md` §4, `API.md` §3, `SECURITY.md` §9, `DESIGN.md` §14.3, `TESTING.md`, `ARCHITECTURE.md`,
> `DATA_SOURCES_AND_LICENSING.md` §7.2, `IMPLEMENTATION_ROADMAP.md`, **ADR-030**, **ADR-031**,
> `PROGRESS.md`, and `docs/PHASE_3_4_REPORT.md`. Local additions beyond the plan: `src/lib/canonical-json.ts`
> (shared hashing), `src/services/ai/{answer,eval,evidence-from-view}.ts`, `tests/ai/json-schema-lite.ts`.
> Risks added: **R-53…R-57**; Phase 3.5 adds **R-58…R-60**; Phase 3.6 adds **R-61…R-63**.

**User-visible outcome.** None by design. This phase produces the machinery that makes every later AI surface
either correct or visibly deterministic. The one user-visible change is in `/settings`: a disabled AI section
that states plainly that AI is not configured in this build.

**Reused, unchanged**

- `src/lib/env.ts` (`AI_ENABLED`, `GEMINI_API_KEY`, `GEMINI_MODEL` allowlist, `AI_TIMEOUT_MS`,
  `AI_RATE_LIMIT_PER_MIN`) — no new env variable unless OD-3.5 requires one (it does not: consent is local).
- `src/lib/local-store.ts` for the consent record (same `bw.v1.` namespace, same strict/discard rules).
- `src/domain/evidence.ts` (`EvidenceValue`, `AbsenceReason`), `src/domain/plan.ts` (rule ids),
  `src/domain/today.ts` (view model) — the bundle builder consumes these and nothing else.
- `app/api/air-quality/route.ts` error shape, `no-store` convention, `app/api/health/ready/route.ts` AI field.

**Files and layers**

| Layer        | New / changed                                                                                                                                                                                                                                                                                   |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dependency   | `@google/genai@3.6.1` — **only on OD-3.1 approval**, pinned, server-only import                                                                                                                                                                                                                 |
| Errors       | `src/contracts/errors.ts` — enumerated `code` values incl. `RATE_LIMITED`, `AI_TIMEOUT`, `AI_INVALID_OUTPUT`, `AI_REFUSED`, `AIR_QUALITY_UNAVAILABLE`, `PROVIDER_UNAVAILABLE`                                                                                                                   |
| AI contracts | `src/contracts/ai/shared.ts` (`style`, `language`, `evidenceId` pattern, refusal shape, `aiMetaSchema`) and one file per workflow: `briefing.ts`, `copilot.ts`, `indoor-coach.ts`, `what-if.ts`. Each exports a Zod schema **and** a hand-written JSON-Schema mirror with a parity fixture file |
| Consent      | `src/contracts/consent.ts` + `src/lib/consent-store.ts` + `src/components/providers/consent-provider.tsx` (same `useSyncExternalStore` + hydrated-flag pattern as the household provider)                                                                                                       |
| Services     | `src/services/ai/{client,context,guards,fallback,rate-limit,cache,telemetry,prompt}.ts`                                                                                                                                                                                                         |
| Prompts      | `src/prompts/v1/{system,briefing,copilot,indoor-coach,what-if}.md` + `CHANGELOG.md`                                                                                                                                                                                                             |
| Harness      | `scripts/ai-eval.ts`, `tests/ai/datasets/*.json` (107 cases per OD-3.10), `tests/ai/recordings/*.json` (**synthetic, labelled**), `tests/ai/results/` (git-ignored)                                                                                                                             |
| Docs         | `AI_ARCHITECTURE.md` (briefing transport, cache wording), `AI_EVALUATION.md` (three-mode harness, 107 cases, "not measured" rule), new **ADR-030** (consent model + data-class boundary), **ADR-031** (synthetic recordings cannot produce a measured gate)                                     |

**Architectural boundary this phase establishes (the point of the phase)**

```
route handler  ──►  context.ts      builds an allowlisted bundle from EvidenceValue + rule records only
                ──►  guards.ts       evidence ids ∈ bundle · numeric tokens ∈ bundle values · schema
                ──►  fallback.ts     one deterministic template per workflow, keyed by failure code
                ──►  telemetry.ts    allowlisted log fields; a log record physically cannot carry a question
```

There is no code path from a raw provider payload, a `localStorage` value or a request body into a prompt except
through `context.ts`, and `context.ts` accepts only typed evidence and rule records. Household enums enter only
when the consent record allows it, and only as booleans/enums — never as free text.

**Consent model (OD-3.5)**

```ts
// stored at bw.v1.consent, strict, v:1, discarded (not migrated) if it does not parse
{ v: 1, savedAt: string, aiNarration: boolean, shareHouseholdContext: boolean }
```

- `aiNarration` off ⇒ no request is made at all; every AI surface renders its deterministic fallback.
- `shareHouseholdContext` off ⇒ the request body **omits** `household` entirely (not an empty object), so the
  server cannot distinguish "declined" from "not provided" — by design.
- Plan check state, plan ledger keys and room size never enter a bundle; `context.ts` has no accessor for them.

**Dependencies / prerequisites.** OD-3.1 (dependency + spend), OD-3.5 (consent shape), OD-3.6 (harness mode),
OD-3.9 (`formula` field), OD-3.10 (case count). Phases 3.1–3.3 do **not** block this phase and are not blocked
by it.

**Acceptance criteria**

1. The SDK is imported by exactly one module (`services/ai/client.ts`) and appears in zero client chunks
   (build-output scan for `GEMINI` / `AIza`).
2. Every workflow has a Zod schema and a JSON-Schema mirror, and a parity test feeds identical payloads through
   both with identical verdicts.
3. Guards reject: unknown evidence id, duplicate id, id from another scope, a numeric token absent from the
   bundle (`87` when the bundle says `86`), a unit mismatch, an empty answer.
4. Every failure code in the matrix maps to exactly one deterministic fallback template, in both locales.
5. The rate limiter returns 429 with `Retry-After` on the 7th request inside a minute; the daily cap is a
   separate counter; neither is bypassable by a query parameter.
6. An answer cache hit returns the same text without a client call, and is keyed by a hash (no question text in
   the key, no user identifier anywhere).
7. A log record cannot contain a `question`, `household`, `consent` or `ledger` field — asserted by type and by
   test.
8. `npx tsx scripts/ai-eval.ts` runs all 107 cases in synthetic mode in under 5 s and prints, at the end,
   `QUALITY GATES: NOT MEASURED (synthetic outputs)` — it must not print a percentage that implies a measurement.
9. With `AI_ENABLED=false` (the default and the only state in this build), no route constructs a client, and a
   request to any `/api/ai/*` route returns the deterministic fallback with `generated:false`.

**Automated tests and visual QA**

- Unit: `tests/unit/ai-contracts.test.ts` (parity, strictness, maxLengths), `tests/unit/ai-guards.test.ts`
  (evidence/numeric/unit/empty, format variants `86` / `86.0` / `86 µg/m³`), `tests/unit/ai-fallback.test.ts`
  (one template per code, both locales), `tests/unit/ai-rate-limit.test.ts`, `tests/unit/ai-cache.test.ts`,
  `tests/unit/ai-telemetry.test.ts`, `tests/unit/consent-store.test.ts`, `tests/unit/ai-context.test.ts`
  (raw provider object rejected; ledger value has no accessor; consent off ⇒ household absent from the bundle).
- Harness: `tests/ai/harness.test.ts` — fails loudly on a missing recording, a `promptVersion` mismatch and a
  bundle-hash mismatch; refuses to print gate metrics for synthetic recordings.
- No visual QA: nothing is rendered. `/settings` AI section screenshot at 390 and 1440 (disabled state).

**Privacy and security.** This is the phase where the risk concentrates, so the controls are structural: server-
only import, one bundle builder, allowlisted logs, no cookie, no session, no per-user cache key, `.strict()`
bodies, length caps (question 500, history 6 × 2000, enum-only household), and the consent record stored locally
with the same strict/discard rule as every other key. `Clear my data` is extended to remove `bw.v1.consent`.

**Risks and open decisions.** Installing a third-party SDK on a machine with no committed lockfile baseline is
R-11-style supply chain exposure: pin exactly, `npm ci`, audit. The synthetic-recordings decision (OD-3.6) is the
phase's honesty hinge — if the owner prefers, the harness ships and 3.6–3.9 block until a capture run is approved.

**Completion gate 3.4**
`npm ci` from the pinned lockfile · format/lint/typecheck clean · full unit suite green including the eight new
AI test files · `npx tsx scripts/ai-eval.ts` prints the not-measured banner and exits 0 · `next build` green ·
bundle scan for `GEMINI`/`AIza` returns nothing outside `server/` chunks · `docs/PROGRESS.md` entry with the
exact commands.

---

## 10. Phase 3.5 — AI trust surfaces, consent UI, methodology v2

**User-visible outcome.** `/settings` gains an AI section with two switches, a plain list of what is sent and
what is not, and a working "Use without AI" path. `/methodology` gains a section that explains, in the reader's
language, what the model does, what it cannot do, which model is configured, and what Google's free tier may do
with the text. No generated text can appear anywhere without a label.

**Reused, unchanged**

- `--surface-ai`, `--border-ai`, `--teal-*` tokens (ADR-005); `BasisBadge`, `EvidenceBar`, `EmptyState`;
  illustration `ai-explanation-visual`.
- `components/ui/{button,badge,card,tooltip}` + `sonner` for the one copy confirmation.
- `features/household/household-settings.tsx` (labelled groups, `aria-pressed` chips, truthful `ClearResult`) as
  the pattern for the consent panel.

**Files and layers**

| Layer       | New / changed                                                                                                                   |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------- |
| AI surfaces | `src/features/ai/{ai-surface,ai-badge,ai-disclosure,fallback-answer,refusal-card,evidence-chips,scope-chip,ai-unavailable}.tsx` |
| Settings    | `src/features/settings/ai-consent.tsx`; `app/(app)/settings/page.tsx`; `clearAllLocalData` extended                             |
| Methodology | `app/(app)/methodology/page.tsx` section on how AI is used; `src/features/methodology/*` addition                               |
| i18n        | new namespaces `ai.*`, `settings.ai.*`, `methodology.ai.*` in both locales (estimated +55 keys/locale)                          |
| Docs        | `DESIGN.md` §13 (mobile evidence panel becomes inline, C-11), `SECURITY.md` §4 consent row, `UX_FLOWS.md` F10 + F1 correction   |

**Dependencies / prerequisites.** Phase 3.4 (contracts, consent store, fallback selector). Blocking for 3.6–3.9.

**Acceptance criteria**

1. Consent defaults are off, the copy says so, and turning both off leaves every screen complete: each AI
   surface renders its `FallbackAnswer` with the "not AI" header.
2. The panel lists exactly: the air-quality facts, the rule ids, the question text, and — only with the second
   switch — the household enums. It states that plan check state, room size and any name are never sent.
3. `AiBadge` carries the model id reported by `/api/health/ready`, not a hardcoded string.
4. `FallbackAnswer` is distinguishable by structure (header text, sunken surface, `data-ai="fallback"`), not by
   an error colour; a component test asserts the fallback and the AI card are different components.
5. `RefusalCard` renders two redirect actions, both real links, and no AI card styling.
6. Clearing data removes `bw.v1.consent`, and the number shown is the real number removed.
7. `/methodology` states which model is configured, what is deterministic, what the free tier may do with a
   prompt, and how to report a bad answer — with no accuracy claim we have not measured.
8. Switching language changes labels and fallback copy; the model id stays Latin.

**Automated tests and visual QA**

- Component: `tests/unit/ai-surfaces.test.tsx` — every generated block includes a label; fallback and refusal are
  distinct; evidence chips require an id present in the bundle; the answer region is `aria-live="polite"`.
- Unit: consent switches persist through a reload; `clearAllLocalData` removes consent; with consent off, no
  household string appears in any rendered node (text scan).
- E2E `tests/e2e/ai-consent.spec.ts` ×5: default off → fallback visible; enable → mocked request carries only
  allowed fields; disable again → fallback; clear data removes the record; EN + HI; axe.
- axe 390/1440 EN+HI on `/settings` and `/methodology`; screenshots at 390 and 1440 (consent off, consent on,
  fallback block, refusal card).

**Privacy and security.** The consent copy is the draft in `SECURITY.md` §4, reviewed for plain language, shown
before the first call, and never inside a modal that blocks the product. No dark pattern: the fallback is never
presented as broken or degraded in a way that pressures consent. The disclosure names the free-tier data-use
fact in the reader's own words.

**Risks and open decisions.** Wording risk (R-16 style): consent copy that reads like a health claim or a
guarantee. OD-3.5 governs the two switches; OD-3.8 governs how language is stated on the label.

**Completion gate 3.5.** As 3.4 plus: `ai-consent.spec.ts` green ×5, axe 0 on both routes, and a reviewed
screenshot pair in both languages.

> **As built (2026-11-25).** Ten files under `src/features/ai/` (`ai-status.ts` plus `ai-badge`, `ai-surface`,
> `ai-disclosure`, `evidence-chips`, `scope-chip`, `fallback-answer`, `refusal-card`, `ai-unavailable`,
> `ai-preview`), `src/features/settings/ai-consent.tsx`, `src/features/methodology/ai-methodology.tsx`. The
> deterministic fallback composition moved to `src/domain/ai-fallback.ts` because UI code may not import a
> service (ADR-032); `src/services/ai/fallback.ts` is now a `server-only` re-export so the server keeps one
> import path. The narrator state is read from `/api/health/ready` (`checks.ai`), never from `process.env`, so
> the boundary test now asserts that **no** UI file reads `AI_ENABLED`. 92 net new message keys per locale
> (741 each). Verification: 713 unit/integration tests in 49 files, coverage 95.41/89.80/95.95/97.08, 63 new
> E2E cases across the five viewports, axe 0 serious/critical on both routes in EN and HI. Two new risks:
> **R-58** (a preference can still be misread as activation — mitigated by copy and a component test) and
> **R-59** (the E2E shell shares one in-process rate bucket, so a run can end in `RATE_LIMITED`; the test
> asserts the request body, which is the claim, and accepts either honest terminal state).

---

## 11. Phase 3.6 — AI-1 Daily Briefing (Today)

**User-visible outcome.** Today's `BriefingPreview` card becomes a four-part briefing: what today looks like,
what it means, the one next action, and the limitation — written by the model when consent is on and by the rule
engine otherwise. The card always carries an AI label with the model id, or the "not AI" header, plus evidence
chips.

**Reused, unchanged**

- `src/domain/today.ts` / `src/domain/plan.ts` (bundle source), `features/today/briefing-preview.tsx`
  (replaced in place), `features/today/today-dashboard.tsx` layout, `EvidenceBar`, `DemoBadge`, freshness badge.
- `services/today.ts` — the server already has the exact view model the plan step describes; the briefing bundle
  is built from it, not from a second source.
- Phase 3.4 `context.ts` / `guards.ts` / `fallback.ts`; Phase 3.5 surfaces.

**Files and layers**

| Layer    | New / changed                                                                                                                                            |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contract | `src/contracts/ai/briefing.ts` (shipped in 3.4; wired here)                                                                                              |
| Service  | `src/services/ai/briefing.ts` — bundle from `getTodayView`, cache key = hash(bundle + style + language)                                                  |
| Route    | `app/api/ai/briefing/route.ts` — `POST`, strict body `{ factsId, style, language, household? }`; `200` always with fallback inside; `429` for rate limit |
| Features | `features/today/briefing-preview.tsx` rewritten; `features/ai/ai-briefing.tsx`                                                                           |
| i18n     | `today.briefing.*` additions; fallback templates keyed per rule                                                                                          |
| Docs     | `AI_ARCHITECTURE.md` §3 as-built, `API.md` §4 briefing body, `CHALLENGE_ALIGNMENT.md` R1 → Built (AI half)                                               |

**Dependencies / prerequisites.** 3.4, 3.5. Not dependent on 3.1–3.3. OD-3.7 (JSON, not SSE), OD-3.8 (language).

**Acceptance criteria**

1. `summary` ≤ 480 chars, `meaning` ≤ 240, 1–3 `actions` each bound to a supplied `ruleId`, one `limitation`,
   and `evidenceIds ⊆ bundle`; anything else falls back.
2. The card always ends with exactly one next action that already exists in the deterministic plan — the model
   cannot add one.
3. Fallback text is the rule titles + their why lines, identical in shape, labelled "BreatheWise explanation
   (not AI)".
4. No number appears in generated text that is not in the bundle (numeric guard), including percentages — a
   percentage would have to exist in the bundle to survive, and none does.
5. With AI disabled, no network request leaves the page; the card renders server-side deterministic text.
6. `factsId` from another day or another area is rejected with `400`, not silently narrated.
7. The card has one `aria-live="polite"` region, a labelled `section`, and no focus movement on arrival.

**Automated tests and visual QA**

- Unit: `tests/unit/ai-briefing-route.test.ts` with a mocked client — success, timeout, 429 upstream, invalid
  schema, unknown evidence id, numeric mismatch, empty answer, budget exhausted, AI disabled; each asserts the
  same `200` envelope with `fallbackUsed:true` and a specific reason code.
- Guard test: a model answer citing `rule.evening-99` is replaced by the fallback (asserted by text equality with
  the template, not by a substring).
- E2E `tests/e2e/briefing.spec.ts` ×5 using `page.route` to fulfil `/api/ai/briefing` (no network): AI state,
  fallback state, refusal-free, EN + HI, axe.
- Screenshots 390 and 1440: AI card, fallback card, loading skeleton.

**Privacy and security.** The bundle carries booleans/enums only when `shareHouseholdContext` is on; the request
body is validated `.strict()`; the server never logs the question or the bundle; the cached answer is keyed by a
hash and expires in 10 minutes.

**Risks and open decisions.** Latency (first paint must never wait for the model — the card renders deterministic
text first, then swaps). Prompt quality is unmeasured until OD-3.6 is resolved, so this phase's gate is
_behavioural_, not qualitative, and says so.

**Completion gate 3.6.** All eight failure codes produce a rendered fallback in a mocked route test (not just in
a selector test) · `briefing.spec.ts` ×5 green · axe 0 · bundle/stdout scan shows no question or household value
in logs.

> **As built (2026-11-25).** `app/api/ai/briefing/route.ts` (one JSON response, OD-3.7), `src/services/ai/briefing.ts`
> (facts id + the shared pipeline), `src/domain/briefing.ts` (the deterministic four parts and the facts hash),
> `src/features/ai/ai-briefing.tsx` and a rewritten `src/features/today/briefing-preview.tsx`; props threaded
> through `app/(app)/page.tsx` → `TodayDashboard`. One new test file per layer:
> `tests/unit/ai-briefing-route.test.ts` (32 cases) and `tests/e2e/briefing.spec.ts` (58 across five viewports).
> 14 new message keys per locale (752 each). Verification: 745 unit/integration tests in 50 files, coverage
> 95.12/88.88/94.63/96.70, `next build` 15 app routes. **The dataset stayed at 107 cases / 25 adversarial**, and the
> OD-3.8 Hindi subset is now named (`HINDI_SUBSET_IDS`, 12 ids) instead of implied. New risks **R-61…R-63**.

---

## 12. Phase 3.7 — AI-2 Copilot (the signature capability)

**User-visible outcome.** `/copilot` becomes a working, scope-aware conversation: suggested prompts derived from
the current facts, streamed answers, evidence chips that open the evidence panel, a calm refusal with two
redirects, an honest rate-limit state, and a visible "what the assistant can see" scope chip.

**Reused, unchanged**

- `src/features/copilot/copilot-screen.tsx` header, route and `?scope=` handling (already deep-linkable),
  `src/lib/navigation.ts` `scopeForPath` / `scopeLabelKey` (C-4 names apply), `EvidenceBar`, `DemoBadge`,
  `BasisBadge`, `EmptyState`, `ErrorState`; illustration `ai-explanation-visual`.
- `services/today.ts` and (after 3.1–3.3) the indoor, journey and community services as scope-limited bundle
  sources — the bundle builder from 3.4 accepts each of them behind the same allowlist.

**Files and layers**

| Layer    | New / changed                                                                                                                                                                                                                                                           |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contract | `src/contracts/ai/copilot.ts` — question ≤ 500, `scope` enum, `history` ≤ 6 × 2000, `style`, `language`; answer: `directAnswer` ≤ 400, `why[]` ≤ 4 × 220, `limitation`, `evidenceIds` 1–6, optional `refusal { reason, redirects[2..] }`                                |
| Service  | `src/services/ai/copilot.ts` — scope → bundle (`today` / `community`), user-only history, one `answerWithAi` call                                                                                                                                                       |
| Route    | `app/api/ai/copilot/route.ts` — `POST`, one JSON envelope; strict body `{ question, scope, language, style, history, household? }`                                                                                                                                      |
| Feature  | `src/features/copilot/{copilot-screen (rewrite), conversation, answer-view, composer, suggested-prompts, rate-limit-notice}.tsx`, `src/features/copilot/{use-copilot.ts, copilot-scope.ts}`, `src/domain/copilot-response.ts`, `src/services/ai/evidence-from-brief.ts` |
| i18n     | `copilot.*` expansion (+40 keys/locale incl. refusal reasons and redirect labels)                                                                                                                                                                                       |
| Docs     | `API.md` §4.0 as-built (one JSON body, two scopes, user-only history), `UX_FLOWS.md` F7 as-built block, `SECURITY.md` §5.4 (untrusted history), ADR-035/ADR-036                                                                                                         |

**Dependencies / prerequisites.** 3.4, 3.5. Scope bundles improve as 3.1–3.3 land but the `today` scope works
immediately. OD-3.8 (Hindi subset), OD-3.11 (community summary lives here, not as a fifth workflow).

**Acceptance criteria**

1. **One JSON document per question** (OD-3.12): evidence chips and citations appear only after the whole answer has
   validated, and a malformed body renders the deterministic fallback with no chip from the draft.
2. A structured refusal renders `RefusalCard` with a reason and ≥ 2 working redirects, and is a `200`, never an
   error state; refusal detection is the schema field, not string matching.
3. Out-of-scope questions get a refusal; in-scope questions never do (asserted on both directions of the eval
   dataset once measured, and on 4 fixed cases with mocks now).
4. History is client-held only: a reload shows the empty state, and no `bw.v1.*` write occurs during a
   conversation (asserted by snapshotting `localStorage` before and after).
5. The composer enforces 500 chars client and server side; `Enter` sends, `Shift+Enter` newlines, focus returns
   to the composer after each send.
6. Rate limit (6/min) → inline notice with a countdown, composer disabled with a reason, no global error page.
7. Stop aborts the browser request and says so plainly; it never claims the upstream provider stopped processing.
8. The scope chip names exactly what the model received; with `shareHouseholdContext` off it never claims the
   household is included.

**Automated tests and visual QA**

- Unit: `tests/unit/copilot-contract.test.ts` (33 — request schema, unsupported scopes, user-only history caps,
  assistant-role rejection, envelope reader, scope-filtered chips), `tests/unit/copilot-evidence.test.ts` (7 — both
  bundles, no indoor/journey id), `tests/unit/copilot-screen.test.tsx` (19 — empty state, sends, fallback, refusal,
  stop, retry, 429, clear, scopes, consent).
- Route integration: mocked client for success / timeout / upstream 429 / invalid schema / invented id /
  invented number / empty / budget.
- E2E `tests/e2e/copilot.spec.ts` ×5 (22 tests, all AI responses mocked): suggested prompt → answer → chips;
  refusal; fallback; malformed body; rate-limit notice; stop; retry; keyboard-only; no assistant-role history;
  unsupported `indoors`/`journeys`; EN + HI; storage untouched; axe at 390/1440.
- Screenshots 390 and 1440 under `docs/screenshots/phase-3-7/` (empty, fallback answer, unsupported scope,
  community scope, desktop, Hindi).

**Privacy and security.** Question text is the one genuinely sensitive input (A4). It is never logged, never
persisted, never used as a cache key, and never stored in the thread beyond the session. Injection defence is
structural (allowlisted bundle, strict schema, guards) and is exercised by the 25-case adversarial suite once
recorded mode is available; until then the eight documented cases run against the guards with synthetic outputs
and the report says "not measured".

**Risks and open decisions.** Model quality on refusals is the largest unmeasured risk in Phase 3 (R-34). SSE in
Next route handlers needs care with buffering and aborts (R-35). Copilot is the surface most likely to overclaim
medical safety; the forbidden-phrase gate applies here first.

**Completion gate 3.7.** `copilot.spec.ts` ×5 green · malformed-body assertion green · refusal renders with
two redirects in a mocked test · rate-limit path green · axe 0 · screenshots reviewed · `PROGRESS.md` entry.

> **Status (2026-11-25): built and verified.** OD-3.12, OD-3.13, OD-3.14 (amended) and OD-3.15 are implemented;
> the design audit is in `docs/PHASE_3_7_PREFLIGHT.md` and the as-built outcome, numbers and remaining risks are in
> **`docs/PHASE_3_7_REPORT.md`**. What changed against the design text above: the transport is **one JSON response**
> (SSE withdrawn, ADR-035); the scope allowlist is **`today|community`** with an explicit unsupported-scope panel
> (ADR-036); `history` is **user-role only**; `/settings` makes **no request at all**; and the daily-briefing
> upgrade-on-visit question (**R-63**) is still **unresolved** and untouched by this phase.

---

## 13. Phase 3.8 — AI-3 Indoor Coach

**User-visible outcome.** On `/indoors`, "Explain my plan" adds a short narrative that prioritises the actions the
deterministic engine already produced, in the household's own terms — and can never add, remove or re-tier an
action.

**Reused, unchanged.** Phase 3.1's plan (ids, tiers, why keys), Phase 3.5 surfaces, Phase 3.4 guards,
`AirLedger`/`FormulaBlock` layout.

**Files and layers.** `src/contracts/ai/indoor-coach.ts` (shipped in 3.4; `priorityOrder` is an array of plan
ids with no free-text field for a new action) · `src/services/ai/indoor-coach.ts` (permutation validator before
render) · `app/api/ai/indoor-coach/route.ts` · `src/features/indoors/indoor-coach.tsx` · `indoors.coach.*` keys ·
`API.md` §4 as-built.

**Dependencies / prerequisites.** 3.1 (a plan to narrate), 3.4, 3.5.

**Acceptance criteria**

1. `priorityOrder` must be a **multiset permutation** of the supplied plan ids. An added id, a removed id or a
   duplicate fails validation and renders the fallback (plan order + tier headings).
2. The rendered coach lists the same actions as the tile list, in the coach's order, with no extra row.
3. With `shareHouseholdContext` off, the coach may not mention purifier/incense/exhaust answers and the request
   omits them; a test scans the rendered text for household vocabulary.
4. The limitation line states that indoor guidance is not a measurement and that the app has no indoor sensor.
5. No `µg/m³` appears in coach text (guard + test).

**Automated tests and visual QA**

- Unit: `tests/unit/indoor-coach-permutation.test.ts` (identity, reorder, added id, removed id, duplicate,
  empty plan, wrong scope ids), route integration for all failure codes, a fallback equality test.
- E2E `tests/e2e/indoors.spec.ts` additions ×5 with a mocked route: coach success, coach fallback, coach refused
  when consent off, EN + HI.
- axe 390/1440; screenshots 390 and 1440 (plan + coach, fallback).

**Privacy and security.** The request carries plan ids and tiers only (plus household enums if consented). Plan
check state is never included — the coach cannot learn what the reader marked done.

**Risks and open decisions.** The permutation rule is the strongest anti-invention control in the product; the
risk is a schema that quietly allows a `sentence` field on an unknown id (R-36). Keep the schema closed.

**Status (2026-11-25): built and verified.** OD-3.16–3.21 approved and implemented; the as-built record is
**`docs/PHASE_3_8_REPORT.md`** and the architecture is **ADR-037**. Three statements in the design text above are
superseded by those decisions: the request carries **original inputs** (not "plan ids and tiers", OD-3.17); the coach
requires **both** consents and, with either off, makes **no request at all** (OD-3.20 — stricter than criterion 3 as
written); and the bundle is capped at the **first six actions in plan order** with the cap disclosed (OD-3.18).
Criterion 1 (permutation), 2 (same actions), 4 (limitation) and 5 (no µg/m³) hold exactly as written.

**Completion gate 3.8.** Permutation tests green (identity, reorder, added id, removed id: `priority_mismatch` and
`evidence_unknown` asserted) · an E2E assertion that the coach's action count equals the plan's · axe 0 · no request on
mount · no room, size or client plan in any body.

---

## 14. Phase 3.9 — AI-4 What-if Planner

**User-visible outcome.** On `/journeys`, changing the start hour or the mode produces a short narrative of what
moved: exposure, emissions and cost named separately, with the caveat — never a single "better" verdict.

**Reused, unchanged.** Phase 3.2's `compareJourneys` (both deltas computed before the call), Phase 3.5 surfaces,
Phase 3.4 guards.

**Files and layers.** `src/contracts/ai/what-if.ts` (`tradeoffs` exactly three dimension entries; **no** `score`
or `recommended` field) · `src/services/ai/what-if.ts` (single-"better" heuristic before render) ·
`app/api/ai/what-if/route.ts` · `src/features/journeys/what-if-narration.tsx` · `journeys.whatIf.*` keys ·
`API.md` §4 as-built.

**Dependencies / prerequisites.** 3.2, 3.4, 3.5.

**Acceptance criteria**

1. Exactly three trade-off dimensions, one sentence each; the schema physically cannot express a ranking.
2. A sentence that asserts a single option is "better"/"best"/"cleanest" without naming a dimension is replaced
   by the deterministic fallback (heuristic test with six crafted phrasings).
3. Every number in the narration exists in the comparison payload (numeric guard), including the absent-case
   wording for emissions.
4. With emissions absent (the default), the narration says the comparison is not available and why — it never
   invents a saving.
5. Narration is regenerated only when the comparison actually changes (same inputs ⇒ cache hit, no second call).

**Automated tests and visual QA**

- Unit: schema has no ranking field (type-level and runtime), dimension set exactly three, heuristic cases,
  numeric guard on the delta payload, cache key stability.
- Route integration for all failure codes; fallback equality.
- E2E `tests/e2e/journeys.spec.ts` additions ×5 with a mocked route: narration with three named dimensions,
  fallback, no ranking vocabulary anywhere in the DOM, EN + HI.
- axe 390/1440; screenshots 390 and 1440.

**Privacy and security.** Input is the deterministic comparison (distance, modes, fares, hours) — no household,
no identifier. Same rate guard and `no-store`.

**Risks and open decisions.** The heuristic is a guard, not a validator; a subtly ranked sentence could pass
(R-37). Mitigation: forbidden-word scan on rendered output in E2E plus the eval `mustNotMention` list.

**Completion gate 3.9.** Three-dimension schema proven by test · heuristic green on six phrasings · no ranking
vocabulary in the DOM · axe 0 · all four workflows now have a mocked-failure test each.

**As built (2026-11-26; ADR-038).** The transport sentence changed with the owner's OD-3.22: the request carries **two
original input sets**, not a comparison, and the server recomputes both with one provider and one clock. The
single-"better" heuristic this plan assumed already existed was **never written** — Phase 3.9 wrote it
(`src/domain/what-if-verdict.ts`) and added the guard observation `universal_verdict` (OD-3.24). The trigger is an
explicit **Explain what changed** button (OD-3.23), a different distance is refused (OD-3.25), and the prompt stayed at
`v2` (OD-3.26). Six English phrasings plus the five Hindi ones pass; the E2E forbidden-word scan is green; the DOM
contains no ranking vocabulary.

---

## 15. Phase 3.10 — Hardening, parity and production readiness

**User-visible outcome.** Nothing new to look at, everything better to use: complete Hindi copy, keyboard and
screen-reader paths on every new surface, no layout break at 360/390/768/1366/1440, and a build that can be shown
without explaining a caveat away.

**Reused, unchanged.** The existing five Playwright projects, the axe helper pattern, `screenshots.spec.ts`,
`.cache/*.cjs` auditing scripts, the coverage thresholds (85/75/80/85).

**Files and layers**

| Work              | Files                                                                                                                                                                                                                             |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Honesty gate      | `scripts/verify-honesty.ts` (roadmap 2.7): every rendered number traces to an `EvidenceValue`, a formula or a cited constant; a deliberately untraceable number fails the gate (`--self-test` proves it in memory)                |
| Header assertions | `tests/e2e/headers.spec.ts` — CSP/HSTS/nosniff/COOP/Permissions-Policy present on every route; zero CSP violations during a full pass (implementation exists, the test does not)                                                  |
| Bundle scan       | `tests/unit/bundle-scan.test.ts` + a `verify` step asserting no `GEMINI`, no `AIza`, no `gemini-` string in client chunks                                                                                                         |
| Hindi parity      | extend the existing key-parity test to the new namespaces; `lang` attribute assertions; numeral/unit checks                                                                                                                       |
| A11y deep pass    | keyboard-only walk of `/indoors`, `/journeys`, `/community`, `/copilot`; 200 % zoom; `prefers-reduced-motion`; focus restoration after a complete answer lands; manual NVDA notes recorded (a human step, stated as such)         |
| Perf              | LCP/CLS/INP budgets on mid-range emulation; measure route-attributed JavaScript before any code-splitting; confirm the chart is a pure SVG render from props (no per-frame work — there are no frames: OD-3.12 removed streaming) |
| Docs              | `TESTING.md` matrix rows, `SECURITY.md` §7 checklist items ticked with evidence, `CHALLENGE_ALIGNMENT.md` R1–R7 statuses, `docs/PHASE_3_REPORT.md`, `PROGRESS.md`                                                                 |

**Dependencies / prerequisites.** Every earlier phase. This phase cannot start while any of them is open.

**Acceptance criteria**

1. `scripts/verify-honesty.ts` fails on a deliberately inserted untraceable number and passes on the tree (both
   proven, and the failing run quoted in the report).
2. Header test green on all 12+ routes; zero CSP violations.
3. Bundle scan green; `@google/genai` appears in no client chunk.
4. All new copy exists in both locales; a missing Hindi key fails the type check, not the UI.
5. axe: 0 serious/critical on 7 routes × 2 locales × 390/1440.
6. Keyboard-only completion of the four new journeys, documented step by step.
7. Reduced-motion review: no typed-out character animation; a complete JSON answer appears as one block and is announced once.
8. Coverage stays at or above the existing thresholds; unit count grows with every phase (target ≥ 320).
9. `npx playwright test` full suite green at `--workers=1`.
10. A readiness note states plainly: data is synthetic demo data, no live provider, AI quality gates **not
    measured** unless OD-3.6 was answered.

**Automated tests and visual QA.** The full suite plus the new specs; a final screenshot set (`docs/screenshots/
phase3/`) reviewed by the owner at 390 and 1440 for the four new screens in four states each.

**Privacy and security.** Close `SECURITY.md` §7 items that are now testable; re-run the privacy probe across all
new routes (no `bw.v1`, no plan key, no household enum in any request when consent is off); `npm audit --omit=dev
--audit-level=high` clean.

**Risks and open decisions.** The main risk is claiming Phase 3 "complete" while a quality gate is unmeasured —
prohibited here. Readiness is reported with an explicit conditions list instead.

**Completion gate 3.10.** Every command above quoted with its actual output in `docs/PHASE_3_REPORT.md` · owner
review of that report · no commit, push or deploy.

---

## 16. New risks introduced by Phase 3

Continues the existing register (R-1 … R-21 in `docs/PROGRESS.md`).

| #    | Risk                                                                                                                                                                                  | Impact                                                                                              | Mitigation                                                                                                                                                                                                                                                                |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R-22 | AI quality gates cannot be measured without an approved live capture run (C-6)                                                                                                        | R5 cannot be claimed as "built and measured"                                                        | Three-mode harness; gates print **NOT MEASURED**; R5 status recorded as "built, not yet measured" unless OD-3.6 is answered                                                                                                                                               |
| R-23 | Free-tier prompt data-use disclosure is drafted by engineers, not lawyers                                                                                                             | A reader could be misled about what Google may do with a prompt                                     | Plain-language disclosure in consent + `/methodology`; owner review of the wording before any live call; no compliance claim anywhere                                                                                                                                     |
| R-24 | Indoor guidance content could drift into implied efficacy                                                                                                                             | A "clears smoke in 20 minutes" sentence would be a fabricated outcome                               | Cited action library only; forbidden-phrase scan; no effectiveness numbers in the contract at all                                                                                                                                                                         |
| R-25 | Room dimensions create a new data class (a fact about a home)                                                                                                                         | Small privacy increase                                                                              | Session-only, never persisted, never transmitted, explicitly stated in the card (OD-3.3)                                                                                                                                                                                  |
| R-26 | What-if implies hourly precision the 3-hourly fixture does not have (C-13)                                                                                                            | False precision                                                                                     | Nearest-anchor method + visible `hourly_resolution` limitation + a test that no interpolation exists                                                                                                                                                                      |
| R-27 | **WITHDRAWN by OD-3.12 (2026-11-25).** SSE in a Next route handler can buffer, leak a stream on abort, or keep a socket open                                                          | — (the risk no longer applies)                                                                      | The row is kept for history: Copilot answers one `application/json` document, so there is no stream to leak. The timeout path is still bounded by `AI_TIMEOUT`                                                                                                            |
| R-28 | A second, weaker Hindi path (model output)                                                                                                                                            | Quality asymmetry between locales                                                                   | Hindi eval subset (12 cases), fallback always localised, and `language` echoed in `meta` so the UI can say which language the answer used                                                                                                                                 |
| R-29 | Consent switches could be bypassed by a crafted client body                                                                                                                           | Household leakage without consent                                                                   | The server re-checks the body against its own allowlist; a body containing household data without the flag is rejected (test), and the flag is asserted, not trusted implicitly                                                                                           |
| R-30 | `verify-honesty.ts` may produce false positives on legitimate computed values                                                                                                         | Build friction                                                                                      | Scope it to data files + domain outputs, with an allowlist file for computed values that carry a `formula`                                                                                                                                                                |
| R-31 | Indoor "minutes" and effort values look measured                                                                                                                                      | False precision in guidance                                                                         | Values are derived and labelled as estimates with a stated assumption; no per-action effect size exists in the data file                                                                                                                                                  |
| R-32 | Pressure to add CO₂/₹ savings during Journeys work                                                                                                                                    | Fabricated environmental claim                                                                      | ADR-014 + a grep gate for `kg CO2`, `saved`, `offset` outside limitation copy                                                                                                                                                                                             |
| R-33 | Community copy implying building/society precision                                                                                                                                    | Breaks the coarse-location promise                                                                  | Copy lint for "building-level", "your society", "ward" outside limitation text; review of shared text                                                                                                                                                                     |
| R-34 | Copilot over-refusal (useless) or under-refusal (unsafe)                                                                                                                              | The product's central promise                                                                       | Refusal correctness is a 100 % gate in both directions; until measured, four fixed mocked cases plus the adversarial subset                                                                                                                                               |
| R-35 | Model/prompt drift between phases                                                                                                                                                     | Silent behaviour change                                                                             | Prompt files versioned with a CHANGELOG; a version bump without an entry fails a test; bundles hashed                                                                                                                                                                     |
| R-36 | Indoor-coach schema grows a free-text "new action" field later                                                                                                                        | Invents guidance                                                                                    | The contract has no such field today; a test asserts the schema keys are exactly the documented set                                                                                                                                                                       |
| R-37 | The single-"better" heuristic misses a ranked sentence                                                                                                                                | Implied ranking without a dimension                                                                 | Heuristic + forbidden-word scan + `mustNotMention` eval list; the fallback is always available                                                                                                                                                                            |
| R-38 | Journey exposure reads as a per-mode or route-level reading                                                                                                                           | A regional band presented as "your ride"                                                            | `scope: "journey"`, exposure emitted **once** outside the mode rows, `regional_not_route` limitation on every result, and a pairwise exposure state that is `not-comparable` by construction                                                                              |
| R-41 | A concentration is classified with index cut-offs, or the same value gets two bands on two screens                                                                                    | A wrong band that looks official                                                                    | One `classifyConcentration(pollutant, value)` over cited PM2.5 rows; the index table deleted; every consumer passes the pollutant; the fixture contract **imports the one shared basis constant**; boundary + fractional regression tests                                 |
| R-42 | A date-less anchor silently shifts the journey to another day                                                                                                                         | Advice for the wrong day                                                                            | `departureAt` must carry an offset, coverage is validated, and a departure outside it is a typed absence                                                                                                                                                                  |
| R-43 | A sparse forecast gap is filled by a distant anchor, so an old point reads as the departure hour                                                                                      | Advice anchored to the wrong hour without any error                                                 | `MAX_ANCHOR_DISTANCE_MINUTES = 90`; 90 valid, 91 → typed `forecast_gap`; `minutesFromDeparture` bounded 0–90; sparse-series regression tests                                                                                                                              |
| R-45 | The `/journeys` page and `POST /api/journey/compare` each assemble their own `meta`, so the window a reader sees differs from the window the server enforces                          | A default departure the server refuses, or two different provenances for one comparison             | One `buildJourneyMeta`/`getJourneyContext` in `src/services/journey.ts`; the page renders the same snapshot the route reads; shared types in `src/contracts/journey-view.ts`; the context test asserts the page's freshness equals the comparison's                       |
| R-46 | A fare difference is read as a recommendation or as a total trip cost, or a household answer is sent to the compare endpoint                                                          | Advice the reader did not ask for, or a privacy leak                                                | Differences are signed and labelled "not a total trip cost"; no cheaper/best/saving copy or field; the POST body is asserted to be exactly `departureAt`/`distanceKm`/`minutes`/`modes` with a seeded household marker present in storage                                 |
| R-44 | A CPCB 24-hour breakpoint is presented as an official category for a three-hourly forecast value, or 500 µg/m³ is read as a maximum concentration                                     | A category that overstates its authority; a display bound mistaken for a health limit               | `indicative: true` + `cpcb_24h_reference_3h_forecast` limitation on every band; visible disclosure in the ledger; thresholds used unchanged; the concentration is never clamped and the capped marker carries an accessible note; `band.ordinal` (not `index`) everywhere |
| R-39 | A user-entered fare is mistaken for a modelled cost, or a second fare is inferred                                                                                                     | Invented rupee figure                                                                               | `state: "not-modelled"` is a distinct state from `0`, nothing is derived from distance, and a test asserts no inference for a mode without a fare                                                                                                                         |
| R-51 | A layout utility added to `<dialog>` overrides the UA `dialog:not([open]) { display: none }`, so a closed dialog stays laid out and looks open to the browser (and to `toBeHidden()`) | An invisible-but-present dialog that traps the reading order                                        | The dialog carries `open:flex`, never a bare `display` utility; `tests/e2e/community.spec.ts` asserts Escape hides it, and the plain `flex` version was caught by that test during the 3.3 correction                                                                     |
| R-53 | `AI_ENABLED` is process-wide: once a deploy enables it, every reader is on the generated path, and the only per-reader control is the local consent record                            | A narrator nobody in a household asked for                                                          | Default stays `false`; the enabled branch additionally requires a key; `AI_DISABLED`/`AI_REFUSED` return 200 so the UI always has deterministic text; per-reader consent (`aiNarration`) is read before any bundle is built in Phase 3.7                                  |
| R-54 | Numeric and evidence guards are structural, so unsafe _prose_ with no digits ("the air is fine, children can play outside") passes them                                               | A health-flavoured sentence that no regex can reject                                                | Pre-generation rules live in `src/prompts/v2/system.md` `[S3]`/`[S7]`; quality gates are **not** measured (ADR-031) and stay unmeasured until a `recorded` or `live` run is approved in Phase 4; the deterministic fallback is always available as the visible floor      |
| R-55 | The answer cache and the rate guard are process-local                                                                                                                                 | Duplicate work on a multi-instance deploy; a restart resets the budget                              | Documented in `services/ai/cache.ts` and `rate-limit.ts` and here; a shared store is a Phase 4 task, not a silent pretence                                                                                                                                                |
| R-56 | The system invariants exist twice — `src/prompts/v1/system.md` and `SYSTEM_RULES` in `prompt.ts` (both now the v2 set)                                                                | A rule edited in one place only                                                                     | `tests/unit/ai-prompt.test.ts` compares ids and text in both directions and fails on any drift                                                                                                                                                                            |
| R-61 | `factsId` is a hash the client holds, so a hostile client could compute one for facts it is not looking at                                                                            | A request narrates a screen the reader is not on                                                    | The route recomputes the hash from its own `getTodayResult` view and answers `400` on any mismatch; the hash contains no question, consent value, household answer or ledger key (ADR-034)                                                                                |
| R-62 | Briefing answers `200` for handled failures while Copilot maps them to 429/502/504                                                                                                    | A client that expects error statuses from one route and fallbacks from the other                    | Documented in `API.md` §4.0/§4.1 and ADR-034; the reason code in the body is the machine-readable signal, and the briefing UI treats `200 + fallbackUsed` as a handled state                                                                                              |
| R-63 | The upgrade is one `POST` after hydration for every consented reader with a configured model                                                                                          | Up to one request per Today visit, and a spent minute budget if the reader reloads six times        | The request runs once per page load (`askedFor` ref), never on the first paint, never without consent _and_ a configured model; the rate guard still answers `429` and the UI shows it rather than looping                                                                |
| R-58 | A saved consent preference reads as "AI is on" even when the copy says the narrator is unconfigured                                                                                   | The reader believes a feature is active, or believes their data is being sent when it is not        | Status badge, amber note and disclosure all say "not configured"; a component test asserts the note in both locales; the preference unlocks exactly one control, which returns the labelled fallback (Phase 3.5)                                                          |
| R-59 | The E2E shell shares one in-process rate bucket, so a consent run can end in `RATE_LIMITED` instead of the fallback                                                                   | A red suite for a reason that is not a product defect, or worse, a relaxed assertion that hides one | The request-body assertion stays strict; the render assertion accepts either honest terminal state and names the code (Phase 3.5)                                                                                                                                         |
| R-75 | The what-if verdict gate is a keyword rule, so a subtly ranked sentence without a listed word passes                                                                                  | Implied ranking (extends R-37)                                                                      | Documented as a limitation (R-37 open); the deterministic floor never ranks; the E2E forbidden-word scan and the six-phrasing unit test are the ceiling                                                                                                                   |
| R-76 | A legitimate sentence that uses a comparative without naming a dimension is rejected, costing the fallback                                                                            | A good answer replaced by deterministic text                                                        | Accepted: the prompt names the dimensions, the fallback is complete, and the guard is documented as conservative in `src/domain/what-if-verdict.ts`                                                                                                                       |
| R-77 | The recomputed "previous" comparison can differ from what the reader saw if the fixture rolled between submits                                                                        | A narrative that does not match the earlier screen                                                  | Both states are computed from **one** provider and one clock (OD-3.22), the response's `comparisonSummary` is what the card renders, and the card says both states come from the present forecast                                                                         |
| R-78 | The reader's own fares travel to the what-if route                                                                                                                                    | A personal number leaves the browser                                                                | Named in the disclosure before the click, never logged (telemetry test), never persisted; the schema has no other personal field                                                                                                                                          |
| R-79 | The Copilot's composer is not gated by the `aiNarration` preference: an explicit send is treated as consent for that request, while the other three workflows require the preference  | A reader with narration off can still ask a question                                                | Recorded, not changed during the freeze: `AI_ENABLED=false` means the answer is the deterministic fallback either way, so nothing model-written can appear. Closing it is a consent-semantics decision (Phase 4), asserted as-is in `tests/e2e/privacy.spec.ts`           |
| R-80 | The performance numbers come from a dev server and a lab profile                                                                                                                      | A shipping figure read as a certification                                                           | Budgets are labelled lab-only; real-user INP is stated as unmeasured; the production build is verified separately for headers, not for timing                                                                                                                             |
| R-81 | The privacy suite proves what leaves the browser for the flows it walks                                                                                                               | A future flow leaking silently                                                                      | Recorded as a scope limit, not a proof; the consent gate is a single component and the suite walks all four workflows in both consent states                                                                                                                              |
| R-60 | A trust surface can be visually convincing while the answer behind it is poor                                                                                                         | The label is mistaken for evidence of quality                                                       | ADR-031 keeps every quality gate unmeasured until a capture is approved; `CHALLENGE_ALIGNMENT.md` R5 stays short of `Built` (Phase 3.5)                                                                                                                                   |
| R-57 | The disabled foundation route consumes the rate budget even though every response is a fallback                                                                                       | A future UI calling it on page load would start with a spent minute budget                          | The route has no UI and no caller in this build; Phase 3.7 must call it only on submit, and the bucket is documented as a load guard                                                                                                                                      |
| R-52 | Below ~310 CSS px of width (200 % zoom on a small phone) the page behind the share dialog scrolls horizontally by ~55 px                                                              | A sideways scroll on the cheapest devices, and a reader who cannot see the whole card               | Not fixed in the 3.3 correction (it reproduces with the dialog closed, and on `/` too, so it is the forecast chart's layout, not the dialog). Dialog-scoped overflow is asserted at 200 % zoom; the page-level fix is its own change                                      |
| R-47 | The community trend is mistaken for observed history, or the 12-hour subset is read as the whole forecast                                                                             | Advice about "today's air" that was never measured                                                  | The chart header says "Next 12 hours", the subtitle says "{count} published points, {step} hours apart", every limitation is also a sentence, the coverage card says forecast-not-observed, and `currency` is `expired` for a stale sample so no chart renders at all     |
| R-48 | The in-process rate guard is read as a security control, and it resets on restart                                                                                                     | A false sense of protection; a single process can still be scraped at 30/min                        | The guard is documented as a load guard, is bucket-based (no IP/cookie), returns `retry-after` and 429; a multi-instance deployment needs a shared store (stated in `lib/rate-limit.ts` and here)                                                                         |
| R-49 | A selected action is read as a measured improvement, or "two or three" becomes a score                                                                                                | A health-effect claim the data cannot support                                                       | No effect/percent/saving field exists; the copy says choosing changes only the list and the app does not measure whether an action worked; no ranking, no winner, no "best" copy                                                                                          |
| R-50 | The copied text drifts from the screen (a component re-composes it)                                                                                                                   | A summary that drops the limitation or attribution                                                  | `formatShareSummary` is the only composer; copy and `navigator.share` receive that one string; tests assert the limitation + attribution + demo label at 0/1/2/3 selections and in Hindi                                                                                  |
| R-40 | A later slice adds interpolation "to be more helpful"                                                                                                                                 | False precision at 3-hourly resolution                                                              | The anchor rule is exported as data, the no-interpolation test asserts a published value (40) rather than the midpoint (60), and ADR-029 forbids it explicitly                                                                                                            |

---

## 17. How every phase is verified (the same bar as Phase 2)

| Gate          | Command                                                                                                                                          | Requirement                                                           |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| Format        | `npx prettier --check .`                                                                                                                         | clean                                                                 |
| Lint          | `npx eslint .`                                                                                                                                   | 0 errors, 0 warnings                                                  |
| Types         | `npx tsc --noEmit`                                                                                                                               | clean under `exactOptionalPropertyTypes`                              |
| Unit          | `npx vitest run`                                                                                                                                 | all green; count grows per phase                                      |
| Coverage      | `npx vitest run --coverage`                                                                                                                      | thresholds unchanged (85/75/80/85)                                    |
| Build         | `npx next build`                                                                                                                                 | success; route count grows per phase                                  |
| E2E           | `PLAYWRIGHT_PORT=3201 PLAYWRIGHT_BROWSERS_PATH=$PWD/.cache/playwright TMP/TEMP=$PWD/.cache/tmp npx playwright test --workers=1 --timeout=120000` | green at 360/390/768/1366/1440                                        |
| A11y          | axe via the existing `.cache/*axe*.cjs` pattern                                                                                                  | 0 serious/critical                                                    |
| AI harness    | `npx tsx scripts/ai-eval.ts`                                                                                                                     | runs in seconds; prints `NOT MEASURED` while recordings are synthetic |
| Privacy probe | request log inspection in E2E                                                                                                                    | no `bw.v1` key, household enum or plan id in any request              |
| Honesty       | `npx tsx scripts/verify-honesty.ts` (3.10)                                                                                                       | a planted number fails the build                                      |

Environment notes that must not be rediscovered: state/scenario specs need `next dev` (the `?state=` hook is
compiled out in production, R-9); Playwright cookies use `127.0.0.1`, not `localhost`; the dev server is
`localhost:3201` and stays running.

**Test count trajectory (estimate, not a promise):** 3.1 +34, 3.2 +30, 3.3 +22, 3.4 +60, 3.5 +16, 3.6 +18,
3.7 +34, 3.8 +14, 3.9 +14, 3.10 +12 ⇒ roughly 480–520 unit tests and 600+ browser runs. If a phase lands far
below its estimate, the missing tests are named in the report rather than absorbed silently.

---

## 18. Deliberately excluded from Phase 3

| Excluded                                          | Why                                                                              |
| ------------------------------------------------- | -------------------------------------------------------------------------------- |
| Accounts, profiles, server storage, sync          | ADR-007/008 — no accounts exist and none are added                               |
| A fifth AI workflow (community summary)           | OD-3.11; Copilot's community scope covers it                                     |
| Station data / OpenAQ layer                       | `DATA_SOURCES_AND_LICENSING.md` §5 — deferred, needs per-location licence review |
| Live Open-Meteo calls                             | O-4 and R-2 (licence) remain open                                                |
| Numeric emissions factors                         | ADR-014 — none exist, and none will be invented                                  |
| Chat memory across sessions                       | `AI_ARCHITECTURE.md` §10                                                         |
| Function calling / grounding / tools              | Paid or unsupported on the free tier; and they would let the model act           |
| Any new chart/UI library (Recharts, Vaul, motion) | ADR-019/023 — only an owner decision reopens these                               |
| Dark theme polish, export/import                  | Roadmap Phase 4 rows, unchanged                                                  |
| Deployment, commit, push                          | Standing constraint                                                              |

---

## 19. The exact next implementation slice (after approval)

**Slice 3.1-a — DONE and CORRECTED (2026-11-24).** Built as specified below, then corrected after owner review
(`docs/PHASE_3_1A_CORRECTIONS.md`). Four deviations from this specification are worth knowing: the file holds
11 actions (6 free, 3 low-cost, 2 equipment); the test count is 100 (33 plan, 25 sizing, 42 contract) rather
than 28, because a sweep over all 270 household shapes replaced a handful of point tests; applicability is now
**fact-gated** — the cook-time and grille actions require an exhaust, the filter action requires a session-only
"compatible ducted system" answer, the vented-exhaust suggestion requires that none exists — so a fact can never
recommend equipment the reader does not have; and the ACH range is owned by `clampAch` rather than by the input
schema. Verification: prettier clean, ESLint 0/0, tsc clean, 332 unit tests passing, coverage
95.85 / 90.98 / 97.16 / 97.13 with unchanged thresholds. ADR-028 records the decisions.

**Slice 3.1-b — the `/indoors` screen — DONE (2026-11-24).** Built as specified, with three deliberate changes and
one absorbed merge: it renders `buildIndoorPlan` and `sizePurifier` directly (no rules copied into React), the
standing "no indoor sensor is connected" notice is the first element and cannot be dismissed, and the HVAC
eligibility answer lives in component state only. The original 3.1-c sizing card was absorbed into 3.1-b because
the screen would otherwise ship with a form that led nowhere; `tests/e2e/indoors.spec.ts` covers it. No new
dependency, no route, no storage key, no network request. Verification: prettier clean, ESLint 0/0, tsc clean,
355 unit tests, coverage 95.87 / 91.29 / 97.18 / 97.14 with unchanged thresholds, `next build` 12 routes,
130 indoor browser runs including axe at 390/1440 in two languages. Details: `docs/PHASE_3_1B_REPORT.md`.

**Original specification of Slice 3.1-a — indoor reference data + contracts + tier ordering.**

Why this slice first: it is the smallest thing that turns a documented honesty position into enforced code, it
unblocks the whole Indoors screen, and it needs no dependency, no AI decision and no network.

1. Add `data/reference/indoor-actions.json` — 9–12 actions across three tiers, each with `citation` and
   `verifiedAt`, none with an effect size. Include a JSON `schemaVersion`.
2. Add `src/contracts/indoor.ts` — `indoorInputSchema`, `indoorPlanSchema`, `purifierSizingSchema`, `.strict()`,
   room 0.5–20 m, ACH 1–12, tier enum, no free-text fields.
3. Add `src/domain/indoor.ts` — `buildIndoorPlan` (free-first invariant, sensitive member reorders only),
   `sizePurifier`, `clampAch`, and the `formula` string on computed values (OD-3.9).
4. Tests: `tests/unit/indoor-plan.test.ts` (12 cases), `tests/unit/indoor-sizing.test.ts` (10 cases),
   `tests/unit/indoor-contract.test.ts` (6 cases).
5. Verify with exactly:
   `npx prettier --check .` · `npx eslint .` · `npx tsc --noEmit` · `npx vitest run tests/unit/indoor-*.test.ts`
   · `npx vitest run --coverage`.
6. Report the actual numbers; then stop for review before slice 3.1-b (the screen).

**Then, in order:** ~~3.1-b screen + form + notice~~ (done) · ~~3.1-c sizing card + formula block~~ (absorbed into
3.1-b) · ~~3.1-d `indoors.spec.ts`, axe, screenshots, docs~~ (done in 3.1-b) · ~~3.2-a journey contracts +
engine~~ (done) · ~~3.2-b journey service + `/api/journey/compare` + `/journeys` screen~~ (done) · **3.3 community
brief → screen → share text ·
3.4 AI foundations — **only if OD-3.1, OD-3.5, OD-3.6, OD-3.9 and OD-3.10 are answered**.

---

## 20. What the owner is approving, and what is still unresolved

**Approve (or amend) now**

1. The phase order and dependency rules in §3.
2. **OD-3.1** — `@google/genai@3.6.1` as the only new dependency, `AI_ENABLED=false` by default.
3. **OD-3.2**, **OD-3.3**, **OD-3.4**, **OD-3.9** — indoor computed client-side, room size session-only, one
   journey mode enum, an additive `formula` field.
4. **OD-3.5** — two independent consent switches, both off by default.
5. **OD-3.6** — how AI quality can ever be measured without violating the no-live-call constraint. This is the
   one decision that changes what "Phase 3 complete" is allowed to mean.
6. **OD-3.7**, **OD-3.8**, **OD-3.10**, **OD-3.11** — briefing JSON, Hindi subset, 25 adversarial cases, no fifth
   workflow.

**Closed since this plan was written:** ADR-023 and the three ADR-026 departures are **accepted as built**;
OD-3.2, OD-3.3 and OD-3.9 are answered and implemented (ADR-028, Slice 3.1-a).

**Standing constraints this plan does not relax:** no live Gemini or provider calls in this build; no credentials;
no new dependencies beyond OD-3.1; no commits, pushes or deployments; the dev server stays on `localhost:3201`;
the approved visual direction and the 29-file SVG library are unchanged.

**Status: Slices 3.1-a, 3.1-b, 3.2-a and 3.2-b built and verified (2026-11-24), awaiting review before 3.3. The
rest of 3.3–3.10 remains unapproved planning. No AI call, no dependency beyond the approved set, no storage key and
no commit has been made. `POST /api/journey/compare` and `/journeys` now exist.**
