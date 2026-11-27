# Phase 3.10 Preflight — Final Hardening, Parity and Submission Readiness

**Status:** preflight only. **No source file, test, script, dataset, copy file or dependency was created or modified.**
No commit, push, tag, remote or deployment. `AI_ENABLED=false` throughout; no client constructed, no model called, no
provider request, no spend. The only file written this turn is this document.

Date: 2026-11-26 · Project: `D:\urban-air-quality-assistant` · Dev server: `http://localhost:3201` (still running) ·
Submission deadline: before Sunday 2026-11-29 · Precedes `docs/PHASE_3_10_REPORT.md`.

---

## 1. Executive summary

The application is **functionally complete and verified** for the four AI surfaces and the deterministic ones, and it
can be demonstrated today. The hardening work that remains is **not feature work**: it is one missing audit script, two
missing test suites, one missing screenshot set, one unrun full suite, and a documentation reconciliation that currently
contains statements the code contradicts.

**Verified now.** 937 unit/integration tests in 62 files (95.62 % lines / 88.83 % branches / 95.37 % functions /
97.17 % statements); a production build with 17 app routes; the 28-case `/journeys` E2E green on five viewports
(140 passed); the AI synthetic harness at `107/25/12` with `QUALITY GATES: NOT MEASURED (synthetic outputs)`; client
chunks free of `GEMINI`, `AIza`, `@google/genai` and `generateContent`; `npm audit --omit=dev --audit-level=high` →
`found 0 vulnerabilities`; six security headers on every route; `no-store` on every data and AI route; 834 dictionary
keys in each locale with no empty value.

**Genuinely missing (in priority order).**

1. `scripts/verify-honesty.ts` **does not exist** — the honesty gate is currently enforced only by contract tests and
   E2E probes, and the roadmap's acceptance criterion 1 cannot be met without it.
2. `tests/e2e/headers.spec.ts` **does not exist** — headers are configured and present, and no test would catch their
   removal.
3. `tests/unit/bundle-scan.test.ts` **does not exist** — the clean chunk scan is a manual observation, not a gate.
4. The **full Playwright suite has not been run since Phase 3.6**. The last recorded full `--workers=1` run was 864
   passed / 33 skipped / **3 failed** under load (page-setup timeouts), and Phase 3.7–3.9 ran only affected specs.
5. `docs/screenshots/phase3/` **does not exist** — 15 curated images live in three per-phase folders instead.
6. **No performance budget or measurement exists anywhere** in the repo.
7. **Documentation is stale in ways that would be quoted against us**: `/api/ai/*` streaming references survive in
   `PHASE_3_PLAN.md` §15 ("code-split the Copilot/SSE client", "focus restoration after streaming", "streamed text"),
   risk **R-27** still describes an SSE implementation that was withdrawn in OD-3.12, `DATA_SOURCES_AND_LICENSING.md`
   still promises a live-mode switch "in the same session", `CHALLENGE_ALIGNMENT.md` still marks R4/R5/R6 "Planned"/"half
   built", and **R-75…R-78 were recorded only in the 3.9 report and ADR-038, not in the canonical risk table**.
8. **`README.md` does not exist**, although `DATA_SOURCES_AND_LICENSING.md` says the commercial-use condition is
   "repeated in README + methodology". No `LICENSE` file either.
9. **Git holds zero commits and 23 untracked entries.** The submission is an uncommitted working tree (AGENTS.md §3
   forbids initialising or committing without owner approval).

**Blocker for the deadline:** none of these is architectural. Items 1–5 and 7 are mechanical and can be completed and
verified in one focused session; item 6 needs an owner decision on budgets before it can be _reported_; item 8 needs an
owner decision on licence wording; item 9 needs an owner decision on git. **The current tree can meet 2026-11-29** if
those decisions arrive with the implementation go-ahead.

**R-2 is deferred, recorded, and remains visible as a condition — never as resolved** (§14).

---

## 2. Current complete route inventory

From the actual build (`npx next build`, exit 0) and `.next/app-path-routes-manifest.json`:

**Pages (9 + 2 framework routes)**

| Route                           | Kind        | Purpose                                                           |
| ------------------------------- | ----------- | ----------------------------------------------------------------- |
| `/`                             | `ƒ` dynamic | Today: hero, six-band ledger, four-part Daily Briefing            |
| `/indoors`                      | `ƒ`         | Indoor plan, Indoor Coach card, purifier sizing                   |
| `/journeys`                     | `ƒ`         | Trip form, comparison panels, What-if card                        |
| `/community`                    | `ƒ`         | Community brief, action library, copy/share summary               |
| `/copilot`                      | `ƒ`         | Conversation screen (two scopes)                                  |
| `/settings`                     | `ƒ`         | Consent (two switches), AI narration status, static preview, data |
| `/methodology`                  | `ƒ`         | Method, limitations, AI section, simple-numbers                   |
| `/onboarding`                   | `ƒ`         | Four household questions (skippable)                              |
| `/_not-found`, `/_global-error` | framework   | Next error surfaces                                               |

**API (8)**

| Route                  | Method | Notes                                                |
| ---------------------- | ------ | ---------------------------------------------------- |
| `/api/air-quality`     | `GET`  | Fixture snapshot, `no-store`, typed problem envelope |
| `/api/journey/compare` | `POST` | Deterministic comparison, `no-store`                 |
| `/api/community/brief` | `GET`  | Community projection, `no-store`                     |
| `/api/health`          | `GET`  | Liveness + provider mode                             |
| `/api/health/ready`    | `GET`  | Readiness, `checks.ai.configured`                    |
| `/api/ai/briefing`     | `POST` | AI-1, single JSON                                    |
| `/api/ai/copilot`      | `POST` | AI-2, single JSON, two scopes                        |
| `/api/ai/indoor-coach` | `POST` | AI-3, single JSON, original inputs                   |
| `/api/ai/what-if`      | `POST` | AI-4, single JSON, two original inputs               |

There is **no** `GET` on any `/api/ai/*` route (asserted per route in its suite) and no streaming endpoint anywhere:
`grep -rn "text/event-stream" src app` returns exactly one line, a comment in
`app/api/ai/copilot/route.ts` stating that there is none.

---

## 3. Phase completion audit

