# Phase 3 — Readiness Report (BreatheWise AI 2.0)

**Submission status (verbatim):** _Submission-ready demo build with synthetic air-quality data and
AI disabled; live-data (R-2) and model-quality validation remain deferred._

**Deadline:** Sunday 29 November 2026. **Phase:** 3 — full feature set, closed. Phase 3.10 was the
final planned phase; nothing after it is authorised.

---

## 1. What the product is

A Mumbai household opens the app and gets, in this order: what the air is right now, what it means
for the next few hours, what to do about it today, what it would cost and emit to change a journey,
what to do indoors with the purifier they already own, and what a group of neighbours could
collectively ask for. Every number is produced by deterministic code; the language model, when it is
ever enabled, only narrates numbers it was handed.

Eight product surfaces:

| Surface                    | Question it answers                                                                              |
| -------------------------- | ------------------------------------------------------------------------------------------------ |
| `/` Today                  | What is the air now, and what does the rest of the day look like?                                |
| `/indoors` Indoors         | What should I do inside, given no sensor and a purifier I already own?                           |
| `/journeys` Journeys       | Which of two ways of making this trip exposes me to less, and what does each cost and emit?      |
| `/community` Community     | What could a group ask for together, and what evidence supports it?                              |
| `/copilot` Copilot         | Ask a question about today or the community plan, and get an answer built from the same evidence |
| `/methodology` Methodology | How does any of this work, and what can it not tell me?                                          |
| `/settings` Settings       | What is stored, what is shared, and what is on?                                                  |
| `/onboarding` Onboarding   | Six closed questions that personalise advice, never numbers                                      |

---

## 2. The four AI experiences

All four answer **one complete `application/json` document** (OD-3.7 / OD-3.12 removed streaming).
All four recompute their own evidence server-side from the reader's original input, so a client
cannot hand the model a conclusion. All four fall back to deterministic text that is visibly
different and says so.

| Experience          | Route                  | What the model may do                                                                 | What it may never do                                     |
| ------------------- | ---------------------- | ------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| AI-1 Daily Briefing | `/api/ai/briefing`     | Narrate the day's band, hours and plan in three sentences                             | Invent a number, an hour or a reading                    |
| AI-2 Copilot        | `/api/ai/copilot`      | Answer a question from the `today` or `community` scope allowlist with evidence chips | Leave its scope, advise medically, rank households       |
| AI-3 Indoor Coach   | `/api/ai/indoor-coach` | Order and explain the plan the deterministic engine produced                          | Imply a measurement, invent CADR, prescribe              |
| AI-4 What-if        | `/api/ai/what-if`      | Explain what changed between two journeys the reader actually ran                     | Rank the two, invent a fare, compare different distances |

Guards, in `src/services/ai/guards.ts`, run **before** anything is cached or rendered: `schema_invalid`,
`answer_empty`, `evidence_unknown`, `evidence_duplicate`, `evidence_foreign_scope`,
`numeric_not_in_bundle`, `unit_mismatch`, `priority_mismatch`, `universal_verdict`.

**`AI_ENABLED=false` is the only state this build supports.** There are no credentials, no provider
requests and no model construction. Screens say the feature is not configured, a preference records
a choice without activating anything, and every AI surface renders its deterministic fallback.

---

## 3. Honesty: the rules this build enforces

| Rule                                   | How it is enforced                                                                                               |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Deterministic code owns every number   | `EvidenceValue<T>` is the only numeric type reaching the UI; guards reject a number not in the bundle            |
| No invented values                     | `scripts/verify-honesty.ts` scans JSX, copy and fixtures; 24 `ALLOWED` tokens each carry a reason and a citation |
| No false precision                     | One area, ~0.4° CAMS-grid language, no ward/street/building claim anywhere                                       |
| No indoor measurement without a sensor | Every indoor surface carries "guidance, not a measurement"                                                       |
| No medical advice                      | Copy lint and guard list; no verdict about a person                                                              |
| Provenance on every value              | Source, timestamp, resolution, freshness, confidence, `dataKind`, `isDemo`                                       |
| Demo data labelled                     | "Sample data" badge on every surface, in text, charts and exports                                                |
| Three impacts never merged             | Exposure, emissions and cost stay in three columns; there is no composite score                                  |
| AI is disclosed                        | "AI-generated" marker, model name, evidence panel, and a visibly different fallback                              |
| Minimum data                           | No accounts, no names, no addresses; household facts enter a prompt only with both consents                      |
| Unavailable renders as `Not available` | Typed absence with a reason, never a placeholder number                                                          |

