# Phase 2.2 Report — Fixture-only provider port + dynamic freshness

**Date:** 2026-11-24
**Scope authorised:** provider abstraction, five freshness states computed at serve time, expired/unavailable
surfaces, developer scenarios, tests and docs. No redesign, no new dependency, no live provider, no Gemini.
**Verdict:** **READY WITH CONDITIONS** — see §11.

---

## 1. What changed, and why now

Phase 2.1 shipped a single synthetic sample with no age on screen. The sample is dated 08:00Z on 20 Nov; a
screen that shows it without saying "1 h old" is one cache away from claiming to be current forever. Phase 2.2
adds the missing layer: an observation is fetched through a port, and its **freshness is derived per request**
from an explicit, versioned policy.

```
provider (fixture) ──► ProviderObservation ──► snapshot (+ clock) ──► TodayView ──► page / API
      no freshness field                     assessFreshness()        union      same service
```

The page and `GET /api/air-quality` both call `getTodayResult()`. Neither computes freshness, and the provider
cannot return one.

---

## 2. Provider abstraction

| File                                   | Role                                                                                                                                                           |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/services/air-quality/provider.ts` | The port: `AirQualityProvider.fetchObservation({area, now})` → `ProviderSuccess \| ProviderFailure`; `networkAccess: false`; `clockMode: "scenario" \| "real"` |
| `fixture-provider.ts`                  | Env-selected implementation; reads the validated fixture, refuses other areas, never rewrites timestamps                                                       |
| `unavailable-provider.ts`              | Development-only failing provider, used to render the unavailable state honestly                                                                               |
| `provider-registry.ts`                 | `env + scenario → implementation`; throws `ProviderSelectionError` for anything unapproved or for the dev provider under `NODE_ENV=production`                 |
| `snapshot.ts`                          | The application service: provider result + effective time → `AirQualitySnapshot` with `freshness` and `clock`                                                  |
| `scenarios.ts`                         | Pure `?scenario=` offsets (fresh 0, ageing +2 h, stale +7 h, expired +30 h)                                                                                    |

**Deliberately absent:** a DI container, a plugin loader, a network adapter, a live API key. Selecting a
provider is one `if` chain that fails loudly; `AIR_QUALITY_PROVIDER` is still validated at boot to `demo` (O-4).

---

## 3. The freshness policy (ADR-025)

| State         | Age                   | Source                                                                       |
| ------------- | --------------------- | ---------------------------------------------------------------------------- |
| `fresh`       | `< 2 h`               | `docs/TESTING.md:45`                                                         |
| `aging`       | `2 h – < 6 h`         | `docs/TESTING.md:45`                                                         |
| `stale`       | `6 h – < 24 h`        | `docs/TESTING.md:45` (upper bound **new**)                                   |
| `expired`     | `≥ 24 h`              | **proposed here** — the documents define no expiry                           |
| `unavailable` | no usable observation | future > 5 min skew, unparseable timestamp, no observation, provider failure |

Half-open intervals: exactly 2 h is `aging`, exactly 6 h is `stale`, exactly 24 h is `expired` — "2 h old"
must never read as fresh. Rationale for 24 h: the forecast horizon is 18–24 h, so a sample older than the whole
forecast window cannot describe "now" by any reading. The policy is versioned (`2026-11-24.1`) and the version
travels in every assessment.

`assessFreshness({ observedAt, effectiveAt, basis })` is pure: no `Date.now()`, no React, no Next. A future
timestamp inside the skew tolerance is treated as age 0; beyond it the result is `unavailable` with
`reason: "future_timestamp"` — not a negative age and not a clamped "fresh".

---

## 4. The cache test (the brief's mandatory acceptance case)

`tests/unit/snapshot-service.test.ts`:

```
t0 = observedAt + 1 h  → fresh   ┐ observation.observedAt identical
t1 = observedAt + 8 h  → stale   ┘ observation.retrievedAt identical, value 62 both times
```

The provider is called once per request (asserted: 3 calls for 3 projections), and there is no cache to
invalidate. At the HTTP level `tests/e2e/freshness.spec.ts` proves the same thing by asking for the same
observation under two scenarios: identical `observedAt` and value, different `meta.freshness.state`.

`Cache-Control: no-store` on every response is therefore a **correctness** requirement: a cached body carries
a cached freshness label, and that label is false as soon as the clock moves.

---

## 5. API behaviour

| State                 | Status | Body                                                                                                                                                           |
| --------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| fresh / aging / stale | 200    | value + band + `meta.freshness` (+ forecast with `window=24h`)                                                                                                 |
| expired               | 200    | `concentration.state: "absent"`, `band: null`, `forecast: []`, `usableForCurrentGuidance: false`, `data.recordedSample` labelled `recorded_sample_not_current` |
| unavailable           | 503    | `application/problem+json`, `code: "AIR_QUALITY_UNAVAILABLE"`, typed `reason`, **no value anywhere**                                                           |

`meta.clock` states where "now" came from (`scenario` for the fixture, `real` for a live provider), and
`meta.freshness.basis` repeats it so a client cannot misread the payload.

Expired is a 200, not an error: the request succeeded, the sample is real, it is simply not current. The body
says so in three places (absent concentration, null band, empty forecast) and in the label.

---

## 6. Screen states

| State       | Hero                                                                                                                                | Rest of the dashboard                                                        |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| fresh       | chip "Fresh · 1 h old" + value + band                                                                                               | chart, plan, briefing, quick nav                                             |
| aging       | chip + a "2–6 hours old" notice                                                                                                     | same                                                                         |
| stale       | chip + a "more than 6 hours old" notice; the value stays visible (docs/UX_FLOWS.md F9)                                              | same                                                                         |
| expired     | chip "Expired · 31 h old", "No current air-quality value", the reason, and 62 µg/m³ in a dashed "Recorded sample (not current)" box | **no chart, no plan, no briefing** (the type has no such fields) + quick nav |
| unavailable | `TodayUnavailable`: title, provider-failure body, typed reason, provider label                                                      | none (no data to show)                                                       |

Every state keeps the **Sample data** badge, the fixture id, licence, limitation codes and the "Guidance only,
not medical advice" line. A `ScenarioNote` states the scenario clock in one sentence ("Age is measured against
that scenario, not today"), so a fixture is never mistaken for today's reading.

No new colour: the chip reuses `--forest-50/100/700` (fresh), `--bg-sunken` + hairline/strong borders
(ageing/stale), and `--surface-danger` + `--clay-*` (expired) — the existing danger role.

---

## 7. Developer scenarios

`/?state=fresh|aging|stale|expired|unavailable` and `/api/air-quality?scenario=…`.

They move **only the clock**, or swap in the failing provider. The fixture, its timestamps and its value are
untouched, so a scenario cannot fabricate an observation. Both parameters are resolved behind
`NODE_ENV !== "production"`; in production they are unknown keys and receive `400 INVALID_INPUT`.

---

## 8. Files

**New (10):** `src/domain/freshness.ts` · `src/services/air-quality/{provider,fixture-provider,provider-registry,snapshot,scenarios,unavailable-provider}.ts` · `tests/unit/{freshness,snapshot-service}.test.ts` · `tests/e2e/freshness.spec.ts` · this report.
**Changed (12):** `src/domain/today.ts` (union) · `src/domain/evidence.ts` (+4 absence reasons) ·
`src/services/today.ts` · `src/services/air-quality/fixture-source.ts` (unchanged loader, now behind the port) ·
`app/api/air-quality/route.ts` · `app/(app)/page.tsx` · `src/features/today/{air-quality-hero,freshness-badge,scenario-note,evidence-disclosure,today-dashboard,today-states,today-masthead}.tsx` ·
`src/components/ds/absence-note.tsx` · `messages/{en,hi}.json` · `tests/unit/today-view.test.ts`.
**Docs changed (7):** `API.md` · `ARCHITECTURE.md` · `TESTING.md` · `CHALLENGE_ALIGNMENT.md` ·
`ARCHITECTURE_DECISIONS.md` (ADR-025) · `PROGRESS.md` · this file.

---

## 9. Verification (executed)

| Gate     | Command                                                     | Result                                                                |
| -------- | ----------------------------------------------------------- | --------------------------------------------------------------------- |
| Format   | `npx prettier --check .`                                    | clean                                                                 |
| Lint     | `npx eslint .`                                              | 0 problems                                                            |
| Types    | `npx tsc --noEmit`                                          | clean (`exactOptionalPropertyTypes`)                                  |
| Unit     | `npx vitest run`                                            | **131 passed / 12 files**                                             |
| Coverage | `npx vitest run --coverage`                                 | **96.1 / 85.1 / 98.3 / 97.4 %** (thresholds unchanged)                |
| Build    | `npx next build`                                            | success, 12 routes                                                    |
| E2E      | `npx playwright test --workers=1 --timeout=120000`          | **250 passed** at 360/390/768/1366/1440 (75 new across five projects) |
| a11y     | axe inside `today.spec.ts`/`shell.spec.ts` + freshness hero | 0 serious / 0 critical                                                |
| Manual   | five scenarios via curl + screenshots at 390/1440, EN + HI  | verified                                                              |

Unit tests added: 41 (domain boundary 20, service/selection 21).
E2E tests added: 15 specs × 5 viewport projects = 75 runs (API states, parity, 503, no cached label, strict
validation, plus screen states, evidence panel, Hindi and 390 px layout).

**One flake, recorded:** an intermediate full run failed the pre-existing keyboard evidence-panel test on
`tablet-768` right after a rebuild; it passed standalone (1.3 s) and on the final full run. Cold-hydration
race in an unchanged test, not a freshness regression.

---

## 10. Defects found by looking and fixed

1. `provider.live: false` in the API body failed the existing honesty assertion `/\\blive\\b/`. Renamed the
   field to `isLive`; the assertion was correct and stayed.
2. `assessFreshness` threw `RangeError` on an invalid effective time (it called `toISOString()` on an invalid
   date). It now reports `effectiveAt: ""` — no invented epoch.
3. The unavailable copy still said "No air-quality source is configured" while a source _was_ configured and
   failing. Split into a provider-failure sentence; the config sentence remains for the no-source case.
4. The scenario note repeated the whole policy sentence and left "24 h." orphaned on a 390 px phone. The
   policy moved into the evidence panel; the note is one sentence.
5. The first API read contained the word "live" three times (`provider.live`, `clockMode`) — removed the field
   name, kept the meaning. A sample must not carry the word at all.
6. The unavailable panel dropped the "Sample data" badge, because the failing provider has no observation to
   read a basis from. Added `AirQualityProvider.dataBasis` (declared by the provider, not inferred from an
   observation) so the badge survives a failure — a demo provider that fails is still demo data.

---

## 11. Verdict and approval checklist

**READY WITH CONDITIONS.** The engineering is complete and verified; three items need the owner.

- [ ] **The 24 h expiry (ADR-025).** The documents defined fresh/ageing/stale but not when a sample stops
      being usable. 24 h is proposed; it is a product-policy number, not a technical one. Changing it is a
      one-line edit in `FRESHNESS_POLICY` plus a version bump.
- [ ] **`Cache-Control: no-store` as the standing rule.** It replaces the Phase 0 `s-maxage=900` plan for as
      long as a derived freshness state is in the payload. A live provider will not change this.
- [ ] **Scenario clock for the demo.** The fixture declares the moment it depicts (20 Nov, 09:00Z), so the
      sample stays `fresh` on a page opened in December — labelled with `basis: "scenario"` and a sentence in
      the hero. The alternative (evaluating the fixture against the wall clock) makes the demo permanently
      `expired`, which is honest but unusable. This is a presentation decision worth a yes/no.

**Risks**

| #    | Risk                                                                        | Mitigation                                                                                                                           |
| ---- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| R-13 | A future provider could return stale data faster than the thresholds assume | `clockMode` + `observedAt` are mandatory on the port; freshness is derived, not trusted                                              |
| R-14 | `expired` hides the whole dashboard section                                 | The type removes the fields; the evidence panel still shows the recorded sample and the reason                                       |
| R-15 | The scenario clock could be mistaken for "today"                            | `meta.clock.basis`, the masthead dev chip, and the one-sentence scenario note; the fixture's own date is shown in the evidence panel |