| Phase    | Delivered                            | Evidence on disk                                         | State                                          |
| -------- | ------------------------------------ | -------------------------------------------------------- | ---------------------------------------------- |
| 0        | Docs and design                      | `docs/*`, `DESIGN.md`                                    | closed                                         |
| 1        | Shell, tokens, providers, harness    | test suites, build                                       | closed                                         |
| 2.1–2.4  | Today, freshness, household, ledger  | suites, screenshots                                      | accepted                                       |
| 3.1-a/b  | Accessibility shell, nav             | suites                                                   | accepted                                       |
| 3.2-a/b  | Journeys deterministic               | `journey-*` (6 suites), 140-case E2E                     | accepted                                       |
| 3.3      | Community                            | `community-*`                                            | accepted                                       |
| 3.4      | AI foundations                       | contracts, guards, fallback, eval, rate guard, telemetry | accepted                                       |
| 3.5      | Trust surfaces, consent, methodology | 10 components, 2 settings switches                       | accepted                                       |
| 3.6      | AI-1 briefing                        | `briefing.ts`, route, `ai-briefing.tsx`                  | accepted                                       |
| 3.7      | AI-2 Copilot                         | `copilot*` (9 files), ADR-035/036                        | accepted                                       |
| 3.8      | AI-3 Indoor Coach                    | `indoor-coach*`, ADR-037                                 | accepted                                       |
| 3.9      | AI-4 What-if                         | `what-if*`, ADR-038                                      | accepted                                       |
| **3.10** | Hardening                            | `PHASE_3_10_PREFLIGHT.md` (this)                         | **preflight done; implementation not started** |

No phase is behind on its own acceptance criteria. What is outstanding is the **cross-phase** work this phase exists for:
the honesty gate, the header/bundle gates, the full-suite run, the parity/a11y/perf sweep, the screenshot set, the
readiness report and the documentation reconciliation.

---

## 4. Honesty-gate audit (`scripts/verify-honesty.ts`)

**Finding: the script does not exist.** `ls scripts/` → only `ai-eval.ts`. `docs/IMPLEMENTATION_ROADMAP.md` records
`2.7 verify-honesty.ts — not yet built — deferred`; `docs/PHASE_3_PLAN.md` §15 acceptance criterion 1 depends on it;
`docs/TESTING.md` §10 describes it; risk **R-30** describes its allowlist. Today the honesty rules are enforced
_behaviourally_ by: `fixture-contract`, `evidence`, `journey-*`, `indoor-*`, `community-*`, `today-view`,
`ai-guards`, `ai-context`, `copilot-*`, `what-if-*` suites plus the E2E absence scans. That is strong, but it is not a
**gate**: nothing fails when a new hard-coded number is typed into a component.

**What the gate must actually check (scoped, not paranoid).**

| Surface                                                            | Source of truth                                                                         | Rule                                                                                                                                                                                                                                             |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `data/fixtures/*.json`, `data/fixtures/manifest.json`              | the fixture contract                                                                    | every numeric field is inside the schema the app parses; the file carries `fixtureId`, `generatedAt`, `isDemo`, `basis`, `source`, `limitations`; no unknown numeric key                                                                         |
| `data/reference/*.json`                                            | the cited reference files (`indoor-actions.json`, `community-actions.json`, thresholds) | every numeric field has a `source`/`citation` sibling, and its limitation codes are non-empty                                                                                                                                                    |
| JSX text nodes in `app/**`, `src/features/**`, `src/components/**` | props, `EvidenceValue`s, documented constants                                           | a digit in a **rendered text node** must be inside `{…}` interpolation (a value) or match an allowlisted documented constant (e.g. `4.9` ACH with its citation, `24`/`3` hour references, `0.1–100 km` field ranges)                             |
| `messages/*.json`                                                  | copy only                                                                               | a digit inside a copy string is allowed **only** as a placeholder (`{count}`, `{minutes}`, `{km}`), a unit name (`PM2.5`, `µg/m³`), a currency symbol, a band numeral in the six-band scale, or an allowlisted documented constant with a reason |
| Domain modules                                                     | formula + evidence                                                                      | no change: the gate does not re-derive arithmetic; it verifies that **no literal escapes** into rendering outside those paths                                                                                                                    |

**Deliberately out of scope** (so it is not a permissive allowlist hiding real values, and not a false-positive
generator): decorative numbers, ISO dates and clock times, ordinals, "step 1 of 4", navigation labels, version strings,
rate-limit numbers in error copy, `aria-*` values, CSS numbers, and test-only fixtures under `tests/`.

**Shape of the implementation (smallest robust version).**

```
scripts/verify-honesty.ts
  export interface Finding { file: string; line: number; text: string; rule: string }
  export function scanSource(files: {path: string; source: string}[]): Finding[]
  export function scanData(...): Finding[]
  export function scanCopy(...): Finding[]
  export const ALLOWED: { pattern: RegExp; reason: string; citation: string }[]
  // CLI: node --import tsx scripts/verify-honesty.ts [--self-test]
```

- Exit `1` with `file:line  rule  "text"` diagnostics when a finding exists; exit `0` on the tree.
- `--self-test` runs the **same detectors** over a built-in planted sample (`{"PM2.5 is 92 µg/m³ at 10:00"}` as a JSX
  text node and `"92"` in a copy string) and asserts they are caught; it writes **no file**, so the working project is
  never left with invalid content. Acceptance criterion 1 becomes: `--self-test` exits `1` **and** the real run exits
  `0` — the planted invalid example is proven in memory, and the "fails on a planted number" proof is quoted from the
  self-test run.
- A unit suite (`tests/unit/honesty-gate.test.ts`) asserts each rule fires, each allowlist entry carries a reason, and
  the real tree returns `[]`, so CI catches a regression without shelling out.
- Wire into `npm run verify` **after** `build` (it scans source and data, not `.next`).

**Do not** let the allowlist grow silently: every entry is `{pattern, reason, citation}` and the test asserts each has
all three. Anything without a citation is a failure to justify, not a pass.

---

## 5. Security-header audit

**Current state (measured on the running dev server, `curl -D - http://localhost:3201/`):**

```
Content-Security-Policy: default-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none';
  img-src 'self' data:; font-src 'self'; style-src 'self' 'unsafe-inline';
  script-src 'self' 'unsafe-inline' 'unsafe-eval'; connect-src 'self'; object-src 'none'
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
X-Frame-Options: DENY
Cross-Origin-Opener-Policy: same-origin
Permissions-Policy: geolocation=(), camera=(), microphone=()
```

