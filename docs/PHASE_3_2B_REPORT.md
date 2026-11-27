# Phase 3.2-b — Journey service, `POST /api/journey/compare`, `/journeys` screen

**Status:** built and verified 2026-11-24, **stopped for owner review** before 3.3.
**Scope:** the deterministic journey comparison service, its API route, and the `/journeys` screen, with
localisation, accessibility, tests and documentation. Slice 3.2-a contracts and domain were treated as
authoritative and reused, not duplicated.

---

## 1. What the slice delivers

A reader can describe one trip — a departure date and time in India, a distance, two to four travel modes, an
optional single duration and optional per-mode fares — and receive:

- **one** journey-level regional air reading at the nearest published forecast point, marked **indicative**,
  with the CPCB 24-hour breakpoint vs three-hourly forecast disclosure in visible text;
- **emissions: "Not modelled"** for every mode, with the reason, and no class, number or ranking;
- **cost: only the fares they typed**, labelled as theirs, with a signed difference per comparable pair and no
  total;
- the limitation codes the API returned, verbatim, and the source/timing of the forecast used.

Nothing on the screen is computed in the browser except the request body.

## 2. Server owns the rules

`app/api/journey/compare/route.ts` → `src/services/journey.ts` → `compareJourneys` (`src/domain/journey.ts`).
The service loads the same fixture snapshot the Today page uses, requires the source to state the measurement
period of its points (`ForecastMetadataError` otherwise), and selects the anchor itself. The client cannot send
a forecast, anchor, band, threshold, freshness label, household profile or identifier — the strict input schema
has no field for any of them (asserted in unit and route tests).

`getJourneyContext` supplies the page with the published window, its freshness and provenance before the first
request, so the form's default departure cannot point at a window the route would refuse.

## 3. Contracts

- `src/contracts/journey.ts` (from 3.2-a) — input/output, seven modes, `bandOrdinal`, `bandIndicative`,
  six absence reasons, `MAX_ANCHOR_DISTANCE_MINUTES = 90`, `ANCHOR_SELECTION_RULE`, limitation codes.
- `src/contracts/journey-view.ts` (**new**) — `JourneyForecastMeta`, `JourneyMeta`, `JourneyContext`,
  `JourneyFailureReason`. It lives in `contracts/` because the route returns this `meta` and the screen renders
  it; the page and the API share one definition and UI code never imports a service for a type.
- `src/domain/freshness.ts` now owns `ClockInfo` (was in the snapshot service), re-exported for existing
  callers, so the contract layer depends on the domain only.
- Limitation codes are a set and are now rejected if duplicated at the schema boundary (see §7).

## 4. API behaviour

| Case                                                                                                                                                                     | Response                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| Valid trip inside coverage                                                                                                                                               | `200 { data, meta }`, `cache-control: no-store`                                                                   |
| `?scenario=expired` (dev)                                                                                                                                                | `200`, exposure `absent` / `observation_expired`, mode rows intact                                                |
| Malformed or unknown fields, offset-less or date-only departure, 1/5/duplicate modes, out-of-range distance/duration/fare, malformed JSON, unknown query key or scenario | `400 INVALID_INPUT` + `issues[]`, no `data`                                                                       |
| Provider unavailable                                                                                                                                                     | `503 JOURNEY_SOURCE_UNAVAILABLE`, `exposureUsable: false`, no category, no fallback                               |
| Source does not state its period                                                                                                                                         | `503 JOURNEY_METADATA_UNAVAILABLE`                                                                                |
| Unexpected failure                                                                                                                                                       | `500 INTERNAL_ERROR`, no stack trace and no provider internals (corrected: 503 is only for source unavailability) |

Every response, including the failures, is `no-store`. There is no `GET`: the comparison depends on the
departure instant and must never be replayed as a cached reading.

## 5. Screen structure (`/journeys`)

Notice (what this is / is not) → published window + freshness + provenance → trip form → result region with
`data-state` = `idle | pending | ready | rejected | metadata | source | error`.

