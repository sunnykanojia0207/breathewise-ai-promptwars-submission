# Phase 2.1 Report — Today: Your Personalized Clean-Air Dashboard

**Status:** complete and verified, awaiting owner approval before Phase 2.2.
**Date:** 2026-11-24 · **Root:** `D:\urban-air-quality-assistant` · **Commits:** none (per O-5).
**Scope guard:** no live provider call, no Gemini call, no new dependency, no other feature page, no
schema change, no deployment.

---

## 1. What this phase had to prove

Phase 2.1 is a **walking skeleton**, not a finished dashboard: one route that exercises the whole spine —
fixture → validated contract → pure view model → server component → client interaction — with the
honesty rules enforced by code and by tests rather than by careful copy alone. If any layer were wrong,
the screen would say so.

| Requirement                                                            | Where it lives                                                                        | How it is proven                                                                  |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| A. Header: Mumbai, date, language, title, Copilot entry, 4 mobile tabs | `app/(app)/page.tsx`, `src/components/shell/*`                                        | `tests/e2e/shell.spec.ts` (unchanged, still green), `today.spec.ts` language test |
| B. Main panel: value + unit + 6-band ramp + Sample badge + provenance  | `air-quality-hero.tsx`, `air-ledger.tsx`, `band-meter.tsx`, `evidence-disclosure.tsx` | `today.spec.ts` §data and provenance, `today-view.test.ts`                        |
| C. Forecast from fixture values, labelled sample, table disclosure     | `forecast-chart.tsx`, `src/domain/forecast.ts`                                        | `forecast-geometry.test.ts`, `today.spec.ts` chart tests                          |
| D. Family plan: Situation → Meaning → Choice → Consequence             | `plan-timeline.tsx`, `src/domain/plan.ts`                                             | `plan.test.ts` (8 tests), `today.spec.ts` plan tests                              |
| E. AI briefing preview, deterministic, visibly not AI                  | `briefing-preview.tsx`                                                                | `today.spec.ts` "not AI output" test                                              |
| F. Quick navigation with planned/available states                      | `quick-nav.tsx`                                                                       | `today.spec.ts` quick-nav test                                                    |
| States: loading / unavailable / error                                  | `today-states.tsx`, `?state=` dev hook                                                | `today.spec.ts` states test                                                       |
| API contract for the same numbers                                      | `app/api/air-quality/route.ts`                                                        | 4 contract tests in `today.spec.ts`                                               |

---

## 2. Data path (one direction, no shortcuts)

```
data/fixtures/mumbai-synthetic.json        hand-structured sample (O-4: nothing was captured)
        │
        ├─ src/contracts/fixture.ts         zod: strict, unit/interval/basis enums, 0–1000 range,
        │                                   chronological forecast, no live source id on synthetic data,
        │                                   no kilometre resolution, ≥1 limitation
        │
        ├─ src/services/air-quality/fixture-source.ts   server-only, manifest cross-check, cached
        │
        ├─ src/domain/today.ts             buildTodayView: EvidenceValue + band + ledger position +
        │                                   forecast + plan + briefing (pure, no I/O, no clock)
        │
        ├─ app/(app)/page.tsx               server component owns data + the three states
        ├─ app/api/air-quality/route.ts     same view model, projected to JSON, no-store
        │
        └─ src/features/today/*.tsx         client presentation only; no arithmetic, no fallbacks
```

The screen and the API are two projections of one function, so they cannot disagree about a number.
Nothing in `src/features/today` computes a PM2.5 value, a band, a peak or a percentage.

**Fixture:** `mumbai-synthetic-2026-11-20T09Z`, `basis: synthetic`, `kind: modelled`,
`interval: 1 h mean`, `confidence: medium`, 62 µg/m³ at 08:00Z, six forecast points (3-hourly,
09:00Z → next-day 00:00Z), four limitation codes, licence "Synthetic sample — not a provider capture;
provider terms CC BY 4.0". "Regional model grid" is a phrase, never a kilometre figure.

---

## 3. Files

**New (19 files, 2 367 lines including tests):**

