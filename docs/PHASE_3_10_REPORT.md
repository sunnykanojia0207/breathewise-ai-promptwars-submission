# Phase 3.10 — Final Hardening, Verification and Submission Preparation

**Status:** implemented and verified. This is the last planned phase before the 29 November 2026
submission. Nothing after this phase is authorised.

**Submission status (use this sentence verbatim):**
_Submission-ready demo build with synthetic air-quality data and AI disabled; live-data (R-2) and
model-quality validation remain deferred._

**Plan reviewed:** `docs/PHASE_3_10_PREFLIGHT.md` (19 sections, read-only inspection).
**Owner decisions implemented:** OD-3.27 (performance budgets), OD-3.28 (git), OD-3.29 (README, no
LICENSE), OD-3.30 (honesty gate as an in-memory self-test), OD-3.31 (NVDA recorded as not performed).

---

## 1. What this phase added

| Kind   | File                                                  | Purpose                                                                                                                                                                                                                                                                        |
| ------ | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Gate   | `scripts/verify-honesty.ts`                           | TypeScript-AST scan of rendered numbers in JSX, copy dictionaries and fixtures. Default scan, `--self-test` (in-memory planted examples, exits 1 when caught) and `--chain` (both)                                                                                             |
| Gate   | `tests/unit/honesty-gate.test.ts`                     | 13 tests: every `ALLOWED` token is exercised, a planted number in JSX/copy/fixture is caught, a cited constant passes, the gate never writes to the tree                                                                                                                       |
| Gate   | `scripts/verify-bundle.ts`                            | Scans `.next/static` for prohibited provider strings; `--report` prints client bytes and largest chunks; exit 2 when there is no build                                                                                                                                         |
| Gate   | `tests/unit/bundle-scan.test.ts`                      | 5 tests over the pure scanner and the real build output                                                                                                                                                                                                                        |
| Gate   | `tests/e2e/headers.spec.ts`                           | Six headers on all 17 declared routes, no `X-Powered-By`, `no-store` on data/AI routes, CSP enforced with zero violations, HSTS only when serving production                                                                                                                   |
| Gate   | `tests/unit/i18n-parity.test.ts`                      | 10 tests: key sets equal, no empty values, exactly six approved byte-identical neutral values, placeholder symmetry, NBSP and numeral consistency, `<html lang>`                                                                                                               |
| Gate   | `tests/e2e/a11y.spec.ts`                              | 42 tests: axe on 7 routes × 2 locales at 390 and 1440, 200 % zoom, reduced motion, keyboard paths through the four AI experiences, focus restoration, one live-region announcement, 429 announcement, long evidence ids at 360 px, tab bar not covering content, no focus jump |
| Gate   | `tests/e2e/privacy.spec.ts`                           | 3 tests × 5 projects: no storage key, ledger value, room, volume, CADR or assistant turn leaves the browser; the preview makes no request                                                                                                                                      |
| Gate   | `tests/e2e/perf.spec.ts`                              | OD-3.27 budgets on a Moto G4-class / 4× CPU / Slow 4G emulation, route-attributed JavaScript, interaction-to-paint proxy labelled as not INP                                                                                                                                   |
| Gate   | `tests/e2e/submission-shots.spec.ts`                  | 21 curated screenshots into `docs/screenshots/phase3/`                                                                                                                                                                                                                         |
| Source | `tests/e2e/routes.ts`                                 | The single route inventory used by the header and screenshot suites                                                                                                                                                                                                            |
| Test   | `tests/unit/route-inventory.test.ts`                  | Pins that inventory against `.next/app-path-routes-manifest.json` (4 tests)                                                                                                                                                                                                    |
| Doc    | `README.md`                                           | OD-3.29: purpose, experiences, architecture, stack, commands, synthetic-data limits, deferrals, no licence                                                                                                                                                                     |
| Doc    | `docs/A11Y_MANUAL_NOTES.md`                           | OD-3.31: NVDA script and checklist, status **not performed**                                                                                                                                                                                                                   |
| Doc    | `docs/screenshots/phase3/INDEX.md`                    | What each screenshot shows, and which one is a simulation                                                                                                                                                                                                                      |
| Doc    | `docs/PHASE_3_10_REPORT.md`, `docs/PHASE_3_REPORT.md` | This report and the phase-level readiness report                                                                                                                                                                                                                               |