A `ready` result is: the exposure panel **once** (value, band meter + name, anchor line, "N min from your
departure", two grey disclosure lines) → the per-mode rows (emissions column, cost column) → fare differences →
limitations → provenance. An exposure absence replaces the panel with a dashed card naming the reason and the
missing fact; the mode rows stay.

The form encodes the typed India-local date/time with `indiaDepartureIso` (`+05:30`), not `new Date(y,m,d,h,m)`,
so the hour typed is the hour compared in every browser. A blank duration or fare is omitted from the body, not
sent as `0`; a typed `0` fare is preserved.

## 6. Honesty properties asserted (not just intended)

- One exposure panel in the DOM; none inside a mode row.
- Band ordinal + `bandIndicative: true`; "official" appears only inside a negation; no `band.index` field.
- The 24-hour/three-hourly sentence and the `cpcb_24h_reference_3h_forecast` limitation are visible.
- Every mode row says "Not modelled" for emissions; no row contains best/cheapest/greenest/score/`%`.
- A pair appears only when both fares exist, is signed (`Walk − Bus: −₹15`), and the copy says it is not a
  total trip cost.
- No `index`/`score`/`rank`/`total` field exists in the payload; no "recommended".
- The POST body is exactly `departureAt`/`distanceKm`/`minutes`/`modes`: a seeded household marker never leaves
  `localStorage`, and the comparison writes no storage key.

## 7. Bug found and fixed during verification

The engine emitted `mode_duration_unavailable` twice (the code was in `ALL_LIMITATIONS` and appended again at the
end). A duplicate is not a second limitation, so the append was removed and the shared `limitationCodes` schema
now rejects duplicates. The route test asserts the six codes are unique, and the service test asserts the same on
the typed output.

## 8. Localisation

109 new `journeys.*` keys in `messages/en.json` and `messages/hi.json`: **528 keys each**, parity asserted by the
existing i18n test. Every visible string — notices, labels, hints, validation messages, all six absence reasons,
all six limitation lines, mode names, band names, provenance — resolves through the dictionaries. The Hindi
screen is asserted end to end (heading, notice, form label, band name `संतोषजनक`, the disclosure, `मॉडल नहीं`).

## 9. Accessibility

- Mode selection is a labelled `group` of `aria-pressed` buttons; at four selections the remaining options are
  disabled rather than silently dropping a choice.
- The result region is `aria-live="polite"` with `aria-busy` while pending, and is labelled "Comparison result".
- Field errors are attached with `aria-describedby`, `aria-invalid` and one summary `role="alert"` listing the
  distinct messages.
- Axe (WCAG 2.0/2.1 A+AA) reports **0 serious / 0 critical** violations before and after a comparison, at 1440 px.
- The screen was exercised at five viewports (360, 390, 768, 1366, 1440) with no horizontal overflow.

## 10. Tests

| Suite                                     | Count           | Notes                                                                                                                                                         |
| ----------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/unit/journey-service.test.ts`      | 16              | conversion, period guard, anchor, gap with a removed point, determinism, fares, output re-parse, typed failures, context parity                               |
| `tests/unit/journey-input.test.ts`        | 15              | `+05:30` encoding, omission vs `0`, boundaries, impossible dates, contract as last word                                                                       |
| `tests/integration/journey-route.test.ts` | 20              | 200/no-store, indicative qualification, no index/score/total, 9 malformed bodies, 5 injected secrets, JSON/query/scenario refusals, 503 with no data          |
| `tests/e2e/journeys.spec.ts`              | 17 × 5 = **85** | form, notice, window, prefill, exposure once, disclosure, emissions, fares, privacy, no-store, two absences, validation, refusal + retry, Hindi, axe, storage |
| Existing suites                           | 155 + 330       | Today + freshness; indoors + household + shell + plan-ledger — all green, unchanged                                                                           |

Unit/integration total: **520 tests in 30 files** (was 469 / 27).

## 11. Coverage

**95.96 % statements · 90.54 % branches · 96.89 % functions · 97.26 % lines** over `src/domain/**` +
`src/lib/**`. Thresholds unchanged: 85 / 75 / 80 / 85. `domain/journey.ts` 100 % lines / 92.72 % branches.
`src/services/**` and `src/features/**` are not counted: they are asserted by the route and browser suites
instead, so the gate keeps protecting the code where a mistake becomes an untrue number.

## 12. Build and routes

`npx next build` succeeds with **13 routes** (adds `ƒ /api/journey/compare` to the previous 12). Prettier clean,
ESLint **0 errors 0 warnings**, `tsc --noEmit` clean. The dev server is running on `http://localhost:3201`.

## 13. Visual evidence

`.cache/journeys/journeys-idle-1440.png`, `journeys-result-1440.png`, `journeys-result-390.png`,
`journeys-result-hi-1440.png`, `journeys-absence-1440.png`. Vision review of the desktop result confirmed: the
exposure is described once as a journey-level reading, both grey disclosure lines are legible and unclipped, the
mode rows align (mode / emissions / cost), and the fare difference reads as a single line. The 1440 px page is
taller than one screen by design (five result cards); the review image is captured at 2400 px tall.

## 14. Limits of this slice, stated plainly

- **`forecast_gap` has no browser path with the recorded fixture.** Its points are three hours apart, so the
  nearest one is always within 90 minutes; the rule exists for a _missing_ point and is asserted in the domain
  and service tests instead. This is why the boundary is 90, not 180.
- **No AI narration and no what-if time shift** on the screen; both are later slices gated on owner decisions.
- **No live data.** The forecast is the recorded synthetic fixture (R-7); Open-Meteo licensing (R-2) still
  blocks live data.
- **No commit, remote, push, tag or deployment.** 22 untracked entries, zero commits — unchanged.
- **No new dependency.** Runtime 11, dev 19; `@google/genai` is still not installed.
