# Phase 3.2-a — Corrections (owner review round 1)

**Date:** 2026-11-24
**Status:** corrections A–F complete and verified. **Stopped for owner review before Slice 3.2-b.**
**Supersedes:** the implementation numbers and part of the semantics in `docs/PHASE_3_2A_REPORT.md`
(that report is kept as the record of the first build; where the two disagree, this file wins).

---

## A. P0 — PM2.5 concentration classification (audit result and fix)

### What the audit found

The chain was:

`data/fixtures/mumbai-synthetic.json` → `pollutant: "pm2_5"`, `unit: "µg/m³"`, `concentration: 62`,
`bandBasis: "CPCB NAQI sub-index"` → `classifyBand(value)` with `BAND_THRESHOLDS = [50, 100, 200, 300, 400]`
→ Today view `band`, forecast chart labels, plan-timeline band labels, `/api/air-quality` `band`, journey
exposure.

**The values are PM2.5 concentrations, not an AQI index.** The threshold table applied to them was the NAQI
sub-index cut-off table (0–50, 51–100, …). That is the category error: 62 µg/m³ is **Moderate** in the CPCB
PM2.5 concentration row (61–90), but the index cut-offs made it **Satisfactory**. Nothing in the data was
wrong; the classification of the data was.

### What changed

| Before                                                               | After                                                                                                                                                      |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `classifyBand(index)` + `BANDS` + `BAND_THRESHOLDS` (index cut-offs) | `classifyConcentration(pollutant, value)` + `PM25_BANDS` (CPCB PM2.5 concentration rows)                                                                   |
| `bandBasis: "CPCB NAQI sub-index"` in fixture contract + data        | `bandBasis: "CPCB PM2.5 concentration category"`                                                                                                           |
| API `band.basis: "CPCB NAQI sub-index"`                              | API `band.basis: "CPCB PM2.5 concentration category"`                                                                                                      |
| `ledgerPercent = min(value, 500) / 5` (index scale)                  | `bandMeterPercent(pollutant, value)` — marker placed inside the band it is labelled with                                                                   |
| Today view without a pollutant                                       | `pollutant` + `bandBasis` on `TodayIdentity`, used by the hero, chart, timeline and API                                                                    |
| `today.hero.ledger` "Position on the 0–500 index"                    | "Position on the PM2.5 category scale"                                                                                                                     |
| `today.hero.ledgerCaption` "official CPCB sub-index ranges"          | "official CPCB PM2.5 concentration ranges"                                                                                                                 |
| `today.hero.ledger` "Position on the 0–500 index" (EN/HI)            | **Key removed** — it described a scale that no longer exists and was no longer referenced by any component. Locale parity stays exact at **415 keys each** |

The index table was **deleted**, not deprecated, so no caller can keep classifying a concentration with
index cut-offs. `classifyConcentration` throws for a pollutant without a cited row (`no2`, `pm10`, …) rather
than borrowing the PM2.5 table — a band for a pollutant with no cited row would be invented data.

### Every consumer, audited

| Consumer                                                 | Classification call                                          | Result                                                                       |
| -------------------------------------------------------- | ------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| `src/domain/today.ts` (hero value, briefing)             | `classifyConcentration(fixture.pollutant, fixture.value)`    | 62 → band 3 Moderate                                                         |
| `src/features/today/forecast-chart.tsx` (points + table) | `classifyConcentration(view.pollutant, point.value)`         | 58 → Satisfactory, 64/66/71 → Moderate, 54 → Satisfactory, 47 → Satisfactory |
| `src/features/today/plan-timeline.tsx`                   | `classifyConcentration(view.pollutant, item.evidence.value)` | same mapping as the chart                                                    |
| `app/api/air-quality/route.ts`                           | `classifyConcentration(view.pollutant, …)`                   | `band.index/nameKey/basis` corrected                                         |
| `src/domain/journey.ts`                                  | `classifyConcentration(forecast.pollutant, anchor.value)`    | 62 → band 3 Moderate                                                         |
| `src/domain/forecast.ts`, `src/domain/plan.ts`           | no classification (geometry and windows only)                | unaffected                                                                   |

Because all six go through one function with the pollutant passed explicitly, **the same value cannot receive
two different bands on two screens**, and `today-view.test.ts` asserts the journey engine and the Today view
classify every fixture forecast point identically.

