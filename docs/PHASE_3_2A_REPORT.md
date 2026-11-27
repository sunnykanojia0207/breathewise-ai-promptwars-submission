# Phase 3 · Slice 3.2-a — Journey contracts and domain

> **SUPERSEDED IN PART (2026-11-24, twice).** After owner review this report's §1 table, the anchor rule, the
> `totalEnteredCostInr` field, the per-mode exposure shape and the test/coverage numbers were corrected.
> **Read `docs/PHASE_3_2A_CORRECTIONS.md` first.** What remains accurate here: the seven-mode vocabulary, the
> flat emissions refusal, user-only cost, the absence reasons (plus one added), and the "nothing is combined"
> output rule. In short: bands now come from the CPCB **PM2.5 concentration** rows (not NAQI index cut-offs),
> `startHour` became `departureAt`, exposure is emitted once for the journey, and the summed fare was removed.
> A **second owner round** then added the 90-minute anchor limit with the `forecast_gap` absence, a display-only
> meter ceiling with an accessible cap note, one shared basis constant with `band.ordinal` replacing
> `band.index`, and the CPCB 24-hour vs three-hourly disclosure with its own limitation code.
> `docs/PHASE_3_2A_CORRECTIONS.md` round 2 is the current record; the §4 and §6 numbers below are historical.

**Date:** 2026-11-24
**Status:** built and verified, **stopped for owner review before Slice 3.2-b** (service, route, screen).
**Scope:** `src/contracts/journey.ts`, `src/domain/journey.ts`, four unit files, docs. No UI, no route, no
dependency, no AI call, no provider call, no storage key, no commit/push/tag/deploy.

---

## 1. What this slice decides

| Question                               | Answer in this build                                                                                                                               |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Which modes?                           | Seven, canonical and closed: `walk`, `cycle`, `two-wheeler`, `bus`, `train`, `metro`, `car` (OD-3.4).                                              |
| Does a household answer create a mode? | No. `PRESELECTED_MODE` is an explicit 1:1 table over the five `TRAVEL` answers; `train` stays the local train and is never read as `metro`.        |
| How is exposure calculated?            | The CPCB band of **one published 3-hourly forecast anchor** — the nearest to the chosen start hour — plus the journey's minutes. No interpolation. |
| Is exposure per mode?                  | No. `scope: "journey"`; every mode carries the same value, because the forecast is regional.                                                       |
| Are emissions compared?                | No. All seven modes return `unavailable` / `no_verified_factor`. No class, no kg, no inferred zero for walking or cycling.                         |
| Where does cost come from?             | The reader, and only the reader. `not-modelled` by default; INR; 0–10,000; exact value preserved; nothing inferred from distance.                  |
| Is there a score or a winner?          | Not in the contract, not in the domain, not in the payload. Both schemas are `.strict()`.                                                          |

**Two owner amendments to the Phase 3 plan are implemented here, not in a later slice:**

1. The plan specified `emissionClass` with four cited classes (no-tailpipe, shared-transport,
   tailpipe-at-kerb). The owner's 3.2-a instruction removes even that: a class is still a comparison, and the
   factor behind it is unapproved. The engine exposes `emissionAvailability` instead, and returns the same
   refusal for every mode.
2. The plan's draft input took a departure time; this slice takes `startHour` (0–23). Everything time-related is
   therefore a property of the anchor rule (ADR-029) and not of a timestamp the client cannot verify.

---

## 2. Files

### New