`package.json` gained `verify:honesty`, `verify:bundle`, `verify:eval` and `test:e2e:serial`, and
`verify` now runs prettier → eslint → tsc → honesty chain → unit/integration → coverage → build →
bundle scan → synthetic eval.

No dependency was added. No dataset, fixture, prompt or recording changed. `AI_ENABLED=false`
remained the only runtime state; no provider request, credential, model construction or spend
occurred at any point in this phase.

---

## 2. Route inventory, reconciled

Derived from the build manifests rather than from memory, and pinned by a test:

- **8 product pages** — `/`, `/indoors`, `/journeys`, `/community`, `/copilot`, `/settings`,
  `/methodology`, `/onboarding`
- **9 API routes** — `/api/air-quality`, `/api/community/brief`, `/api/health`, `/api/health/ready`,
  `/api/journey/compare`, `/api/ai/briefing`, `/api/ai/copilot`, `/api/ai/indoor-coach`,
  `/api/ai/what-if`
- **2 framework routes** — `/_not-found`, `/_global-error` (not product surfaces)

`next build` prints 17 app routes plus `/_not-found`, which is the same set without the error
boundary. `tests/unit/route-inventory.test.ts` fails if `tests/e2e/routes.ts` and
`.next/app-path-routes-manifest.json` ever disagree.

---

## 3. Verification chain — measured results

| Step                 | Command                                                                                  | Result                                                                                                                                      |
| -------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Format               | `npx prettier --check .`                                                                 | All matched files use Prettier code style                                                                                                   |
| Lint                 | `npx eslint src tests app scripts`                                                       | clean, no warnings                                                                                                                          |
| Types                | `npx tsc --noEmit`                                                                       | 0 errors                                                                                                                                    |
| Honesty (tree)       | `npx tsx scripts/verify-honesty.ts`                                                      | `HONESTY GATE PASSED: no untraceable numeric claim in 101 scanned files.`                                                                   |
| Honesty (chain)      | `npx tsx scripts/verify-honesty.ts --chain`                                              | tree clean **and** `self-test exit: 1 (expected)` — all planted examples rejected                                                           |
| Unit + integration   | `npx vitest run`                                                                         | **969 tests / 66 files**, all passing                                                                                                       |
| Coverage             | `npx vitest run --coverage`                                                              | **95.62 % lines / 88.83 % branches / 95.37 % functions / 97.17 % statements** (thresholds 85/75/80/85, unchanged)                           |
| Build                | `npx next build`                                                                         | exit 0, 17 app routes + `/_not-found`                                                                                                       |
| Bundle gate          | `npx tsx scripts/verify-bundle.ts --report`                                              | `PASSED: 33 client files, 1541 kB, no prohibited provider strings; SDK in server output: true`                                              |
| Synthetic eval       | `npx tsx scripts/ai-eval.ts`                                                             | `cases: 107 (adversarial 25)` · `107/107` · `25/25` · `12/12 (structural only, OD-3.8)` · `QUALITY GATES: NOT MEASURED (synthetic outputs)` |
| Dependencies         | `npm audit --omit=dev --audit-level=high`                                                | `found 0 vulnerabilities`                                                                                                                   |
| Headers (dev)        | `npx playwright test tests/e2e/headers.spec.ts`                                          | 22 passed (dev CSP allows `'unsafe-eval'` and HSTS is absent)                                                                               |
| Headers (production) | `PRODUCTION_SERVER=1 npx playwright test tests/e2e/headers.spec.ts` against `next start` | 22 passed — `script-src 'self'`, HSTS `max-age=63072000; includeSubDomains; preload`                                                        |
| A11y                 | `npx playwright test tests/e2e/a11y.spec.ts`                                             | 42 passed                                                                                                                                   |
| Privacy              | `npx playwright test tests/e2e/privacy.spec.ts`                                          | 15 passed (3 × 5 projects)                                                                                                                  |
| Performance          | `npx playwright test tests/e2e/perf.spec.ts`                                             | 2 passed, measurements in §7                                                                                                                |
| Screenshots          | `npx playwright test tests/e2e/submission-shots.spec.ts`                                 | 21 PNGs written                                                                                                                             |
| Full E2E             | `npx playwright test --workers=1`                                                        | see §4                                                                                                                                      |