| File                                                                      | Lines | Role                                                                  |
| ------------------------------------------------------------------------- | ----- | --------------------------------------------------------------------- |
| `src/contracts/fixture.ts`                                                | 138   | Zod fixture + manifest contract, honesty refinements                  |
| `src/domain/today.ts`                                                     | 106   | `TodayView` / `TodayBriefing` view model                              |
| `src/domain/plan.ts`                                                      | 120   | Deterministic plan rules, cleanest/peak windows, flat-curve detection |
| `src/domain/forecast.ts`                                                  | 110   | Chart geometry + trend, pure and hydration-stable                     |
| `src/services/air-quality/fixture-source.ts`                              | 71    | Server-only fixture loader                                            |
| `src/services/today.ts`                                                   | 15    | Fixture → view                                                        |
| `app/api/air-quality/route.ts`                                            | 120   | Read endpoint with problem+json errors                                |
| `src/components/ds/band-meter.tsx`                                        | 42    | Six-segment meter (second signal after the number)                    |
| `src/components/ds/air-ledger.tsx`                                        | 65    | Signature rail with position marker                                   |
| `src/features/today/air-quality-hero.tsx`                                 | 92    | Hero composition                                                      |
| `src/features/today/forecast-chart.tsx`                                   | 255   | SVG chart + table disclosure                                          |
| `src/features/today/plan-timeline.tsx`                                    | 130   | Three-beat daily plan                                                 |
| `src/features/today/briefing-preview.tsx`                                 | 121   | Deterministic briefing slot                                           |
| `src/features/today/quick-nav.tsx`                                        | 99    | Four destinations with honest state badges                            |
| `src/features/today/evidence-disclosure.tsx`                              | 125   | `aria-expanded` evidence panel                                        |
| `src/features/today/today-states.tsx`                                     | 106   | Skeleton, unavailable, error                                          |
| `src/features/today/today-dashboard.tsx`                                  | 26    | Section order                                                         |
| `data/fixtures/mumbai-synthetic.json`, `manifest.json`                    | 54    | The sample itself                                                     |
| `tests/unit/{fixture-contract,plan,forecast-geometry,today-view}.test.ts` | 347   | 33 new unit tests                                                     |
| `tests/e2e/today.spec.ts`                                                 | 225   | 15 interactions, run at 5 viewports                                   |

**Modified:** `app/(app)/page.tsx` (real screen), `src/domain/evidence.ts` (`limitationCodes`),
`src/components/ds/evidence-bar.tsx` (label/value rows on mobile, `showDemo`), `src/components/ui/badge.tsx`
(neutral contrast), `src/components/shell/sidebar-nav.tsx` (footer legibility), `messages/en.json` +
`messages/hi.json` (+91 keys each, 285 total, zero missing), `app/globals.css` (three keyframes).

---

## 4. Honesty controls (the part that matters)

| Risk                                 | Control                                                                                                     | Test that fails if the control is removed                                                                                                                                                                                                 |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sample value read as live            | `isDemo` + `demoProvenance` on every `EvidenceValue`; `DemoBadge` in hero and chart; copy never uses "live" | `today.spec.ts` asserts hero contains "Sample data" and not "live"/"measured station"                                                                                                                                                     |
| Invented AQI category                | Band comes from `classifyBand` (CPCB NAQI sub-index); API returns `basis`                                   | `air-quality.test.ts` (existing) + `today-view.test.ts`. **Superseded in Phase 3.2-a:** the value was a PM2.5 concentration classified with index cut-offs; `classifyConcentration` over the CPCB PM2.5 rows replaced it (see ADR-029 §1) |
| Synthetic data dressed as a provider | Zod `superRefine` rejects `open-meteo*` source ids on synthetic fixtures                                    | `fixture-contract.test.ts` "borrows a live provider id"                                                                                                                                                                                   |
| Street-level precision               | `resolution` enum is `"regional model grid"`; a kilometre string fails validation                           | `fixture-contract.test.ts` "rejects a kilometre resolution"; `today-view.test.ts` "never invents a resolution in km"                                                                                                                      |
| Forecast presented as current        | Chart heading, badge, table caption and note all say sample forecast                                        | `today.spec.ts` forecast test                                                                                                                                                                                                             |
| Deterministic copy labelled AI       | Briefing badge says "Deterministic preview"; no AI surface, no AI badge, no model name                      | `today.spec.ts` briefing test (checks note text, zero `ai-badge`)                                                                                                                                                                         |
| Medical claims                       | Every plan item carries a limitation; hero ends with "Guidance only, not medical advice."                   | `plan.test.ts` limitation assertions                                                                                                                                                                                                      |
| Silent fallback numbers              | Empty forecast yields an empty plan and an explicit fallback to the observed value                          | `today-view.test.ts` "falls back to the observation when the forecast is empty"                                                                                                                                                           |
| Sample cached as a reading           | `cache-control: no-store` on the endpoint                                                                   | `today.spec.ts` API test asserts the header                                                                                                                                                                                               |
| Invented area                        | Unknown `area` → 400, no synthesis on request                                                               | `today.spec.ts` "refuses an area it does not have"                                                                                                                                                                                        |