| File                                   | Lines | Contents                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| -------------------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/contracts/journey.ts`             | 297   | `JOURNEY_MODES` (7), `JOURNEY_DIMENSIONS` (3), `PRESELECTED_MODE`, `EXPOSURE_ABSENCE_REASONS` (4), `EMISSIONS_ABSENCE_REASON`, `COST_STATES`, `JOURNEY_LIMITATION_CODES` (4), bounds (`DISTANCE_MIN_KM` 0.1, `DISTANCE_MAX_KM` 100, `DURATION_MAX_MINUTES` 720, `FARE_MIN_INR` 0, `FARE_MAX_INR` 10000, `MODES_MIN` 2, `MODES_MAX` 4), `ANCHOR_SELECTION_RULE`, `journeyCompareInputSchema`, `journeyForecastSchema`, `exposureOpportunitySchema`, `emissionsAvailabilitySchema`, `userCostSchema`, `modeComparisonSchema`, `pairwiseComparisonSchema`, `journeyCompareOutputSchema` |
| `src/domain/journey.ts`                | 326   | `indiaHourOfDay`, `nearestAnchor`, `exposureOpportunity`, `emissionAvailability`, `sumUserCost`, `pairwiseComparisons`, `compareJourneys`, `preselectedMode`, `journeyModes`, `EXPOSURE_FORMULA`, `COMPARISON_FORMULA`                                                                                                                                                                                                                                                                                                                                                               |
| `tests/unit/journey-exposure.test.ts`  | 293   | 33 cases (19 `it` blocks, several parameterised): wall clock, anchor selection and both tie-breaks, every CPCB boundary, duration arithmetic, four absences, no interpolation, no dose vocabulary, start-hour rejection                                                                                                                                                                                                                                                                                                                                                              |
| `tests/unit/journey-emissions.test.ts` | 146   | 15 cases (9 `it` blocks, one per mode): all seven modes, no digit in the value, no class/ranking wording, same answer for every mode, the refusal inside a comparison                                                                                                                                                                                                                                                                                                                                                                                                                |
| `tests/unit/journey-compare.test.ts`   | 335   | 31 cases (27 `it` blocks): three dimensions, no score/winner, journey-level exposure, cost absent/retained/rejected, pairwise rules, 2–4 modes, bounds, determinism, absence, household preselect                                                                                                                                                                                                                                                                                                                                                                                    |
| `tests/unit/journey-contract.test.ts`  | 386   | 20 cases (20 `it` blocks, one parameterised): vocabulary, input bounds, fares, forecast shape, output strictness, field-name scan                                                                                                                                                                                                                                                                                                                                                                                                                                                    |

### Changed (documentation only)

| File                                 | Change                                                                                                                                                                            |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/ARCHITECTURE_DECISIONS.md`     | **New ADR-029** — nearest anchor, no interpolation, journey-scoped exposure, flat emissions refusal, user-only cost, one mode vocabulary, nothing combined                        |
| `docs/ARCHITECTURE.md`               | New "As built at Phase 3.2-a (journeys)" block; the stale "`/indoors` is still a placeholder" line corrected                                                                      |
| `docs/API.md`                        | `POST /api/journey/compare` design clarified: canonical modes, `startHour`, `exposureScope`, flat emissions, user-only cost, no score field, route still not built                |
| `docs/DATA_SOURCES_AND_LICENSING.md` | **New §8** — what each of the three dimensions is built from, and what is deliberately absent; the missing India-specific factor recorded as the reason emissions are unavailable |
| `docs/TESTING.md`                    | Four new rows; coverage block updated to 3.2-a; `journeys.spec.ts` marked as planned for 3.2-b rather than built                                                                  |
| `docs/PHASE_3_PLAN.md`               | 3.2-a marked DONE with the owner amendments; the emissions acceptance criterion amended; R-38/R-39/R-40 added; next slice is 3.2-b                                                |
| `docs/PROGRESS.md`                   | Session entry with the verification table                                                                                                                                         |

No source file outside these two was modified. `src/domain/air-quality.ts`, `src/domain/freshness.ts`,
`src/domain/evidence.ts` and the fixture are used exactly as they were.

---

## 3. The rules, in the words the code uses

### Exposure

```
Exposure opportunity = the CPCB band of the nearest regional forecast anchor (3-hourly)
at the chosen start hour, carried for the stated journey minutes.
It is a time-in-band description, not an inhaled dose, an intake or a personal risk.
Anchor rule: the forecast point nearest the chosen start hour, in Asia/Kolkata wall-clock
time; an exact tie goes to the earlier hour of the day, and a repeated hour goes to the
earlier timestamp.
```

- **Distance metric:** circular over the 24-hour clock (`min(|Δ|, 24 − |Δ|)`), so 00:00 is one hour from 23:00.
- **Ties:** earlier hour of the day wins; if the same hour repeats across days, the earlier timestamp wins. Both
  branches are tested in both provider orders.
- **No interpolation:** a 15:00 start between a 14:00 point (40) and a 17:00 point (100) returns 40, never 60.
- **Absences, in precedence order:** `insufficient_input` (no duration) → `source_unavailable` (null snapshot
  or `freshness: "unavailable"`) → `observation_expired` → `no_observation` (empty series). `stale` is still
  used: it is a freshness warning, not a reason to hide the band.

### Emissions

```
{ state: "unavailable", reason: "no_verified_factor", limitationCodes: ["no_emissions_factor"] }
```

Identical for all seven modes. The serialised value contains no digit, so there is no implied `0` for walking
or cycling, and the key set is exactly `state`/`reason`/`limitationCodes`.

### Cost

```
{ state: "not-modelled", currency: "INR" }                       // the default
{ state: "provided", currency: "INR", amountInr: 12.5 }          // exactly as typed
```

`totalEnteredCostInr` is `null` when nothing was entered — never `0`. The total is rounded to two decimals; the
entered fares are not.