---

## 4. The full E2E suite, reported honestly

The preflight found that the whole suite had not been run since Phase 3.6. It has now been run
three times serially (1475 declarations including the existing skips).

| Run | Result                                                      | Diagnosis                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| --- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **1243 passed · 5 failed · 227 skipped** (27.8 min)         | One test defect: `tests/e2e/privacy.spec.ts` still referenced a fixture constant that a lint cleanup had removed, so the assertion threw `ReferenceError` at all five viewports. A test bug, not a product bug. Fixed by asserting on the mocked answer text itself.                                                                                                                                                                                                                        |
| 2   | **1247 passed · 1 failed · 227 skipped** (22.2 min)         | `tests/e2e/freshness.spec.ts:179` hit a Playwright strict-mode violation: `next dev` momentarily leaves the previous suspended segment mounted beside the settled one for a `?state=` navigation, so two `air-quality-hero` nodes existed with one hidden. At rest exactly one exists (probe: one node, visible). Fixed by scoping the four hero lookups to the visible node through a documented `visibleHero(page)` helper — the same pattern that file already used for `scenario-note`. |
| 3   | **1248 passed · 0 failed · 227 skipped** (29.0 min, exit 0) | Re-run after both fixes. 1248 + 227 skipped = the 1475 declarations in the five projects. This is the number this build claims.                                                                                                                                                                                                                                                                                                                                                             |

The failures are recorded here rather than hidden because a failure that passes on a retry is
still a failure: run 3 is the number this build is claiming.

**Plain reading:** the suite is green, and it was not green by luck — the two failures found on the
way are diagnosed above and the fixes are in the tree. The 227 skips are the deliberate ones: the
axe/zoom/responsive blocks run in one project each, so they are declared five times and executed
once.

---

## 5. The honesty gate

`scripts/verify-honesty.ts` answers one question: _is there a number on screen that nothing
explains?_ It parses with the TypeScript compiler API rather than with regular expressions, so it
sees structure: JSX text, template literals, string-literal children, the copy dictionaries and the
fixtures.

- **`scanSource`** flags a numeric literal or a numeric template substitution rendered in JSX or
  built into a sentence, unless it traces to an `EvidenceValue`, a formula, a cited constant or an
  approved token.
- **`scanCopy`** flags the same in `messages/{en,hi}.json`, and strips citation dates/years before
  matching so a cited threshold is not mistaken for an invented value.
- **`scanData`** requires every fixture to carry its `basis`, source id and licence, so a sample
  cannot claim provenance it does not have.
- **`ALLOWED`** holds 24 tokens, each with a reason and a citation — band boundaries from CPCB,
  hour counts, the twelve-hour ledger window, and so on.
- **`--self-test`** builds its planted examples **in memory** and never writes an invalid number to
  the tree (OD-3.30). It exits 1 when every planted example is caught, and `--chain` treats that
  expected exit 1 as success while still requiring the real tree to be clean.

Result: 101 files scanned, zero untraceable numeric claims, self-test catching all planted cases.
`tests/unit/honesty-gate.test.ts` proves the detector is not vacuous by asserting that a planted
value in JSX, in copy and in a fixture is rejected.

---

## 6. Security headers — measured on both servers

`next.config.ts` sets headers on every route (no middleware):