### Boundary values and the fractional rule

| µg/m³       | Category     |     | µg/m³ | Category  |
| ----------- | ------------ | --- | ----- | --------- |
| 0           | Good         |     | 91    | Poor      |
| 30          | Good         |     | 120   | Poor      |
| 30.1 / 30.5 | Satisfactory |     | 121   | Very Poor |
| 31          | Satisfactory |     | 250   | Very Poor |
| 60          | Satisfactory |     | 250.5 | Severe    |
| 60.5        | Moderate     |     | 251   | Severe    |
| 61          | Moderate     |     | 1000  | Severe    |
| 90          | Moderate     |     |       |           |

**Documented fractional rule:** the published ranges are inclusive integers, and a value above a published
upper bound belongs to the next band _even by a fraction_. A concentration has no published category between
two rows, so a fraction is never rounded to the friendlier side; the scale stays monotone. Enforced by
`tests/unit/air-quality.test.ts` and repeated for the journey engine.

### Which existing demo screenshots changed

Screenshots in `.cache/screenshots/` and `.cache/indoors/` are uncommitted artefacts. Those showing Today
values now render a different label:

| Screenshot                                                              | Change                                                                                                                                       |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `full-today-1440x900.png`, `full-today-390x844.png`, `hi-today-390.png` | Hero band **Satisfactory → Moderate**; ledger marker moves from 12.4 % to 33.9 % of the track; caption now says "PM2.5 concentration ranges" |
| `state-stale-1440.png`, `state-stale-hi-1440.png`, `chart-stale.png`    | Forecast point labels and table bands change for 47/64/66/71 µg/m³ as listed above                                                           |
| `state-expired-*`                                                       | Unchanged (no current value, so no band)                                                                                                     |
| `.cache/indoors/*`                                                      | Unchanged — the indoors screen shows no concentration                                                                                        |

Replacement evidence captured this session: `.cache/band/today-band-desktop.png` and
`.cache/band/today-band-mobile.png`, inspected visually — "62 µg/m³ · Moderate", marker in the third of six
segments, no "AQI"/"index" wording anywhere in the card.

---

## B. P0 — Anchor selection is now instant-based

`startHour` (0–23) is gone. The input carries **`departureAt`**, an ISO 8601 date-time with an explicit offset
(`Z` or `±HH:MM`); a date-only or local-time string is rejected.

| Rule                                   | Implementation                                                                                                                    |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Absolute difference, never hour-of-day | `nearestAnchor` compares `Date.parse` instants                                                                                    |
| No circular wrapping                   | 23:30 and 00:30 on the next day are 2 h apart, not 22 h (test)                                                                    |
| No previous/next-date matching         | selection only considers published points; coverage is checked first                                                              |
| Coverage validation                    | `forecastCoverage` (first/last published instant) + `isWithinCoverage`, both edges inclusive                                      |
| Out-of-range departure                 | typed absence `outside_forecast_coverage` — never a nearest guess at the edge                                                     |
| Deterministic tie-breaking             | exact tie → earlier timestamp (tested in both point orders); a repeated local clock hour is resolved by timestamp, not wall clock |
| Original anchor preserved              | `anchor.at` is the point's own string, unchanged, beside `localDate`, `localTime` (Asia/Kolkata) and `minutesFromDeparture`       |
| Three-hourly limitation                | `three_hourly_forecast` on every result                                                                                           |
| No interpolation                       | 13:10Z returns the published 58 µg/m³, not the ~61.6 a linear interpolation would produce                                         |

`ANCHOR_SELECTION_RULE` quotes the corrected rule and contains no hour-of-day clause; a test asserts both the
presence of the new clauses and the absence of the old one. The UI will render the anchor's India-local date
and time from `localDate`/`localTime` in 3.2-b.

---

## C. P1 — Exposure stays journey-level

- `output.exposure` is emitted **once**; per-mode rows carry only `emissions` and `cost`, so the same value
  cannot appear three times and read as three measurements.
- `exposureScope: "journey"` remains, and pairwise exposure remains `not-comparable` /
  `regional_not_route`.
- One user-provided duration: `minutes` + `durationSource: "user-provided"`, plus the limitation code
  **`mode_duration_unavailable`** stating that mode-specific durations do not exist.