### Pairwise

```
{ a, b, exposure: { state: "not-comparable", reason: "regional_not_route" },
        emissions: { state: "unavailable", … },
        cost: comparable only when both fares exist }
```

There is no `winner`, no `rank`, no `better` field anywhere, by schema.

---

## 4. Verification (actual output, this session)

| Command                                       | Result                                                                                                                                                                                              |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npx prettier --check .`                      | `All matched files use Prettier code style!`                                                                                                                                                        |
| `npx eslint .`                                | 0 errors, 0 warnings                                                                                                                                                                                |
| `npx tsc --noEmit`                            | clean                                                                                                                                                                                               |
| `npx vitest run tests/unit/journey-*.test.ts` | **93 passed** (33 exposure, 15 emissions, 31 compare, 20 contract — several parameterised blocks expand on the way in, so the middle runs report 90)                                                |
| `npx vitest run`                              | **448 passed / 27 files** (was 355 / 23)                                                                                                                                                            |
| `npx vitest run --coverage`                   | **96.24 % stmts / 91.89 % branches / 97.41 % funcs / 97.51 % lines** — thresholds unchanged (85 / 75 / 80 / 85); `domain/journey.ts` **100 % lines / 97.43 % branches**; `domain/evidence.ts` 100 % |
| Route/UI/build                                | unchanged: no route added, no page touched, `next build` not required by this slice and not run                                                                                                     |
| Dependencies                                  | 11 runtime / 19 dev, unchanged; no `@google/genai`                                                                                                                                                  |
| Git                                           | 0 commits, no push/tag/deploy                                                                                                                                                                       |

**Dev server:** not started by this slice (the previous session stopped it on request). Nothing in this slice
needs it — the engine is pure and the tests run in Vitest.

---

## 5. Honesty checks specific to this slice

- **No dose, no intake, no risk.** Nothing multiplies concentration by minutes. The exposure payload was
  serialised in a test and asserted to contain none of `dose`, `inhale`, `intake`, `risk`, `health`; the only
  place those words appear is the formula sentence that refuses them.
- **No route claim.** The value is `scope: "journey"` and identical for every mode; `regional_not_route` travels
  with every result and on every pairwise record as `not-comparable`.
- **No interpolation.** Asserted by value, not by comment: the anchor returns a published point.
- **No emissions number.** A test asserts the emissions object has no digit at all, and that the whole payload
  contains no `kg`, `co₂`, `carbon`, `saving`, `offset`, `tailpipe` or class vocabulary.
- **No inferred fare.** A mode without an entered fare is `not-modelled` even when a sibling mode has one; the
  total is the sum of typed fares only.
- **No ranking.** Field names in the payload were walked recursively; none is `score`, `rating`, `winner`,
  `best`, `rank`, `recommended`, `class` or `composite`.
- **Bad input is rejected, not clamped.** Negative fares, `NaN`, `Infinity`, 101 km, 721 minutes, 24 o'clock,
  1 mode, 5 modes, duplicates, unknown modes and unknown keys all throw.

---

## 6. Unresolved assumptions (owner review) — superseded by correction round 2

**Current assumptions:** see `docs/PHASE_3_2A_CORRECTIONS.md` → "Round 2 assumptions". The list below is kept
for the record of what the first build got wrong or left open.

1. ~~**`startHour` has no date.**~~ **Wrong and removed.** `departureAt` carries an explicit offset and anchors
   in absolute time. The original text follows for the record: the engine anchored on the hour of the day only. This is deliberate (a date would
   let a caller ask for a day the forecast does not cover), but it means the nearest anchor can come from the
   next or previous forecast day when the clock wraps. The rule is stated and tested; whether 3.2-b should also
   show the anchor's date is a UI decision, not an engine one.
2. **Exposure is journey-level.** Therefore the three-column ledger will show the same exposure value for every
   mode. That is the honest reading of a regional forecast, but it is a visible product decision: the exposure
   column compares nothing across modes. If the owner prefers, 3.2-b can render exposure once for the journey
   and per-mode columns only for emissions and cost — a presentation change that this contract already allows.
3. **`minutes` is a single journey duration.** The engine does not accept a per-mode duration, because that
   would require per-mode route data the project does not have. A future slice could add per-mode durations as
   _user-provided_ facts, but not as inferred ones.
4. **Fare bound of 10,000 INR per mode** is a sanity bound chosen here, not a documented figure. It is
   documented as a bound, not as a fact about fares.
5. **`preselectedMode` is a total 1:1 table.** If a future mode (`cycle`, `metro`) ever needs a household
   preference, `TRAVEL` must be extended deliberately — the table will fail to compile until it is, which is the
   intended behaviour.