| Header                       | Development                                                                                                                                                                                                                                        | Production (`next start`)                          |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| `Content-Security-Policy`    | `default-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; img-src 'self' data:; font-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; connect-src 'self'; object-src 'none'` | same with `script-src 'self'` (no `'unsafe-eval'`) |
| `Strict-Transport-Security`  | absent (dev is HTTP; claiming HSTS over HTTP would be false)                                                                                                                                                                                       | `max-age=63072000; includeSubDomains; preload`     |
| `X-Content-Type-Options`     | `nosniff`                                                                                                                                                                                                                                          | `nosniff`                                          |
| `Referrer-Policy`            | `strict-origin-when-cross-origin`                                                                                                                                                                                                                  | same                                               |
| `X-Frame-Options`            | `DENY`                                                                                                                                                                                                                                             | `DENY`                                             |
| `Cross-Origin-Opener-Policy` | `same-origin`                                                                                                                                                                                                                                      | same                                               |
| `Permissions-Policy`         | `geolocation=(), camera=(), microphone=()`                                                                                                                                                                                                         | same                                               |
| `X-Powered-By`               | absent                                                                                                                                                                                                                                             | absent                                             |

`no-store` is asserted on the two data routes through a plain `GET`, and on the five POST routes
through a handled `400` — Next answers a bare `405` itself before the handler runs, so the header
can only be observed on a request the handler actually sees.

---

## 7. Performance — budgets, measurements, and what they are not

OD-3.27 budgets, on a Moto G4-class profile at **4× CPU slowdown** and **Slow 4G** (1.6 Mbps down /
750 kbps up / 150 ms RTT), each route warmed once before measuring so a dev-server compile is not
counted as page cost:

| Route       | LCP     | CLS | Interaction → paint (lab proxy) | Route JS (decoded) | Budget                    |
| ----------- | ------- | --- | ------------------------------- | ------------------ | ------------------------- |
| `/`         | 1088 ms | 0   | —                               | 8 kB               | LCP ≤ 2500 ms, CLS ≤ 0.10 |
| `/journeys` | 448 ms  | 0   | —                               | 8 kB               | same                      |
| `/copilot`  | 636 ms  | 0   | 230 ms                          | 6 kB               | same, plus INP ≤ 200 ms   |

All three LCP and CLS budgets pass with margin. The 230 ms figure is a **proxy**, not INP: it
measures one scripted interaction (type, send, first paint of the answer) in a lab browser. Real-user
INP is not measured, no field data exists, and this report does not claim otherwise. Two further
caveats, stated plainly: the numbers come from a **dev server**, which is slower than the production
build on first compile and faster to hydrate in some paths, so they bound the problem rather than
certify a shipping figure; and `performance.getEntriesByType("resource")` attributes decoded bytes
per route, which is the honest client-side number, while `.next/static` as a whole is 1541 kB.

No code-splitting was performed: nothing measured required it, and OD-3.27 makes JavaScript size
ceilings informational rather than blockers.

---

## 8. Accessibility and responsiveness

- **axe**: 7 routes × 2 locales (EN + HI) at 390 and 1440 — zero serious or critical violations.
- **200 % zoom**: 384 px effective width (half of 768) on the four AI-bearing pages; no clipped
  content, no horizontal scrolling.
- **Reduced motion**: the global `prefers-reduced-motion` block now covers every element, not just
  the declared transitions, so no animation survives the preference.
- **Keyboard**: all four AI experiences are reachable and operable without a pointer; focus returns
  to the control that started the request when the answer lands; one live-region announcement per
  answer; the 429 notice is announced; a disabled control is skipped rather than silently ignored.
- **360 px**: long evidence ids wrap instead of pushing the layout, and the fixed tab bar never
  covers page content.
- **Two fixes made during the pass**: the Copilot composer now restores focus when it re-enables
  (it previously lost focus to `<body>`), and the reduced-motion fallback was widened from the
  motion utilities to all elements.

**NVDA: not performed.** OD-3.31 is explicit, and `docs/A11Y_MANUAL_NOTES.md` records the status as
_"NOT PERFORMED — manual verification outstanding"_ with the per-route script an evaluator can
follow. No screen-reader testing is claimed anywhere in this repository.

---

## 9. Privacy, verified from the wire

With both consents **off**, `/`, `/indoors`, `/journeys` and `/settings` issue **zero** AI requests,
and the Settings preview is static (`data-request="none"`). With consents **on**, no request body
contains `bw.v1`, `savedAt`, `plan.check`, room dimensions, `volumeM3`, `cadr` or `ach`; Copilot
history carries user turns only; the real `/api/journey/compare` response is `no-store`; and no
answer text is written to storage.