- No mode-specific dose, exposure or health claim; the no-dose test still strips the formula and scans the rest.
- The eventual UI shape is a shared regional exposure panel separate from the per-mode fare entries; the
  contract now makes that the only representable shape.

---

## D. P1 — The aggregate fare sum is removed

- `totalEnteredCostInr` deleted from `journeyCompareOutputSchema`.
- `sumUserCost()` deleted from the domain (and `CostSummary` with it).
- Kept: each mode's exact entered INR fare, `not-modelled` when absent, and the pairwise difference only where
  both fares exist.
- The ₹10,000 per-mode maximum stays as a **typo guard**, and is documented as _not_ a typical-fare claim.
- A test asserts the payload has no `total`-ish key and that the only rupee figures are entered fares and
  pairwise differences — summing alternatives is unrepresentable, not merely unused.

---

## E. Approved decisions left untouched

Seven canonical modes · all emissions unavailable · no score/winner/ranking/composite · cost user-entered only ·
no server-side household data · no AI or provider call · no dependency, route, storage key or commit.

---

## F. Verification (actual output, this session)

| Command                                                                                                    | Result                                                                                                                                                                                                                     |
| ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npx prettier --check .`                                                                                   | `All matched files use Prettier code style!`                                                                                                                                                                               |
| `npx eslint .`                                                                                             | 0 errors, 0 warnings                                                                                                                                                                                                       |
| `npx tsc --noEmit`                                                                                         | clean                                                                                                                                                                                                                      |
| `npx vitest run tests/unit/journey-*.test.ts tests/unit/air-quality.test.ts tests/unit/today-view.test.ts` | **130 passed** (36 exposure / 13 emissions / 22 compare / 24 contract / 24 air-quality / 11 today-view)                                                                                                                    |
| `npx vitest run`                                                                                           | **459 passed / 27 files**                                                                                                                                                                                                  |
| `npx vitest run --coverage`                                                                                | **96.23 % stmts / 91.32 % branches / 97.46 % funcs / 97.61 % lines** — thresholds unchanged (85 / 75 / 80 / 85); `domain/journey.ts` 100 % lines / 92.15 % branches; `domain/air-quality.ts` 100 % lines / 87.5 % branches |
| `npx next build`                                                                                           | success, **12 routes**, `/journeys` and `/indoors` dynamic                                                                                                                                                                 |
| E2E `today.spec.ts` + `freshness.spec.ts`                                                                  | **155 passed** (5 viewports)                                                                                                                                                                                               |
| E2E `indoors.spec.ts` + `household.spec.ts`                                                                | **185 passed** (5 viewports)                                                                                                                                                                                               |
| Dependencies                                                                                               | 11 runtime / 19 dev, unchanged; no `@google/genai`                                                                                                                                                                         |
| Git                                                                                                        | 0 commits, no push/tag/deploy                                                                                                                                                                                              |

**Dev server:** running on `http://localhost:3201`; `/`, `/indoors`, `/journeys` return 200 and
`/api/air-quality` returns `band: { index: 3, nameKey: "moderate", basis: "CPCB PM2.5 concentration category" }`.

### Test-file changes