---

## 5. Verification (all run on this machine, this phase)

| Gate         | Command                                                                 | Result                                                                                              |
| ------------ | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Format       | `npm run format:check`                                                  | **All matched files use Prettier code style**                                                       |
| Lint         | `npm run lint`                                                          | **0 problems** (one real fix: JSX inside `try/catch` in the page)                                   |
| Types        | `npm run typecheck`                                                     | **clean**, incl. `exactOptionalPropertyTypes`                                                       |
| Unit         | `npx vitest run`                                                        | **90 passed** (10 files; 41 before Phase 2.1)                                                       |
| Coverage     | `npx vitest run --coverage`                                             | **96.0 % lines / 84.2 % branches / 96.2 % functions**; `domain/` 100 % lines                        |
| Build        | `npm run build`                                                         | **success**, 12 routes incl. `/api/air-quality`, no warnings                                        |
| Audit        | `npm audit --omit=dev` / `npm audit`                                    | **0 vulnerabilities** both                                                                          |
| E2E          | `npx playwright test`                                                   | **175 passed** (5 viewports × 35 tests)                                                             |
| Axe          | inside `today.spec.ts` + `shell.spec.ts`                                | **0 serious / 0 critical** on `/` at all five viewports and on `/methodology`                       |
| Visual       | `tests/e2e/screenshots.spec.ts` + `.cache/screenshots/full-today-*.png` | captured at 360×800, 390×844, 768×1024, 1366×768, 1440×900; reviewed in EN and HI                   |
| Layout audit | DOM measurement script (`.cache/audit.cjs`)                             | horizontal overflow **0 px** at 360/1440 in EN and HI; no clipped blocks; no tap target under 24 px |

Thresholds were not touched: 85 lines / 75 branches / 80 functions / 85 statements.

---

## 6. Defects found by looking, then fixed

A screenshot pass at 390 and 1440 found real problems that the green test suite did not. Each was fixed
and re-verified:

1. **Chart used ~55 % of its card** (hard `max-width`) — removed; the plot now spans the card.
2. **Chart labels were 5–6 px on a phone** because one viewBox was scaled from 720 → 340. Fixed with two
   geometries (360×200 mobile, 720×240 desktop); exactly one is visible and exposed to assistive tech.
3. **Fake y-axis** showed padded domain numbers (`84`, `0`) the fixture never contained — replaced with a
   data-domain axis and area fill at 8 % per DESIGN.md §11.4, no gridlines.
4. **Axis labels off the frame / uneven ticks** — three ticks, first anchored `start`, last `end`.
5. **"View as table" looked like a stray disabled row** — now a pill disclosure with a rotating chevron
   and a bordered table.
6. **Hero metadata was one cramped line ending in stranded `·` separators** — EvidenceBar now renders
   label/value rows on mobile and inline-with-separators from `sm` up (also improves `/methodology`).