---

## 4. Verification summary

Full detail and exact command output: `docs/PHASE_3_10_REPORT.md`.

| Gate                            | Result                                                                                                                                   |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Format / lint / types           | clean / clean / 0 errors                                                                                                                 |
| Honesty gate (tree + self-test) | 101 files clean; all planted examples rejected in memory                                                                                 |
| Unit + integration              | 969 tests / 66 files passing                                                                                                             |
| Coverage                        | 95.62 / 88.83 / 95.37 / 97.17 (thresholds 85/75/80/85, unchanged)                                                                        |
| Production build                | 17 app routes + `/_not-found`                                                                                                            |
| Bundle gate                     | 33 client files, 1541 kB, no provider string; SDK in server output only                                                                  |
| Dependency audit                | 0 vulnerabilities at `--audit-level=high`                                                                                                |
| Headers                         | six headers on all routes in dev and in production; HSTS only over production; zero CSP violations                                       |
| Accessibility                   | axe zero serious/critical on 7 routes × 2 locales × 2 widths; 200 % zoom; reduced motion; keyboard paths through all four AI experiences |
| Privacy                         | zero AI requests with consents off; no storage key, ledger value, room, volume, CADR or assistant turn on the wire with consents on      |
| Performance                     | `/` 1088 ms · `/journeys` 448 ms · `/copilot` 636 ms LCP, CLS 0, all inside OD-3.27 budgets, lab-only                                    |
| Full E2E                        | see `docs/PHASE_3_10_REPORT.md` §4 for all three serial runs and their diagnoses                                                         |
| AI eval                         | 107/25/12 structural · `QUALITY GATES: NOT MEASURED (synthetic outputs)`                                                                 |

---

## 5. Deferred, visible, and never called done

| Item                                                | State                                          | Where it is stated                                                |
| --------------------------------------------------- | ---------------------------------------------- | ----------------------------------------------------------------- |
| **R-2** live air-quality data and its licensing     | **DEFERRED**                                   | `README.md`, `docs/DATA_SOURCES_AND_LICENSING.md`, `/methodology` |
| Model answer quality                                | **NOT MEASURED** — structural gates only       | `docs/AI_EVALUATION.md`, `scripts/ai-eval.ts` output              |
| Manual screen-reader pass (NVDA)                    | **NOT PERFORMED**                              | `docs/A11Y_MANUAL_NOTES.md`, `README.md`                          |
| Real-user INP                                       | **NOT MEASURED** — a labelled lab proxy exists | `docs/PHASE_3_10_REPORT.md` §7                                    |
| **R-63** briefing upgrade-on-visit                  | **UNRESOLVED**                                 | risk register in `docs/PHASE_3_PLAN.md`                           |
| **R-37** implied ranking                            | **OPEN**, bounded by a keyword gate (R-75)     | `docs/PHASE_3_PLAN.md`, ADR-038                                   |
| **R-64** Copilot thread unbounded in memory         | **OPEN**                                       | risk register                                                     |
| **R-79** composer not gated by narration preference | **OPEN**, recorded during the freeze           | `docs/PHASE_3_10_REPORT.md` §9                                    |
| **R-52** page overflow below ~310 px                | **DEFERRED**                                   | risk register                                                     |

No document in this repository says the product is production-ready, that the AI answers are good,
that the data is live, or that screen-reader support was verified.

---

## 6. Constraints this build was verified under

- Synthetic fixtures only, labelled wherever they appear; no live request of any kind.
- `AI_ENABLED=false`; no credential, provider call, capture or spend.
- No accounts; two independent browser-local consents; household answers stay in the browser.
- One visual direction (AI Mist teal), one primitive system (shadcn/ui on Base UI, no Radix), one
  icon family, one motion library.
- 12 runtime dependencies; `@google/genai` installed, imported by exactly one server-only module and
  never shipped to a browser.
- EN/HI parity at 834 keys per locale, with six audited byte-identical neutral values.
- Local git only: one initial commit, no remote, no push, no tag, no deployment.

---

## 7. Where to look first

1. `/` — the hero, the provenance bar and the freshness states.
2. `/journeys` — run two searches, then **Explain what changed** (the deterministic floor appears
   immediately; the button explains why it produced nothing model-written).
3. `/indoors` — the purifier sizing and the "guidance, not a measurement" line.
4. `/settings` — both consents off, then on, and watch which surfaces change behaviour.
5. `/methodology` — what the product claims and what it refuses to claim.
6. `docs/screenshots/phase3/` — the curated set captured from this build.