- Headers are defined once in `next.config.ts` (`async headers()`, `source: "/:path*"`) — there is **no middleware**,
  so there is exactly one place to audit. `poweredByHeader: false` removes `X-Powered-By`.
- **HSTS is production-only** (`isDev ? [] : [{ Strict-Transport-Security: max-age=63072000; includeSubDomains;
preload }]`), which is correct and must not be weakened. On the dev server the header is legitimately absent.
- `style-src 'unsafe-inline'` is required by Next's inline styles; `script-src` drops `unsafe-inline`/`unsafe-eval` in
  production. **Do not** add `unsafe-*` to silence a failing test.
- No test currently asserts any of this (`grep -rn "content-security-policy" tests/` → none), and `SECURITY.md` §7
  keeps "Header test" unchecked.

**Plan — `tests/e2e/headers.spec.ts`.**

1. Enumerate the real routes from a constant list kept next to the spec (`/`, `/indoors`, `/journeys`, `/community`,
   `/copilot`, `/settings`, `/methodology`, `/onboarding`, the 8 API routes + `/api/health{,/ready}`), and assert the
   six headers on a real response for each (`page.request.get(...)` for APIs, `page.goto` + `page.request` for pages).
2. Assert the **production** CSP value exactly as configured for the mode the suite runs in: `unsafe-eval` present only
   when `NODE_ENV !== "production"`. The HSTS assertion runs only when the suite is pointed at a production server
   (`next start`), controlled by an explicit env flag; in dev the test asserts the header is **absent** and says why in
   a comment. This is a statement about the serving environment, never a claim that HSTS is verified in production.
3. Assert `X-Powered-By` is absent.
4. Assert `cache-control: no-store` on the four AI routes and `/api/air-quality`, `/api/journey/compare`,
   `/api/community/brief` (they already set it; the test makes it non-removable).
5. **CSP violation collection**: a fixture that listens for the `securitypolicyviolation` event on every visited page
   during the full suite and fails the test if any fires. Zero violations must be _observed_, not assumed, on `/`,
   `/journeys` (chart + form), `/copilot`, `/indoors`, `/community`.
6. A **production** header run is part of the Phase 3.10 verification commands: `next build` → `next start -p 3202` →
   `PLAYWRIGHT_BASE_URL=http://127.0.0.1:3202 PRODUCTION_SERVER=1 npx playwright test tests/e2e/headers.spec.ts`, then stop
   the server. This is the only way the HSTS assertion is honest.

---

## 6. Bundle and dependency audit

**Measured now.**

| Check                                                                  | Result                                                                                 |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `grep -rl "GEMINI\|AIza\|@google/genai\|generateContent" .next/static` | **no matches**                                                                         |
| Client components importing services                                   | none (`eslint` `no-restricted-imports` blocks `@/services/*` from UI code)             |
| `dangerouslySetInnerHTML` / `eval` / `new Function`                    | none in `src`, `app`                                                                   |
| Runtime dependencies                                                   | **12**; the only AI package is `@google/genai@3.6.1`, used solely behind `getAiClient` |
| Dev dependencies                                                       | 19                                                                                     |
| `npm audit --omit=dev --audit-level=high`                              | **`found 0 vulnerabilities`**                                                          |
| `.next/static` size                                                    | 1.8 MB total, 1.6 MB in `chunks`, largest single chunk 224 KB                          |
| `public/illustrations`                                                 | 189 KB of original SVG (no raster art)                                                 |
| Manifest/lockfile                                                      | agree (no install since `@google/genai` was added)                                     |

**Missing gate.** Add `tests/unit/bundle-scan.test.ts`:

- Reads `.next/static` (skips with an explicit message when the build directory is absent, so `vitest` alone stays
  green; the **verify chain runs it after `build`**).
- Fails on `GEMINI`, `AIza`, `@google/genai`, `generateContent`, `generativelanguage.googleapis.com`, `AI_PROVIDER_KEY`,
  and any `process.env.GEMINI*` reference in a client chunk.
- Asserts `@google/genai` appears only under `.next/server/**`.
- Asserts the total client chunk size stays under a **proposed** ceiling (§9) — the number itself is an owner decision,
  so the test reads one exported constant that can be adjusted without weakening the string checks.

Additionally, a **production verification step** in the verify chain: after `next build`, run the scanner as a script
(`node scripts/scan-bundle.mjs` or the vitest file) so a regression fails the command, not just a manual grep.

No dependency will be installed, upgraded or removed in this phase; `npm ci` remains the only install command and the
lockfile is untouched.

---

## 7. English / Hindi parity audit

**Measured.** `messages/en.json` and `messages/hi.json` each hold **834 keys with identical key sets** and **no empty or
whitespace-only value** (`findMissingKeys()` is already tested and green). Exactly **six** values are byte-identical
across locales, and each is legitimately language-neutral — but none is currently asserted with a reason:

| Key                                               | Why it is identical                                                             |
| ------------------------------------------------- | ------------------------------------------------------------------------------- |
| `community.summary.actionLine`                    | a placeholder-only template (`{n}` + symbol)                                    |
| `journeys.pairs.difference`                       | a signed-difference template (`{amount}`)                                       |
| `today.forecast.table.value`                      | a value+unit template                                                           |
| `topbar.languageEnglish` / `topbar.languageHindi` | language endonyms ("English", "हिन्दी" is translated; "English" is its own name) |
| `community.coverage.modelRunValue`                | a machine identifier shown verbatim                                             |

**Present and verified.** `<html lang={locale}>` is bound at render (`app/layout.tsx`), and the locale provider updates
`document.documentElement.lang` on change; `formatDate`/`formatTime`/`formatWithUnit` route every date, time and unit
through `Intl` with `en-IN`/`hi-IN`; the fallback matrix is localised for all 64 workflow × code × language
combinations; and the four AI surfaces render a visibly different block when the answer is deterministic
("BreatheWise explanation (not AI)" / "BreatheWise की व्याख्या (AI नहीं)").

**Gaps to close.**

1. A dedicated `tests/unit/i18n-parity.test.ts` (extending, not replacing, the existing assertion) that proves: key-set
   equality, no empty values, the six identical values are each **listed with a reason** (so a seventh cannot slip in),
   no copy string carries a stray placeholder, and every `{placeholder}` used in `en` exists in `hi` and vice versa.