One honest gap is recorded rather than silently fixed: the Copilot composer is **not** gated by the
narration preference — an explicit send is treated as consent for that one request (**R-79**).
Because `AI_ENABLED=false` means the reply is the deterministic fallback either way, nothing
model-written can appear; closing the gap is a consent-semantics decision for after submission.

---

## 10. Screenshots for submission

21 PNGs in `docs/screenshots/phase3/`, captured from this build at 390 and 1440 as full pages, with
the fixed tab bar put back into the document flow for the capture so it appears once at the end
rather than chopping the content. Filenames encode route, viewport, locale and state, and
`docs/screenshots/phase3/INDEX.md` says what each one shows. One image,
`copilot-390-en-mock-answer.png`, is a **simulation** of a generated answer; its filename says so and
the product's own "AI-generated" badge appears in the image.

The first capture attempt used element screenshots, which overlapped the sticky bars and made the
pages look broken. They were discarded, the full-page approach was used, and the result was read
back visually before being accepted.

---

## 11. Documentation reconciled

| Document                             | What was corrected                                                                                                                                                                                                                           |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/PHASE_3_PLAN.md`               | §15 no longer asks for a "Copilot/SSE client" or "focus restoration after streaming"; §16 **R-27 is marked WITHDRAWN by OD-3.12** with its history kept, and **R-75…R-79** are added; the two prompt paths now point at `src/prompts/v2/`    |
| `docs/DATA_SOURCES_AND_LICENSING.md` | R-4 no longer claims a live mode "in the same session"; R-2 is **DEFERRED** with the exact conditions, and a short "Live data — deferred condition" paragraph states there is no live request, no OpenAQ, no scraping and no real-time claim |
| `docs/IMPLEMENTATION_ROADMAP.md`     | Roadmap row 2.7 now says the honesty script is built; 3.8, 3.9 and 3.10 rows carry their build status                                                                                                                                        |
| `docs/CHALLENGE_ALIGNMENT.md`        | R4, R5 and R6 status cells no longer say "Planned"/"half built"; the "planned test" cells name the suites that exist                                                                                                                         |
| `docs/SECURITY.md`                   | §7 items ticked **only** where this phase produced evidence (no `dangerouslySetInnerHTML`/`eval`, timeout behaviour, header test, dependency audit, negative route tests); the rest stay open                                                |
| `docs/PROGRESS.md`                   | Phase 3.10 session entry, the new risk, the measured numbers and the commit                                                                                                                                                                  |
| `README.md`                          | New (OD-3.29)                                                                                                                                                                                                                                |

---

## 12. Readiness

**Verified in this phase**

- Format, lint, types, honesty gate, 969 unit/integration tests, coverage above unchanged
  thresholds, production build, bundle gate, synthetic eval, dependency audit.
- Headers on 17 routes in dev and in production, with zero CSP violations.
- axe at 7 routes × 2 locales × 2 widths; 200 % zoom; reduced motion; keyboard paths through the
  four AI experiences; 360 px layout.
- Privacy from the wire in both consent states.
- Performance inside the three OD-3.27 budgets on the stated profile, with lab-only caveats.
- Route inventory reconciled and pinned by a test.

**Deferred but authorised**

- **R-2 live data** — synthetic fixtures only; no live request; licensing unresolved and stated as
  such in `README.md`, `docs/DATA_SOURCES_AND_LICENSING.md` and `/methodology`.
- **Model quality** — `QUALITY GATES: NOT MEASURED (synthetic outputs)`. The 107/25/12 counts prove
  structure and guard conformance, never answer quality.
- **NVDA** — not performed, recorded as such.
- **Real-user INP** — not measured; only a labelled lab proxy.

**Not ready (and not claimed)**

- Production use with live data.
- Any statement that the AI answers are good.
- Screen-reader equivalence.
- Ward- or street-level precision.

---

## 13. Risks added or closed in this phase

| Risk | State         | Note                                                                                                                                |
| ---- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| R-79 | open          | Copilot composer is not gated by the narration preference; an explicit send is the consent. Recorded, not changed during the freeze |
| R-80 | open          | The performance numbers come from a dev server and a lab profile; they bound the problem, they do not certify a shipping figure     |
| R-81 | open          | The privacy suite proves what leaves the browser for the flows it walks; it cannot prove the absence of every possible future leak  |
| R-27 | **withdrawn** | OD-3.12 removed streaming; the row keeps its history and is no longer a live risk                                                   |
| R-2  | **deferred**  | Never "resolved": no live data, no licence claim                                                                                    |

---

## 14. What was deliberately not done

- No dependency added, no dataset changed, no prompt version bump, no recording rewritten.
- No live data, no provider call, no credential, no spend, no `AI_ENABLED=true`.
- No code-splitting (nothing measured required it), no visual redesign, no new screen.
- No fix for **R-52** (page overflow below ~310 px) — still deferred; 360 px is the narrowest width
  the product claims, and it passes.
- No attempt to close **R-63** (briefing upgrade-on-visit) or **R-37** (implied ranking).
- No deployment, no remote, no tag.

---

## 15. Commit

| Field                        | Value                                                                                                                                                                                |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Branch                       | `master`                                                                                                                                                                             |
| Submission commit            | `8b55304` — `BreatheWise AI 2.0 — submission build (Phases 0–3.10)`                                                                                                                  |
| Content                      | 425 files, 85,689 insertions; screenshots 8.8 MB, `public/` 189 kB                                                                                                                   |
| Excluded by `.gitignore`     | `.cache/`, `.next/`, `node_modules/`, `coverage/`, `playwright-report/`, `test-results/`, `.env`, `.env.local`, `*.log`, `ref/*.png`, `*.tsbuildinfo`, `tests/ai/results/`           |
| Secrets scan                 | the only `AIza…` strings in the tree are the deliberate dummies `AIza-not-a-real-key` in `tests/unit/{ai-client,ai-telemetry}.test.ts`; `.env.example` carries names only, no values |
| Remote / push / tag / deploy | none                                                                                                                                                                                 |

A `.gitattributes` pins `* text=auto eol=lf` so a Windows and a Linux checkout agree, and marks the
PNGs binary. A second, documentation-only commit follows this one to record the hash itself; no code
differs between them.

`npm run verify` was executed as one command after the tree was final and exited **0**, running
prettier → eslint → tsc → honesty chain → 969 tests → coverage → build → bundle scan → eval. Note
that `format:check` now covers `prettier --check .` (respecting `.prettierignore`), so `docs/` and the
JSON datasets are checked too, which is what `AGENTS.md` §8 claims.

---

## 16. Commands used

```bash
export TMP="D:/urban-air-quality-assistant/.cache/tmp"
export TEMP="D:/urban-air-quality-assistant/.cache/tmp"
export NEXT_TELEMETRY_DISABLED=1
export PLAYWRIGHT_BROWSERS_PATH="D:/urban-air-quality-assistant/.cache/playwright"
export PLAYWRIGHT_PORT=3201

npx prettier --check .
npx eslint src tests app scripts
npx tsc --noEmit
npx tsx scripts/verify-honesty.ts
npx tsx scripts/verify-honesty.ts --chain
npx tsx scripts/verify-honesty.ts --self-test
npx vitest run
npx vitest run --coverage
npx next build
npx tsx scripts/verify-bundle.ts --report
npx tsx scripts/ai-eval.ts
npm audit --omit=dev --audit-level=high
npx playwright test tests/e2e/headers.spec.ts
PRODUCTION_SERVER=1 PLAYWRIGHT_BASE_URL=http://127.0.0.1:3202 npx playwright test tests/e2e/headers.spec.ts --project=mobile-390
npx playwright test tests/e2e/a11y.spec.ts
npx playwright test tests/e2e/privacy.spec.ts
npx playwright test tests/e2e/perf.spec.ts
npx playwright test tests/e2e/submission-shots.spec.ts
npx playwright test --workers=1
```