| File                                   | Cases | Change                                                                                                                                                                                                              |
| -------------------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/unit/air-quality.test.ts`       | 24    | Rewritten for PM2.5 concentration categories, the fractional rule, the unsupported-pollutant refusal and the meter position                                                                                         |
| `tests/unit/journey-exposure.test.ts`  | 36    | Rewritten for instant-based anchors, coverage, India-local rendering, PM2.5 boundaries, absence order                                                                                                               |
| `tests/unit/journey-emissions.test.ts` | 13    | Adjusted to the exposure-outside-rows shape; all refusal assertions kept                                                                                                                                            |
| `tests/unit/journey-compare.test.ts`   | 22    | Rewritten for the shared exposure, no summed fare, coverage absence, new input                                                                                                                                      |
| `tests/unit/journey-contract.test.ts`  | 24    | Rewritten for `departureAt`, coverage reasons, output strictness and field-name scans                                                                                                                               |
| `tests/unit/today-view.test.ts`        | 11    | Band 2 → 3, "satisfactory" → "moderate", ledger 12.4 → 33.9, plus `pollutant`/`bandBasis` assertions and a cross-surface check that the journey engine and the Today view classify every forecast point identically |
| `tests/e2e/today.spec.ts`              | —     | Band text `Satisfactory` → `Moderate` (EN and HI `मध्यम`), `data-band` 2 → 3, API `basis` string                                                                                                                     |

---

## Unresolved assumptions after the corrections

1. **`departureAt` may carry any offset.** The engine compares instants, so `-08:00` is legitimate; the
   India-local anchor display is always rendered in Asia/Kolkata. A future UI may restrict the picker to IST,
   but the engine should not, because that would reject a valid instant rather than honour it.
2. **Coverage is the published point span, not "now + 24 h".** The fixture spans 15 h; a departure outside it is
   refused rather than estimated. If a later slice stitches two provider days, coverage must be recomputed from
   the merged series, which the engine already does.
3. ~~**`minutesFromDeparture` is unbounded above.**~~ **Resolved in round 2:** bounded 0–90 by
   `MAX_ANCHOR_DISTANCE_MINUTES`.
4. **The 500 µg/m³ meter ceiling** is a display bound for the open-ended Severe band. It is documented as a
   scale bound; if the owner prefers a different ceiling, `METER_CEILING_UG_M3` is the single place to change.
   **Round 2:** the concentration is never clamped, only the marker, and the capped state is exposed.
5. ~~**`bandBasis` is a duplicated literal.**~~ **Resolved in round 2:** one shared contract constant in
   `src/contracts/air-quality.ts`, imported by the fixture contract and the domain.

---

# Round 2 — the owner's final decisions (2026-11-24)

Six decisions arrived after reading the first correction report. They are recorded here in the order the owner
gave them; ADR-029 carries the normative text.

## 1. Departure timestamp (any offset, India-local display, no ambiguity)

- `departureAtSchema` accepts **any valid ISO 8601 date-time with an explicit offset** (`Z`, `+05:30`, `-08:00`)
  and rejects date-only and offset-free local strings. Nothing uses hour-of-day matching.
- New pure helper `indiaDepartureIso(date, time)` → `YYYY-MM-DDTHH:mm:ss+05:30`. India has no daylight saving, so
  the fixed offset is exact; the future 3.2-b picker will emit this, and the engine keeps comparing instants.
- Display stays `Asia/Kolkata` (`DISPLAY_TIME_ZONE`). A test proves the same instant typed as `Z`, `+05:30` and
  `-08:00` renders as the same India-local date and time.
- No picker UI was built in 3.2-a (no route/screen in this slice).

## 2. Coverage and the 90-minute anchor limit

- Coverage = the inclusive span from the first to the last published point (unchanged, now with a before/after
  and both-edge test pinned).
- `MAX_ANCHOR_DISTANCE_MINUTES = 90`: inside coverage the nearest point must be ≤ 90 minutes away; **90 is
  valid, 91 is not**. A sparse series therefore produces the new typed absence **`forecast_gap`** rather than a
  stale-looking anchor.
- `minutesFromDeparture` is bounded 0–90 in the contract.
- `ANCHOR_SELECTION_RULE` now states the 90-minute gap rule and that nothing is interpolated **or extrapolated**.
- Tests: 4-hour sparse series (90 accepted, 91 → `forecast_gap`), single-point series (a departure after it is
  `outside_forecast_coverage`, never extrapolated), plus the existing tie-break and wrapping tests.

## 3. Meter ceiling is display-only

- `METER_CEILING_UG_M3 = 500` stays, documented as a **display endpoint** — never a maximum concentration and
  never a maximum category.
- The concentration is displayed exactly (820 stays 820). Only `bandMeterPercent` clips at 100.
- `meterIsCapped(value)` + `TodayView.meterCapped` expose the clip; `AirLedger` takes `capped` and renders
  `today.hero.meterCapped` ("the marker is capped at the display endpoint (500 µg/m³); the Severe category
  continues beyond the scale. The value above is shown exactly as recorded."), plus `data-meter-capped` for
  tests. The note is real text, so it is available to assistive technology.
- The ledger caption no longer calls the ranges simply "official"; it says the ranges use the cited CPCB
  breakpoints **which are 24-hour averages**.

## 4. One classification basis, and `ordinal` instead of `index`

- New `src/contracts/air-quality.ts`: `CONCENTRATION_BAND_BASIS`, `BAND_AVERAGING_LIMITATION`,
  `BAND_AVERAGING_DISCLOSURE`, `PM25_REFERENCE_AVERAGING`, `FORECAST_AVERAGING`, `BAND_ORDINALS`/`BandOrdinal`.
- `src/contracts/fixture.ts` and `src/domain/air-quality.ts` both import the basis; the string exists once.
- Renamed throughout: `BandDefinition.band` → `.ordinal`; API `band.index` → `band.ordinal`; journey
  `exposure.band` → `bandOrdinal`; `BandMeter`/`AirLedger` props take `ordinal`; tests and docs follow.
  A category position 1–6 is not an AQI index on a 0–500 scale.

## 5. Averaging-period qualification (24-hour CPCB vs three-hourly forecast)

- New limitation code **`cpcb_24h_reference_3h_forecast`** on the fixture, on every API response's concentration
  evidence and on every journey exposure; mapped to EN/HI copy in the evidence panel and plan timeline.
- API `band` gains `indicative: true` and `averaging: { reference: "24-hour", forecast: "three-hourly",
limitationCode }`; journey exposure gains `bandIndicative: true`.
- `AirLedger` renders `BAND_AVERAGING_DISCLOSURE` as visible text (EN + HI): _"Indicative PM2.5 reference band:
  CPCB 24-hour concentration breakpoints applied to a three-hourly regional forecast value. This is not an
  official CPCB AQI value or a 24-hour average."_
- The published thresholds are unchanged. The source's own `interval` remains a separate field, so value period
  and band basis stay distinct. The band is shown because we **can** state the mismatch explicitly; had the
  source's temporal semantics been unknowable, classification would have to be unavailable.

## 6. Verification (actual)

| Command                                            | Result                                                                                                                                                                                                             |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npx prettier --check src app tests messages data` | clean                                                                                                                                                                                                              |
| `npx eslint .`                                     | 0 errors, 0 warnings                                                                                                                                                                                               |
| `npx tsc --noEmit`                                 | clean                                                                                                                                                                                                              |
| `npx vitest run`                                   | **469 passed / 27 files**                                                                                                                                                                                          |
| `npx vitest run --coverage`                        | **96.26 % stmts / 91.40 % branches / 97.50 % funcs / 97.62 % lines** (thresholds 85/75/80/85 unchanged); `domain/journey.ts` 100 % lines / 92.72 % branches; `domain/air-quality.ts` 100 % lines / 87.5 % branches |
| `npx next build`                                   | success, 12 routes                                                                                                                                                                                                 |
| Playwright `today` + `freshness`                   | **155 passed** (5 viewports)                                                                                                                                                                                       |
| Playwright `indoors` + `household` + `shell`       | **255 passed** (5 viewports)                                                                                                                                                                                       |
| Playwright `plan-ledger`                           | **75 passed** (5 viewports)                                                                                                                                                                                        |