2. **`<html lang>` assertions in E2E** for `en` and `hi` on `/`, `/journeys`, `/copilot`, `/settings` — and after a
   language switch, without a reload.
3. **Numeral/unit consistency**: Hindi copy may use Devanagari numerals only if the formatter does; today numbers come
   from `Intl` and are Latin digits in both locales. Add an explicit test so a hand-typed Devanagari numeral in copy
   fails, and a unit test that `formatWithUnit(58, "µg/m³", "hi")` keeps the non-breaking space and the same digits.
4. **Hindi axe pass** on all seven routes (today only a subset runs axe in Hindi).
5. **No mock represented as real AI output**: the E2E already asserts the "not AI" badge and the model id; the screenshot
   plan (§12) labels every mocked-answer capture as a simulation in its filename.

**Explicitly not claimed:** Hindi language _quality_ has not been measured. The 12-case Hindi subset is structural only
(OD-3.8) and the harness prints `QUALITY GATES: NOT MEASURED (synthetic outputs)`. This phase must not change either
line.

---

## 8. Deep accessibility and responsive audit

**Present.** Five Playwright projects (360/390/768/1366/1440); `AxeBuilder` with WCAG 2.0/2.1 A+AA tags in 10 of 13
specs; a 200 %-zoom equivalent test on `/community` only; `prefers-reduced-motion` handled in `src/styles/tokens.css`;
`aria-live` on the results region and one announcement per AI answer; `AiSurface` renders the fallback and generated
cases with structurally different markup; `<dialog>` uses the `open:flex` fix (R-51); a contrast suite
(`tests/unit/contrast.test.ts`, 15 assertions).

**Gaps.**

| Area                    | Gap                                                        | Work                                                                                                                                                                                                           |
| ----------------------- | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| axe matrix              | No single matrix proves 7 routes × 2 locales × 2 viewports | `tests/e2e/a11y.spec.ts`: `/`, `/indoors`, `/journeys`, `/community`, `/copilot`, `/settings`, `/methodology` × `en`/`hi` × 390/1440, zero serious/critical                                                    |
| Zoom                    | 200 % only on `/community`                                 | Add `/`, `/journeys`, `/copilot`, `/indoors` at 195 × 422                                                                                                                                                      |
| Reduced motion          | Untested                                                   | Emulate `prefers-reduced-motion: reduce`, assert no transition/animation on the plan timeline, the AI surface and the meter, and that the chart is static                                                      |
| Keyboard-only           | Only partially covered per feature                         | One scripted walk per AI journey: briefing (no action), Copilot ask → Stop → answer, Indoor Coach ask, What-if ask; assert focus stays on the button (never stolen by the answer) and that `Tab` order is sane |
| Focus restoration       | Not asserted anywhere                                      | After a dialog closes (`<dialog>` share summary, evidence disclosure), focus returns to the trigger                                                                                                            |
| Live regions            | Correct by construction                                    | Assert exactly **one** `aria-live` region changes per answer, and that a second answer replaces rather than appends an announcement                                                                            |
| Rate-limit announcement | Asserted in Copilot only                                   | Add the same assertion to What-if and Indoor Coach (429 → `role="status"` message, no focus move)                                                                                                              |
| Long words              | Asserted per screen informally                             | Add a 360-wide check that a long evidence id wraps (`break-all`) and never widens the page                                                                                                                     |
| Bottom-nav overlap      | Covered by tab-bar spacing                                 | Add an explicit assertion that the last 20 px of each page's content is not covered by the fixed nav after scrolling                                                                                           |

**NVDA:** a human must perform this; the preflight does not claim it. The implementation will produce
`docs/A11Y_MANUAL_NOTES.md` with a **blank checklist + script** (what to tab, what to listen for, expected announcements)
and an explicit "not yet performed" status unless the owner confirms a manual pass.

No SSE/streaming accessibility requirement remains: the requirement is that a complete JSON answer arrives and is
announced once — which the existing `AiSurface` behaviour already implements and the added tests pin.

---

## 9. Performance audit and existing budgets

**Finding: no performance budget exists in the repository.** `grep -rniE "LCP|CLS|INP|performance budget|lighthouse"`
over `docs/`, `DESIGN.md`, `AGENTS.md` returns no budget line. There is also no measurement artifact. The roadmap's
"LCP/CLS/INP budgets on mid-range emulation" is a task, not a recorded decision.

**Proposed budgets — owner approval required before they are used as acceptance criteria.**

| Metric                 | Proposed budget                                   | Rationale                                                                                                     |
| ---------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| LCP                    | ≤ **2.5 s**                                       | Standard "good" threshold; every route is server-rendered text with no hero image                             |
| CLS                    | ≤ **0.10**                                        | Fonts are variable and `next/font`-loaded; no late-inserted banners except the tab bar (already fixed-height) |
| INP                    | ≤ **200 ms**                                      | Interactions are local state and one POST; nothing long-running runs on the main thread                       |
| Route JS (transferred) | ≤ **250 kB** per route first load                 | Current largest single chunk is 224 KB uncompressed, so this needs a real measurement before it is adopted    |
| Total client JS        | ≤ **1.6 MB** uncompressed across chunks (current) | Anti-regression, not an optimisation target                                                                   |

**Documented emulation for the measurement (proposed):** Lighthouse mobile preset — **Moto G4-class mid-tier device,
4× CPU slowdown, Slow 4G (1.6 Mbps down / 750 kbps up, 150 ms RTT)** — on `/` (heaviest content), `/journeys` (form +
hand-drawn SVG chart) and `/copilot` (longest client thread). Recorded once, with the tool version, in
`docs/PHASE_3_10_REPORT.md`.

**Optimisation candidates, in order of measured risk (none applied before measurement):**

1. **Client JS**: 82 files carry `"use client"`. The largest chunk (224 KB) should be attributed per route before any
   split; the chart is pure SVG (no `recharts`), so the map to reduce is component boundaries, not libraries.
2. **Re-renders**: the `/journeys` screen keeps one `ScreenState` object and a `previous` ref; the What-if card is keyed
   by the pair, so a new comparison mounts rather than re-renders — good. No `React.memo` is used anywhere; measure
   before adding.
3. **Images**: 189 KB of original SVG illustrations, no raster; `img-src 'self' data:` is satisfied without remote fonts
   or trackers.
