# Implementation Roadmap — BreatheWise AI 2.0

**Status:** Phase 0 complete; no code written. This plan is sequenced so that every phase ends in something
demonstrable and the honesty machinery exists _before_ any screen that needs it.

Effort is expressed in **work sessions** (one focused agent session ≈ 1–2 hours), not calendar time.
Gate = what must be green before the next phase starts.

---

## Phase 0 — Documentation and design (this phase)

**Deliverables:** the 17 documents in `docs/` plus `DESIGN.md` and `AGENTS.md`.
**Gate:** owner approval. No code, no dependencies, no schema, no external calls.
**Status:** ✅ written, awaiting approval. See `docs/PROGRESS.md`.

---

## Phase 1 — Foundation (≈ 5 sessions)

**Goal:** an empty but real product skeleton with the trust machinery in place.

| #   | Task                                                                                                        | Exit criterion                                          |
| --- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| 1.1 | Scaffold Next 16 + TS strict + Tailwind 4 + ESLint/Prettier + Vitest + Playwright                           | `npm run verify` exists and passes on an empty app      |
| 1.2 | `app/globals.css` + `src/styles/tokens.css` from `DESIGN.md`; Geist fonts self-hosted                       | Tokens render; `@google/design.md lint DESIGN.md` clean |
| 1.3 | Swap shadcn/ui to Base UI; add only the primitives in `DESIGN.md` §18                                       | `components.json` records base-ui; no Radix in the tree |
| 1.4 | Env layer + `/api/health` + `/api/health/ready`                                                             | "not configured" is a green state                       |
| 1.5 | `EvidenceValue` + validators + `KindBadge`/`ValueCell`/`EvidenceBar`                                        | Unit tests + a rendered kitchen-sink route in dev only  |
| 1.6 | App shell: sidebar, icon rail, mobile tab bar, context bar, page header                                     | Keyboard + 5 viewport screenshots reviewed              |
| 1.7 | Import-boundary lint + CI script skeleton + `.env.example`                                                  | A deliberate boundary violation fails lint              |
| 1.8 | Cache + local-cache hygiene (`TMP`, `npm_config_cache`, `PLAYWRIGHT_BROWSERS_PATH`) documented and verified | No writes outside `D:`                                  |
| 1.9 | Owner approves dependency list before `npm ci` runs                                                         | Written approval recorded in `PROGRESS.md`              |

**Gate 1:** `npm run verify` green · shell screenshots at 360/390/768/1366/1440 · zero axe serious ·
dependency list approved · git initialised by the owner (not by an agent).

---

## Phase 2 — Walking skeleton: Today, end-to-end on recorded data (≈ 6 sessions)

**Goal:** one screen that is genuinely honest, from provider adapter to rendered pixel.

| #   | Task                                                                                                                                                | Exit criterion                                                                                                                                                                          |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2.1 | `AirQualityProvider` port + `FixtureProvider` + manifest + sha256                                                                                   | Contract suite passes for the demo adapter                                                                                                                                              |
| 2.2 | Synthetic demo fixture (O-4 forbids live capture): hand-structured JSON in the provider's response shape + manifest entry `basis: "synthetic-demo"` | Manifest carries basis, licence + attribution URL, and a visible synthetic label everywhere the values appear (ADR-021); `record-fixtures.ts` ships ready for a future approved capture |
| 2.3 | `normalize.ts` + `domain/air-quality/*` (band, units, freshness, confidence)                                                                        | Boundary tests at every band edge ±0.1                                                                                                                                                  |
| 2.4 | `buildDailyPlan` rule engine + `explain.ts` with rule ids                                                                                           | Snapshot test; every rule has a limitation                                                                                                                                              |
| 2.5 | `/api/air-quality` + `GET /api/air-quality/forecast`                                                                                                | Response contract test; `meta.sources` present                                                                                                                                          |
| 2.6 | Today UI: hero, Air Ledger, provenance, plan timeline, quick actions, limitations                                                                   | All states rendered (loading/empty/unavailable/stale/error/success/demo)                                                                                                                |
| 2.7 | `scripts/verify-honesty.ts` wired into `npm run verify`                                                                                             | A deliberately untraceable number fails the build                                                                                                                                       |
| 2.8 | Playwright `today.spec.ts` + axe + visual baselines                                                                                                 | Green at 5 viewports                                                                                                                                                                    |
| 2.9 | Update `docs/PROGRESS.md` with evidence                                                                                                             | —                                                                                                                                                                                       |

**Gate 2:** Today is demoable offline; every value traceable; `/methodology` v1 explains provenance.

**As built, mapped to the rows above (Phase 2 progress log):**