Focused journey files: 40 exposure / 13 emissions / 22 compare / 26 contract; `air-quality` 27; `today-view` 12.

**One E2E flake fixed rather than retried:** `freshness.spec.ts` asserted a single `scenario-note` node and a
dev fast-refresh duplicate made it ambiguous. The assertion now filters to visible nodes and expects exactly one.

**Visual evidence.** `.cache/band/today-band-{desktop,mobile}.png`: "62 µg/m³ · Moderate", marker inside the
third of six segments, caption + indicative disclosure both readable, no cap note (62 < 500), no AQI wording.

## Round 2 assumptions (for owner review)

1. **Any offset is accepted at the contract**, while the future picker will offer IST only. The engine must not
   reject a valid instant just because a client rendered it in another zone.
2. **`forecast_gap` is a new absence reason** (six total). If the owner prefers to fold it into
   `outside_forecast_coverage`, that is a one-line mapping — but a gap inside coverage is a different failure
   from a departure outside it, so the reason is kept separate.
3. **The averaging qualification is disclosure, not refusal.** The band is still shown, labelled indicative,
   because the mismatch is known and can be stated. Classification would become unavailable only if the source's
   temporal semantics were unknown, which is not the current case.
4. **No ADR-030 was needed.** These decisions amend ADR-029 rather than introducing a new architectural rule;
   adding a second ADR for one vocabulary would leave two places to read.