4. **API calls**: one request per explicit action; the only automatic traffic on `/` is the AI status check (disabled
   build ⇒ no model). No polling, no retries, no repeated fetches.
5. **Chart**: hand-drawn SVG from props; verify it is not re-rendered per keystroke in the form (it is not on the same
   screen) and that the SVG node count is bounded (6 forecast points + axis).

**Rule for this phase:** performance work may not weaken evidence validation, accessibility, deterministic behaviour or
the disabled-AI state. No dependency may be added for measurement; if Lighthouse cannot be run offline, the report says
so plainly instead of quoting a number.

---

## 10. Privacy and AI-boundary audit

**Present and verified now** (route suites + E2E):

| Boundary               | Evidence                                                                                                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/api/ai/briefing`     | body = `{language, style, factsId}` only; `bw.v1`, `savedAt`, `indoorSources`, `hasPurifier` asserted absent in the request                                                    |
| `/api/ai/copilot`      | body = `{question, scope, language, style, history?}`; history is **user-role only** (R-67 closed); scopes allowlisted (ADR-036); assistant text never travels                 |
| `/api/ai/indoor-coach` | body = `{language, style, inputs}`; no room, volume, CADR, ACH, plan, id; telemetry asserted free of `incense`, `wood-coal`, `sensitive`, `cadr`, `4.9`                        |
| `/api/ai/what-if`      | body = `{language, style, previous, current}`; no household, no delta, no score; telemetry asserted free of the distance, both departure times, both fares and both mode names |
| All four               | `cache-control: no-store`; handled failures `200` with deterministic fallback; `AI_ENABLED=false` ⇒ zero constructions, zero `generateContent` calls (asserted per route)      |
| Settings preview       | static, `data-request="none"`, zero fetch, labelled "Example — not generated output" (R-66 closed)                                                                             |
| Persistence            | no answer body is written to `localStorage`; consent and household are the only `bw.v1.*` writes (asserted)                                                                    |

**Gaps.**

1. `/journeys` has a `bw.v1`-absence E2E assertion; the **What-if card does not**. Add one: with a household and consent
   stored, open the card and assert the POST body contains no `bw.v1`, `savedAt`, household enum, plan key, room or
   CADR string — and that the key names appear in no telemetry event.
2. A single consolidated probe (`tests/e2e/privacy.spec.ts`) is worth having: visit all five data screens, perform the
   four AI actions with a mocked narrator, and assert over **every** captured request body that no `bw.v1` string,
   no `savedAt`, no household enum and no plan-ledger value appears. One test, all boundaries, no new machinery.
3. **R-63 stays unresolved**: no surface upgrades itself on visit, and this phase must not introduce one.

---

## 11. Full test plan (binding thresholds unchanged)

**Coverage thresholds stay 85 / 75 / 80 / 85.** No threshold will be lowered, and no test will be deleted to pass.

| #   | Command                                                                                    | Expected                                                              |
| --- | ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| 1   | `npx prettier --check .`                                                                   | clean                                                                 |
| 2   | `npx eslint src tests app scripts`                                                         | exit 0                                                                |
| 3   | `npx tsc --noEmit`                                                                         | exit 0                                                                |
| 4   | `npx vitest run`                                                                           | ≥ 937 tests, 0 failed                                                 |
| 5   | `npx vitest run --coverage`                                                                | ≥ 85/75/80/85                                                         |
| 6   | `npx tsx scripts/verify-honesty.ts`                                                        | exit 0 on the tree                                                    |
| 7   | `npx tsx scripts/verify-honesty.ts --self-test`                                            | exit **1** (the planted number is caught)                             |
| 8   | `npx next build`                                                                           | exit 0, 17 routes                                                     |
| 9   | `npx vitest run tests/unit/bundle-scan.test.ts` (after the build)                          | exit 0, no prohibited strings                                         |
| 10  | `npx tsx scripts/ai-eval.ts`                                                               | `107/25/12`, `QUALITY GATES: NOT MEASURED (synthetic outputs)`        |
| 11  | `PLAYWRIGHT_PORT=3201 npx playwright test --workers=1`                                     | **full suite, five projects, 0 failed** — see the honest caveat below |
| 12  | `next start -p 3202` + `PRODUCTION_SERVER=1 npx playwright test tests/e2e/headers.spec.ts` | exit 0, HSTS present, CSP strict                                      |
| 13  | `npm audit --omit=dev --audit-level=high`                                                  | `found 0 vulnerabilities`                                             |
| 14  | live smoke on 3201                                                                         | see §13                                                               |

**The full-suite run must be reported exactly as it happens.** Today's measured E2E load: **205 test declarations × 5
projects ≈ 1,025 cases** (minus the by-design skips in `ai-consent` and `copilot`), which is a 15–30 minute run on this
machine. The last recorded full run (Phase 3.6) reported **864 passed / 33 skipped / 3 failed** with two page-setup
timeouts and one reload abort while the dev server recompiled; Phase 3.7–3.9 ran only affected specs. Therefore:

- Run the full suite **once, serially (`--workers=1`), against a warm dev server**, and quote the numbers.
- If any case fails in the full run, it is a **failure**, even if it passes alone. Diagnose it (page-setup timeout vs
  real defect), record the actual diagnosis, and only then decide whether it is R-8/R-59 flakiness or a product bug.
  Re-running until green is not acceptance.
- `tests/e2e/screenshots.spec.ts` stays in the suite; it writes to `.cache/screenshots` and is not the submission set.

**`npm run verify` will be extended** to: `lint` → `format:check` → `typecheck` → `honesty` → `test` → `coverage` →
`build` → `bundle-scan` (+ `ai-eval`). E2E stays a separate command because it needs a running server, and the report
will say so.

---

## 12. Visual screenshot plan

**Current inventory:** 15 curated images in `docs/screenshots/phase-3-7/` (7), `phase-3-8/` (6), `phase-3-9/` (2).
`docs/screenshots/phase3/` **does not exist**; `tests/e2e/screenshots.spec.ts` writes to `.cache/screenshots` (build
artefact, not submission material).

**Plan — `docs/screenshots/phase3/`, named `route-viewport-locale-state.png`.** Every file is captured from the current
build by a curated spec (`tests/e2e/submission-shots.spec.ts`, run last, `--workers=1`), full-page at 390 and 1440,
`en` and selected `hi`, with the sticky chrome not overlapping content.

| Route          | States to capture                                                                                | Labels used in filenames                                              |
| -------------- | ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| `/`            | fresh, aging, stale, expired, briefing fallback (`not AI`), Hindi fresh                          | `fresh`, `aging`, `stale`, `expired`, `briefing-fallback`, `hi-fresh` |
| `/indoors`     | plan with HVAC, sizing filled, coach floor, coach fallback, Hindi                                | `plan`, `sizing`, `coach-floor`, `coach-fallback`, `hi-plan`          |
| `/journeys`    | idle, ready, absence, what-if card (different hour), what-if blocked (different distance), Hindi | `idle`, `ready`, `absence`, `whatif`, `whatif-blocked`, `hi-ready`    |
| `/community`   | empty selection, three selections, share dialog                                                  | `empty`, `selected`, `share-dialog`                                   |
| `/copilot`     | empty thread with suggestions, rate-limited, fallback, mocked answer (`MOCK`), Hindi             | `empty`, `rate-limited`, `fallback`, `mock-answer`, `hi-empty`        |
| `/settings`    | consent off, consent on, static preview                                                          | `consent-off`, `consent-on`, `preview`                                |
| `/methodology` | top, AI section, evidence gallery                                                                | `top`, `ai-section`, `gallery`                                        |

**Rules for the set.**

- Any capture of a _generated_ answer is a **mocked simulation**; its filename carries `mock-` and the caption says
  "simulation — no model output was produced in this build". Nothing may imply a real model ran.
- Every image is captured from the current build in the same session as the readiness report; no older phase folders are
  reused as submission material.
- Deterministic runtime is distinguished from simulation by the filename prefix and by the visible badge in the image
  (`BreatheWise explanation (not AI)` vs `AI-generated`).
- No clipped content, no sticky-nav overlap, no untranslated string, no **anything** that implies live data.

**Requiring owner visual review (8):** `/` fresh and expired, `/journeys` what-if, `/copilot` mock answer, `/indoors`
coach floor, `/settings` consent-off, `/methodology` AI section, and one Hindi pair (`/` fresh-hi, `/journeys` hi-ready).

---

## 13. Readiness conditions

### Verified and ready (evidence exists today)

- 937 unit/integration tests, 62 files, 0 failed; coverage 95.62 / 88.83 / 95.37 / 97.17 against 85 / 75 / 80 / 85.
- Production build exit 0 with 17 app routes; `ƒ /api/ai/what-if` present; `/_not-found` and `/_global-error` handled.
- `/journeys` E2E 140 passed / 0 failed at five viewports; `/copilot` 103/7/0 and `/indoors`+coach 183/0 at Phase 3.7/3.8.
- Six security headers present on every route in dev; HSTS correctly production-only; CSP strict in production.
- Client chunks contain no `GEMINI`, `AIza`, `@google/genai` or `generateContent`; `npm audit --omit=dev` → 0
  vulnerabilities; 12 runtime dependencies, none added since Phase 3.4.
- 834/834 dictionary keys, no empty values; `<html lang>` bound to the locale; all 64 fallback combinations localised.
- Privacy boundaries asserted per route; `no-store` on all data and AI routes; AI disabled ⇒ zero constructions.
- All four AI workflows answer with the deterministic fallback in this build, labelled "not AI".
- Documentation exists for every phase, every owner decision (ADR-030…ADR-038) and every risk.

### Deferred but acceptable for this submission (owner-authorised)

- **R-2** — live data and provider licensing (see §14). No live request is made and no live claim is made.
- **R-63** — Daily Briefing upgrade-on-visit; explicitly not implemented.
- **Model quality and captured-answer evaluation** — `QUALITY GATES: NOT MEASURED (synthetic outputs)`; the 12-case Hindi
  subset is structural only.
- **Manual NVDA pass** — not performed; the notes file will state that.
- **Performance numbers** — to be _reported_ if measurement is possible; budgets await owner approval (§9).
- **Git history** — zero commits; submission material is the working tree unless the owner authorises `git init` +
  an initial commit (AGENTS.md §3 requires approval).

### Not ready (must be done before submission)

1. `scripts/verify-honesty.ts` (+ its unit test and its `--self-test`).
2. `tests/e2e/headers.spec.ts` + the production-header run.
3. `tests/unit/bundle-scan.test.ts` + the verify-chain step.
4. One **full** `--workers=1` Playwright run with its actual result recorded.
5. `tests/e2e/a11y.spec.ts` (7 routes × 2 locales × 2 viewports) and the zoom/reduced-motion/keyboard additions.
6. `tests/unit/i18n-parity.test.ts` + `<html lang>` and numeral/unit tests.
7. The What-if `bw.v1`-absence probe and the consolidated privacy probe.
8. `docs/screenshots/phase3/` from the current build.
9. Documentation reconciliation: §15 streaming references, R-27, R-75…R-78 rows, R-2 deferral, CHALLENGE statuses,
   IMPLEMENTATION_ROADMAP 3.8/3.10 statuses, `DATA_SOURCES` "live mode in the same session", plus `README.md`.
10. `docs/PHASE_3_10_REPORT.md` with every command's actual output.

**Status sentence for the submission** (not "production-ready"):

> **Submission-ready demo build. Air-quality data is synthetic demo data; AI narration is disabled (`AI_ENABLED=false`)
> and every AI surface renders the deterministic fallback. Live-data integration (R-2) and model-quality validation
> remain deferred.**

---

## 14. R-2 written deferral (owner decision, recorded verbatim in effect)

**R-2 — Open-Meteo licensing and live-data integration: DEFERRED.** For this submission:

- the existing **synthetic/demo fixtures are the only air-quality data source**;
- **no live Open-Meteo request**, no OpenAQ integration, no provider scraping;
- **no real-time air-quality claim** and no representation of the fixture as a live sensor reading;
- **no claim that provider licensing has been resolved**;
- live-data integration requires a **separate post-submission licensing review and explicit authorisation**.

R-2 stays **visible as a deferred condition**, never "resolved". Recorded in: `docs/DATA_SOURCES_AND_LICENSING.md`
(§licensing + risk table), `docs/PHASE_3_PLAN.md` §16 risk table, `docs/SECURITY.md` §7, `docs/PROGRESS.md`, the
readiness sentence in §13 above and `docs/PHASE_3_10_REPORT.md`.

**Also to correct while recording it:** `DATA_SOURCES_AND_LICENSING.md` risk **R-4** currently says "live mode can be
shown in the same session with a mode switch that is itself labelled". That is no longer true and must be rewritten to:
_"Demo mode is the only mode in this build; a live-mode claim would require R-2 to be resolved first (deferred)."_

---

## 15. Remaining risks, stale documentation and owner decisions

### New documentation corrections required (stale or contradicted by the code)

| File                                 | Stale text                                                                                                                                                   | Correction                                                                                                                                                                                                      |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/PHASE_3_PLAN.md` §15           | "code-split the Copilot/SSE client", "focus restoration after streaming", "streamed text appears in blocks", "the chart is not re-rendered per stream frame" | Rewrite for single-JSON answers: code-split the Copilot client if measurement justifies it; focus restoration is asserted after an answer; text appears as a complete block; the chart is on a different screen |
| `docs/PHASE_3_PLAN.md` §16           | risk **R-27** describes an SSE `ReadableStream`, abort propagation and a 200 ms abort test                                                                   | Mark **withdrawn by OD-3.12** with a one-line provenance, and keep the row (do not delete history)                                                                                                              |
| `docs/PHASE_3_PLAN.md` §16           | **R-75…R-78** exist only in the 3.9 report and ADR-038                                                                                                       | Add the four rows                                                                                                                                                                                               |
| `docs/DATA_SOURCES_AND_LICENSING.md` | R-4 "live mode can be shown in the same session"                                                                                                             | Rewrite as deferred (see §14)                                                                                                                                                                                   |
| `docs/IMPLEMENTATION_ROADMAP.md`     | rows 3.8/3.9 have no status; 3.10 row lists `verify-honesty` as deferred                                                                                     | Update to "built" with dates; keep 2.7 as the one open item until the script lands                                                                                                                              |
| `docs/CHALLENGE_ALIGNMENT.md`        | R4 "Planned", R5 "half built … AI-3 and AI-4 Planned", R6 "Planned"                                                                                          | Update to built/partial truth: R4 built for what-if narration, threshold-flip not built; R5 four workflows built with quality unmeasured; R6 built (area registry, bands, ₹)                                    |
| `docs/SECURITY.md` §7                | three unchecked items (header test, dependency audit, `dangerouslySetInnerHTML`)                                                                             | Tick with the evidence that now exists, or state precisely why an item is not applicable                                                                                                                        |
| `docs/API.md` §1                     | historical "except AI streaming" wording                                                                                                                     | Confirm it already reads as withdrawn; align if not                                                                                                                                                             |
| root                                 | no `README.md`, no `LICENSE`                                                                                                                                 | `README.md` with the demo-data/AI-disabled/R-2 statements (required by the licensing doc's own text); licence file if the owner chooses one                                                                     |

### Owner decisions needed for 3.10 (each is small)

| Id          | Question                                                                                                                                                      | Recommendation                                                                             |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| **OD-3.27** | Approve the three performance budgets and the emulation profile in §9?                                                                                        | Approve as **proposed** values; report measurements, do not optimise blindly               |
| **OD-3.28** | May `git init` + one initial commit be made for the submission? (AGENTS §3 requires approval)                                                                 | **Yes**, so the submitted tree is reviewable and reproducible                              |
| **OD-3.29** | Is a `LICENSE`/`README.md` wanted, and under which licence?                                                                                                   | README **yes** (it is already promised by the docs); licence only if the owner has decided |
| **OD-3.30** | May one deliberate, temporary invalid number be planted in a **copy file** for the honesty-gate proof, or is the in-memory `--self-test` sufficient evidence? | **In-memory `--self-test` only** — nothing invalid ever lands in the tree                  |
| **OD-3.31** | Is a manual NVDA pass available before 2026-11-29, or is "not performed" the honest status?                                                                   | Record honestly; do not claim a manual pass                                                |

**Risks unchanged and still open:** R-2 (deferred, §14) · R-37 (verdict heuristic is not a validator) · R-48/R-55
(rate guard and cache are process-local) · R-52 (page overflow below ~310 px) · R-53 (`AI_ENABLED` is process-wide) ·
R-54 (guards are structural) · **R-63 (upgrade-on-visit, unresolved)** · R-64 (visible thread unbounded in memory) ·
R-75…R-78 (what-if).

---

## 16. File-by-file implementation plan (Phase 3.10)

**New — gates and audits**

| File                                 | Purpose                                                                                                                                           |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scripts/verify-honesty.ts`          | The gate: `scanSource` / `scanData` / `scanCopy`, `ALLOWED` with reasons+citations, CLI with `--self-test`, non-zero exit on a finding            |
| `tests/unit/honesty-gate.test.ts`    | Each rule fires; each allowlist entry has reason+citation; the real tree is clean                                                                 |
| `tests/unit/bundle-scan.test.ts`     | Scans `.next/static` after a build; fails on the prohibited strings; asserts the SDK lives only in server chunks; size ceiling from one constant  |
| `tests/e2e/headers.spec.ts`          | The six headers on every route, `X-Powered-By` absent, `no-store` on data routes, CSP-violation listener, HSTS only under `PRODUCTION_SERVER=1`   |
| `tests/e2e/a11y.spec.ts`             | 7 routes × 2 locales × 2 viewports axe; 200 % zoom on four routes; reduced-motion; keyboard-only walks of the four AI journeys; focus restoration |
| `tests/e2e/privacy.spec.ts`          | Every captured request body free of `bw.v1`, `savedAt`, household enums, plan values; the What-if card included                                   |
| `tests/e2e/submission-shots.spec.ts` | The curated `docs/screenshots/phase3/` set (§12), labelled, current build only                                                                    |
| `tests/unit/i18n-parity.test.ts`     | Key-set equality, no empties, the six neutral values with reasons, placeholder symmetry, numerals/units                                           |
| `docs/PHASE_3_10_REPORT.md`          | Every command with its actual output, the full-suite result, the screenshot index, the readiness conditions                                       |

**Modified**

| File                                                                                                                     | Change                                                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `package.json`                                                                                                           | `verify` = lint → format:check → typecheck → honesty → test → coverage → build → bundle-scan → ai-eval; add `verify:honesty`, `verify:bundle`, `verify:headers` scripts |
| `tests/unit/i18n-navigation.test.ts`                                                                                     | Keep; the parity file extends it                                                                                                                                        |
| `tests/e2e/journeys.spec.ts`                                                                                             | Add the What-if `bw.v1`-absence assertion (or leave to `privacy.spec.ts` — one place, no duplication)                                                                   |
| `docs/{PHASE_3_PLAN,IMPLEMENTATION_ROADMAP,CHALLENGE_ALIGNMENT,SECURITY,DATA_SOURCES_AND_LICENSING,TESTING,PROGRESS}.md` | The corrections in §15                                                                                                                                                  |
| `README.md` (new)                                                                                                        | What it is, demo-data statement, AI disabled, R-2 deferred, how to run, how to verify                                                                                   |

**Not modified:** any AI contract, any guard, the prompt files, the dataset, the fixtures, `next.config.ts` (headers are
correct), the dependency list, the coverage thresholds.

---

## 17. Exact acceptance criteria for Phase 3.10

1. `scripts/verify-honesty.ts` exits **0** on the tree and **1** on `--self-test`; both runs are quoted in the report.
2. `tests/e2e/headers.spec.ts` is green on every route; the production run asserts HSTS and the strict CSP; **zero** CSP
   violations were observed across the browser suite; no `unsafe-*` was added to the production CSP.
3. `tests/unit/bundle-scan.test.ts` is green against the real `.next/static`, and fails when a prohibited string is
   injected into the scan fixture (unit-level proof).
4. `npm audit --omit=dev --audit-level=high` output is quoted; no dependency was added, removed or upgraded.
5. `docs/screenshots/phase3/` exists from the current build, labelled by route/viewport/locale/state, with every mock
   marked as a simulation; no clipped, overlapped or untranslated image.
6. axe: **0 serious/critical** on 7 routes × 2 locales × 390/1440; 200 %-zoom and reduced-motion checks green; keyboard
   walks recorded; one announcement per answer; no focus theft.
7. Hindi: 834/834 keys, no empties, the six neutral values listed with reasons, placeholder symmetry, `<html lang>`
   assertions, numeral/unit consistency — all as tests.
8. Privacy: every AI request body free of `bw.v1`/`savedAt`/household enums/plan values; room, volume and CADR never
   travel; assistant text never travels as Copilot history; no answer body persisted; `no-store` everywhere.
9. Full Playwright suite run **once** at `--workers=1`, result quoted exactly; any failure diagnosed in writing.
10. Coverage ≥ 85/75/80/85 (actual: 95.62/88.83/95.37/97.17 today); unit count ≥ 937.
11. `npx next build` exit 0 with 17 routes; `ai-eval` still prints `107/25`, `107/107`, `25/25`, `12/12` and
    `QUALITY GATES: NOT MEASURED (synthetic outputs)`.
12. Every documentation correction in §15 is applied; **R-2 recorded as deferred**, **R-63 unresolved**, **R-37 open**,
    **R-75…R-78 in the canonical table**, R-27 marked withdrawn by OD-3.12.
13. `docs/PHASE_3_10_REPORT.md` exists with the readiness conditions of §13 and the status sentence (not
    "production-ready").
14. No commit, push, tag, remote or deployment without the owner's explicit authorisation (OD-3.28).

---

## 18. Submission material checklist

| Item                                                                                          | State today                                               | Needed                                      |
| --------------------------------------------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------- |
| `README.md` (what it is, how to run, how to verify, demo-data + AI-disabled + R-2 statements) | **absent**                                                | create                                      |
| `docs/PHASE_3_10_REPORT.md` (readiness report)                                                | absent                                                    | create                                      |
| `docs/PHASE_3_REPORT.md` (the §15 completion-gate artefact)                                   | absent                                                    | decide: fold into the 3.10 report or create |
| `docs/screenshots/phase3/` curated set                                                        | **absent** (15 images in per-phase folders)               | capture                                     |
| Owner-reviewed screenshots (§12 list of 8)                                                    | pending                                                   | owner review                                |
| Honesty gate + its proof                                                                      | **absent**                                                | implement                                   |
| Header test + production header run                                                           | **absent**                                                | implement                                   |
| Bundle-scan test + verify-chain step                                                          | **absent**                                                | implement                                   |
| Full-suite run record                                                                         | **not since 3.6**                                         | run once, quote                             |
| Parity/a11y/privacy specs                                                                     | partial                                                   | implement                                   |
| Performance measurement + approved budgets                                                    | **none**                                                  | owner decision + measure                    |
| Licence decision                                                                              | none                                                      | owner decision                              |
| Git repository with at least one commit                                                       | **zero commits, 23 untracked entries**                    | owner decision                              |
| Dev server on 3201 preserved                                                                  | running (200)                                             | keep running for review                     |
| Artifacts kept off `C:`                                                                       | `.cache/` git-ignored, all outputs under the project root | unchanged                                   |

---

## 19. Commands used for this preflight (read-only evidence)

```
ls scripts/                                     → ai-eval.ts only (no verify-honesty)
curl -D - http://localhost:3201/                 → 6 security headers; no HSTS (dev, by design)
grep -rl "GEMINI|AIza|@google/genai|generateContent" .next/static → no matches
grep -rn "services/ai" src/features/ai/ai-disclosure.tsx → comment only, no import
npm audit --omit=dev --audit-level=high          → found 0 vulnerabilities
node -e … messages/en.json vs hi.json            → 834 = 834, identical sets, 0 empty values, 6 identical values
grep -c 'test(' tests/e2e/*.spec.ts              → 205 declarations × 5 projects ≈ 1,025 cases
grep -rniE "LCP|CLS|INP|budget" docs DESIGN.md   → no performance budget exists
grep -rn "text/event-stream" src app             → none (SSE withdrawn, OD-3.12)
grep -n "SSE|stream" docs/PHASE_3_PLAN.md §15    → 4 stale instructions to correct
grep -n "R-75|R-76|R-77|R-78" docs/PHASE_3_PLAN.md → no rows (only in the 3.9 report)
du -sh .next/static public/illustrations         → 1.8 MB / 189 KB
curl -s http://localhost:3201/api/health/ready   → checks.ai.configured = false
```

`AI_ENABLED=false` throughout; no credential was read, no client was constructed, no model was called, no provider was
contacted, and no file other than this one was written.