| Roadmap row                                                   | Delivered in           | Evidence                                                                                                                   |
| ------------------------------------------------------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| 2.1–2.2, 2.5                                                  | Phase 2.1              | fixture contract, `/api/air-quality`, Today UI (`docs/PHASE_2_1_REPORT.md`)                                                |
| 2.3, 2.6 (states)                                             | Phase 2.1 + 2.2        | bands, freshness policy, absent/unavailable states (`docs/PHASE_2_2_REPORT.md`)                                            |
| 2.4                                                           | Phase 2.1 + 2.3        | `derivePlan` rule engine with rule IDs; household reasons (`domain/plan.ts`)                                               |
| 2.8                                                           | every phase            | Playwright 5 viewports + axe (`tests/e2e/*.spec.ts`)                                                                       |
| 2.9                                                           | every phase            | `docs/PROGRESS.md` session entries                                                                                         |
| **household profile** (not in the original rows)              | Phase 2.3              | `docs/PHASE_2_3_REPORT.md`                                                                                                 |
| **plan check state / 12 h ledger** (not in the original rows) | Phase 2.4              | `docs/PHASE_2_4_REPORT.md`, ADR-027                                                                                        |
| 2.7 `scripts/verify-honesty.ts`                               | **built (Phase 3.10)** | scans rendered JSX, copy and data; `--self-test` proves it catches a planted number in memory; wired into `npm run verify` |

---

## Phase 3 — Features (≈ 10 sessions)

**Superseded by `docs/PHASE_3_PLAN.md` (owner review pending).** That document is the sequenced plan; this table
is kept as the original Phase 0 sketch, with a mapping so nothing is lost:

| Roadmap row                                | Phase in `docs/PHASE_3_PLAN.md`               | Note                                                                                                                                            |
| ------------------------------------------ | --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| 3.1 household provider + onboarding        | **shipped in Phase 2.3**                      | row satisfied before Phase 3 began                                                                                                              |
| 3.2 Indoors                                | **3.1**                                       | computed client-side, no indoor endpoint (OD-3.2)                                                                                               |
| 3.3 Journeys                               | **3.2**                                       | one canonical mode enum (OD-3.4); `departureAt` instant with coverage validation in the contract (startHour rejected)                           |
| 3.4 Community                              | **3.3**                                       | no fifth AI workflow (OD-3.11)                                                                                                                  |
| 3.5 AI plumbing                            | **3.4 — done (2026-11-24)**                   | plus consent model, eval harness, typed contracts (ADR-030/031); `@google/genai@3.6.1` installed and never called                               |
| 3.6 AI-1 briefing                          | **3.6 — built**                               | one JSON response, not SSE (OD-3.7)                                                                                                             |
| 3.7 AI-2 Copilot                           | **3.7 — built**                               | one JSON response (OD-3.12, no stream); scopes `today` and `community` only (OD-3.13); user-only history (OD-3.14)                              |
| 3.8 AI-3 indoor coach                      | **3.8 — built (2026-11-25)**                  | recomputes the plan server-side from original inputs (ADR-037)                                                                                  |
| 3.9 AI-4 what-if                           | **3.9 — built (2026-11-26)**                  | two original inputs, one provider, one clock; `universal_verdict` guard (ADR-038)                                                               |
| 3.10 settings + methodology v2 + copy keys | **3.5 + 3.10 — hardening built (2026-11-26)** | consent UI shipped in 3.5; 3.10 added the honesty/header/bundle gates, parity and a11y suites, the curated screenshots and the readiness report |

Ordered so each build reuses the shell and the evidence primitives.

| #    | Task                                                                                              | Exit criterion                                                                                                                                                                                                                                                             |
| ---- | ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3.1  | Household provider + onboarding sheet (4 questions, skippable)                                    | Persist → reload → still personalised; clear-data works                                                                                                                                                                                                                    |
| 3.2  | Indoors: form, tiers, action plan, purifier sizing                                                | Free actions first; no indoor µg/m³; `Not available` without dimensions                                                                                                                                                                                                    |
| 3.3  | Journeys: form, mode cards, impact ledger, what-if                                                | No score field exists; emissions never numeric                                                                                                                                                                                                                             |
| 3.4  | Community: coverage, trend, action library, copy summary                                          | **Done (Phase 3.3, 2026-11-24).** Clipboard and `navigator.share` carry the limitation + attribution + demo label at 0–3 selections, EN and HI; no submission/comment/ranking route exists (asserted by a filesystem test)                                                 |
| 3.5  | AI plumbing: `client.ts`, `context.ts`, `evidence-guard.ts`, `fallback.ts`, rate limit, telemetry | **Done (Phase 3.4, 2026-11-24).** Synthetic harness runs 107 cases (25 adversarial); every failure code produces a distinct fallback in both locales; `POST /api/ai/copilot` proves the disabled path end to end. Measured quality gates remain **not measured** (ADR-031) |
| 3.6  | AI-1 briefing (Today)                                                                             | One JSON answer, labelled, fallback verified                                                                                                                                                                                                                               |
| 3.7  | AI-2 Copilot (one JSON answer, evidence, refusal)                                                 | `copilot.spec.ts` green (103/7/0); refusal has 2 redirects; assistant-role history is `400`                                                                                                                                                                                |
| 3.8  | AI-3 indoor coach (permutation check)                                                             | Coach cannot add an action                                                                                                                                                                                                                                                 |
| 3.9  | AI-4 what-if                                                                                      | Exactly three dimensions; no "better" without a named dimension                                                                                                                                                                                                            |
| 3.10 | Settings + methodology v2 + `en`/`hi` copy keys (Hindi values may land in Phase 4)                | No hardcoded user-facing strings                                                                                                                                                                                                                                           |