7. **Evidence button floated in a whitespace pocket** with no visible relationship to the data — moved to
   the hero header alongside the Sample badge, with the duplicated badge removed from the panel.
8. **Family cards had inconsistent surfaces and dividers** (first card tinted, dividers at different
   heights) — one surface for all three, `mt-auto` footer, heading reserved two lines on desktop.
9. **Briefing footer** had a mid-block Copilot button and a stray full-width divider — note on its own
   line, then a row with the forward-looking sentence and the button on one baseline.
10. **"This destination exists as a placeholder in this build."** — developer voice shipped to users.
    Rewritten as user-facing copy in both languages.
11. **Band rail marker was barely visible** — now a 3 px marker with an ivory ring on a raised wrapper.
12. **Neutral/demo badges used `--text-muted` on `--bg-sunken`** — bumped to `--text-secondary`.
13. **Sidebar disclaimer at 11 px in `--forest-300`** — 12 px in `--forest-200`.
14. **Screenshot capture failed once** with `UNKNOWN: unknown error, open …png` (a Windows file lock, not a
    rendering problem). The capture helper now retries the write up to three times; the image content is
    deterministic, the lock is not. The suite was then re-run end to end: **175/175**.
15. **One Chromium worker crashed** (`0xC0000409`) during an API test while the whole suite ran in parallel.
    The test passed on its own and in the following full run; recorded here rather than hidden, because a
    flaky gate is a gate you stop trusting.

---

## 7. Deliberate deviations

| Decision                                                            | Reason                                                                                                                                                                     | Recorded                                                                 |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Forecast chart is hand-drawn SVG, not Recharts                      | (a) the brief for this phase forbids new dependencies without approval; (b) one series, one chart; (c) geometry from a pure function is unit-testable and hydration-stable | new **ADR-023**; ADR-019 keeps Recharts as the plan once charts multiply |
| `?state=` development hook renders loading/unavailable/error        | The three states must be inspectable and testable without breaking the build or faking failures in production; the hook is compiled out under `NODE_ENV=production`        | §8, PROGRESS risk R-9                                                    |
| `/api/air-quality` returns `window=24h` only as an explicit request | Phase 2.1 has no 24 h product surface; returning the whole series by default would invent a feature                                                                        | API.md §2 "As built"                                                     |

---

## 8. Known limits of this phase (on purpose)

- One area (Mumbai), one fixture, one pollutant. No provider adapter is wired: `AIR_QUALITY_PROVIDER`
  still only names `demo`.
- The briefing is rule-composed. No Gemini client, no model call, no spend.
- Plan copy is generic by design: it says "move outdoor time to the cleanest window", not "take Aarav to
  football at 5", because Phase 3 owns the household profile.
- No 12-hour ledger trajectory (dotted continuation) — that needs the 24 h surface to be real, not
  sample-shaped.
- Dev-only state hook is not reachable in a production build (verified by `NODE_ENV` guard).

---

## 9. Open risks carried forward

| ID  | Risk                                                               | Mitigation now                                                                                      |
| --- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| R-2 | Open-Meteo commercial/promotional licence unresolved               | No provider adapter, no network call, synthetic fixture labelled as such                            |
| R-7 | Sample data is synthetic, not captured                             | ADR-021 + DemoBadge + `basis` in every payload + a test that fails on an unlabelled synthetic value |
| R-9 | Dev-only `?state=` hook could be mistaken for a real state machine | Guarded by `NODE_ENV`, documented, covered by tests only                                            |
| R-4 | Provider grid size unverified                                      | Resolution is a phrase; a kilometre string is a validation error                                    |

---

## 10. Approval checklist

- [ ] Section order and density on Today read as the intended product, not a demo.
- [ ] The "Sample data" labelling is unambiguous in the hero and the chart.
- [ ] The deterministic briefing is clearly _not_ presented as AI.
- [ ] Hand-drawn SVG chart accepted for this phase (Recharts still deferred, ADR-023).
- [ ] `?state=` development hook accepted as a testing seam.
- [ ] Ready to start Phase 2.2 (services beyond the fixture, then the AI phase in its own approval).