**Gate 3 (as restated by `docs/PHASE_3_PLAN.md` §17):** all seven E2E journeys green · zero serious axe · bundle
budget met · every AI failure code renders a deterministic fallback · `docs/CHALLENGE_ALIGNMENT.md` rows move from
Planned → Built. **The AI quality gates stay "not measured" until a live capture is approved** (ADR-031 answers
OD-3.6 with a three-mode harness; only `synthetic` runs), so Gate 3 cannot claim a measured eval today.

---

## Phase 4 — Hardening (≈ 6 sessions)

| #   | Task                                                                | Exit criterion                                            |
| --- | ------------------------------------------------------------------- | --------------------------------------------------------- |
| 4.1 | AI live eval run (opt-in) + prompt iteration to gates               | All `AI_EVALUATION.md` gates met                          |
| 4.2 | Adversarial suite (25 cases) green                                  | No instruction-following, no fabricated numeric           |
| 4.3 | Accessibility deep pass (NVDA, 200 % zoom, reduced motion)          | Findings fixed or documented                              |
| 4.4 | Performance: LCP/CLS/INP budgets, chart code-split, font subsetting | Budgets met on mid-range emulation                        |
| 4.5 | Dark theme polish (tokens already defined)                          | Reviewed screenshots, contrast verified                   |
| 4.6 | Hindi copy completion (`messages/hi.json`)                          | Language switch has full parity; `lang` attribute correct |
| 4.7 | Security gate: headers, CSP, bundle scan, negative tests, audit     | `docs/SECURITY.md` §7 checklist signed                    |
| 4.8 | Export/import household JSON (opt-in)                               | Round-trip test                                           |

**Gate 4:** readiness review draft; all honesty tests green; no high/critical security findings.

---

## Phase 5 — Release prep (≈ 3 sessions)

| #   | Task                                                                | Exit criterion                                     |
| --- | ------------------------------------------------------------------- | -------------------------------------------------- |
| 5.1 | `production-readiness-review` and `docs/READINESS-REPORT.md`        | Blockers fixed or explicitly accepted by the owner |
| 5.2 | Demo script rehearsal at 1440×900 and 390×844                       | Runs in < 5 min with no network dependency         |
| 5.3 | Screenshot set committed (`docs/screenshots/v1/*`)                  | Reviewed by a human                                |
| 5.4 | README: what it is, how to run, what is demo, licences, limitations | A stranger can run it in 2 minutes                 |
| 5.5 | Deploy to a free host (owner approval)                              | Health endpoint green; demo mode default           |

**Gate 5:** release tag; demo rehearsed twice; rollback known (redeploy previous build).

---

## Dependency order (what blocks what)

```
tokens ─► shell ─► EvidenceValue ─┬─► Today ─► briefing ─► copilot
                                  ├─► Indoors ─► indoor coach
                                  ├─► Journeys ─► what-if
                                  └─► Community
provider adapter ─► normalize ─► band/freshness ─► (all screens)
household store ─► onboarding ─► personalisation (briefing, indoors, journeys)
verify-honesty ─► every phase gate
```

---

## Risks to the schedule

| #   | Risk                                               | Impact                                                 | Mitigation                                                                           |
| --- | -------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| S-1 | Legacy app unavailable (risk R-1)                  | Reconstructing validated domain rules costs ~1 session | Rules recovered from the workspace record; reconstruct with tests                    |
| S-2 | Free-tier model retired or changed mid-build       | Prompt/eval rework                                     | Model allowlist + re-verify at Phase 4 + deterministic fallback keeps the demo safe  |
| S-3 | Open-Meteo resolution/format differs from the plan | Rework in `normalize.ts` only                          | Single adapter module; `resolution` lives in `EvidenceValue`                         |
| S-4 | Scope creep into accounts/community feed           | Loses the honesty story                                | Non-goals in `PROJECT_BRIEF.md` §7 are binding                                       |
| S-5 | Design drift toward the template look              | Loses the "premium, not generated" bar                 | `DESIGN.md` §19 checklist run on every screen; screenshot review is a gate           |
| S-6 | AI output quality below gates                      | Demo weakness                                          | Fallback is designed product state; briefing and indoor coach carry most of the demo |

---

## Definition of done (every task)

1. Behaviour implemented and reachable.
2. Unit and/or integration tests written and passing.
3. All states implemented (loading, empty, unavailable, error, stale, success).
4. Accessibility checked (keyboard, axe, labels).
5. Screenshot reviewed at 390 and 1440.
6. Docs updated in the same change.
7. `npm run verify` green with the exact output quoted in `docs/PROGRESS.md`.
