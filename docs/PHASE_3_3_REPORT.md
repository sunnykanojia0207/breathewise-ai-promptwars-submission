# Phase 3.3 — Community Clean-Air Brief

**Slice:** 3.3 · **Status:** **DONE and closed** (2026-11-24) after the owner-review correction in §11.1 · **Date:** 2026-11-24
**Gate:** owner review before Slice 3.4. Nothing is committed, pushed, tagged or deployed (git: zero commits).

Read against `AGENTS.md` §5–6, `docs/PHASE_3_PLAN.md` §8, `docs/UX_FLOWS.md` F6,
`docs/INFORMATION_ARCHITECTURE.md` §6, `docs/DESIGN.md` §14.2, `docs/DATA_SOURCES_AND_LICENSING.md` §1–2 and §8,
and `docs/API.md` §2.

---

## 1. What the slice had to prove

The challenge asks for a family-and-community product. That is the easiest place in this app to become dishonest,
because a "community" surface naturally invites reporting, ranking and accusations. The slice therefore had four
obligations, and the implementation is shaped around them:

1. **No invented data.** The trend is the _published_ fixture points, not a smoothed curve, not an hourly
   interpolation, not a historical series.
2. **No false precision.** No ward, street, building or station claim — the source has zero stations and the
   contract says so in a literal type.
3. **No social surface.** No post, comment, like, reaction, report, ranking, leaderboard, profile or upload, and a
   test that fails if one is ever added.
4. **The limitation travels with the text.** Whatever a reader copies into a WhatsApp group contains the regional
   caveat, the attribution and the sample label — at zero, one, two and three selections, and in Hindi.

---

## 2. Files written

| File                                              | Kind                | Purpose                                                                                                                                                                                                 |
| ------------------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `data/reference/community-actions.json`           | new data            | 8 cited actions (4 household, 4 with-neighbours) over 3 approved sources; `basis` states what each source supports and where the framing is the app's own; `excluded` records what was left out and why |
| `src/contracts/community.ts`                      | new contract        | Closed vocabularies, `.strict()` reference schema validated at import time, `.strict()` brief schema, `orderSelection`, summary message-key map                                                         |
| `src/contracts/community-view.ts`                 | new wire type       | `CommunityMeta` — the server block the route returns and the client renders                                                                                                                             |
| `src/domain/community.ts`                         | new domain          | `buildCommunityBrief`, `selectTrendWindow`, `stepHours`, `provenanceFor`, `orderSelection`, `formatShareSummary` — all pure                                                                             |
| `src/services/community.ts`                       | new service         | provider → snapshot → `buildTodayView` → brief + meta; no AI, no cookie                                                                                                                                 |
| `src/lib/rate-limit.ts`                           | new lib             | fixed-window guard, bucket keyed, no IP/cookie/user-agent stored                                                                                                                                        |
| `app/api/community/brief/route.ts`                | new route           | `GET` only, strict query, `no-store`, typed problem+json errors                                                                                                                                         |
| `app/(app)/community/page.tsx`                    | replaced            | server shell; the `FoundationPanel` placeholder is gone                                                                                                                                                 |
| `src/features/community/community-screen.tsx`     | new UI              | composition + selection state only                                                                                                                                                                      |
| `src/features/community/coverage-card.tsx`        | new UI              | coverage facts, demo badge, evidence bar                                                                                                                                                                |
| `src/features/community/community-actions.tsx`    | new UI              | fieldset of 8 cards, Add/Remove, disabled at max                                                                                                                                                        |
| `src/features/community/selection-tray.tsx`       | new UI              | count, one `aria-live`, removable rows                                                                                                                                                                  |
| `src/features/community/share-summary-dialog.tsx` | new UI              | native `<dialog>`, read-only textarea, copy / select-all / share                                                                                                                                        |
| `src/features/community/community-copy.ts`        | new UI              | `MessageKey` maps for codes → copy                                                                                                                                                                      |
| `src/features/today/forecast-chart.tsx`           | patched             | `variant="community"` + optional `points`; **not forked**                                                                                                                                               |
| `messages/en.json`, `messages/hi.json`            | patched             | 97 `community.*` keys each                                                                                                                                                                              |
| `tests/unit/community-brief.test.ts`              | new test            | 20 cases                                                                                                                                                                                                |
| `tests/unit/community-summary.test.ts`            | new test            | 13 cases                                                                                                                                                                                                |
| `tests/unit/community-routes.test.ts`             | new test            | 5 cases (route inventory)                                                                                                                                                                               |
| `tests/integration/community-route.test.ts`       | new test            | 10 cases                                                                                                                                                                                                |
| `tests/e2e/community.spec.ts`                     | new test            | 32 cases × 5 viewports                                                                                                                                                                                  |
| `tests/integration/journey-route-error.test.ts`   | new test (side fix) | 3 cases, journey 503 → 500                                                                                                                                                                              |

**Dependencies:** none added. Runtime **11**, dev **19**, `@google/genai` still **not installed**.
**Storage:** no new key. `bw.v1.*` is unchanged; the community selection lives in component state and is gone on
reload.

---

## 3. Contract shape (as shipped)

`trend` is either present with **published points only** or absent with a typed reason:

```ts
{ state: "present", unit: "µg/m³", interval: "1 h mean", stepHours: 3, horizonHours: 12,
  points: Array<{ at: string; value: number }> }        // 3–5 points, never resampled
| { state: "absent", reason: "no_observation" | "observation_expired" | "source_unavailable" | "no_published_points" }
```

`coverage` cannot drift into a claim of measurement:

```ts
{ scope: "regional-model-grid", resolution: "regional model grid", horizonHours: 12,
  periods: "1 h mean", modelRun: string | null,
  hasStations: false, stationsConfigured: 0, forecastNotObserved: true }
```

`hasStations` and `stationsConfigured` are **literal types**, so a later "helpful" station field is a compile
error, not a copy change. There is no field for a ward, a street, a building, a station, a score, a rank, a
winner, a percentage improvement or a saving.

---

## 4. Snapshot reuse evidence (why screen and API cannot disagree)

Both entry points call `getCommunityBrief` in `src/services/community.ts`, which calls the existing
`getAirQualitySnapshot` → `buildTodayView`. `/api/community/brief` and `/community` therefore read one snapshot,
one freshness assessment and one clock.

- E2E asserts the chart's five table rows equal the five points in the JSON for the same request.
- No second forecast pipeline was created: `tests/unit/community-routes.test.ts` fails if a second
  `/api/community/*` endpoint or an `/api/ai/*` route appears, and there is no
  `GET /api/air-quality/forecast` (the brief carries the points it needs).
- Freshness is derived per request (ADR-025); nothing is cached and `cache-control: no-store` is on every
  response, including errors.

---

## 5. Coverage and limitation wording (EN + HI)

The limitation set (5 codes) is rendered as whole sentences, and the same sentences go into the copied text:

| Code                             | English                                                                                                                                               |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `forecast_not_observation`       | This is a forecast, not a measurement.                                                                                                                |
| `regional_not_ward`              | A regional model grid covers this area. It is not a ward-level or building-level measurement.                                                         |
| `no_stations_configured`         | No monitoring stations are configured in this data source.                                                                                            |
| `three_hourly_forecast`          | Forecast points are three hours apart; the air between them is not shown.                                                                             |
| `cpcb_24h_reference_3h_forecast` | Reference band: CPCB 24-hour concentration breakpoints applied to a three-hourly forecast value. Not an official CPCB AQI value or a 24-hour average. |

Hindi equivalents are the same five statements in `messages/hi.json`; the E2E suite renders the full screen in Hindi
and asserts the Hindi limitation text in the dialog, and `tests/unit/community-summary.test.ts` builds a full Hindi
summary through the same `formatShareSummary` path.

---

## 6. Example summaries (captured from `formatShareSummary`, unedited)

Zero selection — still a valid, shareable brief (the limitation is the second paragraph, unconditionally):

```
Community Clean-Air Brief — Mumbai

This is regional model information, not a ward-level or building-level air-quality measurement.

Coverage: regional model grid for Mumbai, a 12-hour forecast window of 5 published points (3 hours apart, 1 h mean). Not observed history.

No actions selected. This is the regional note on its own.

Attribution
Air quality: Open-Meteo.com (CC BY 4.0), generated using Copernicus Atmosphere Monitoring Service information. Regional model estimate — not a station measurement.
Bands: CPCB PM2.5 concentration categories (µg/m³). Not a multi-pollutant AQI.
Actions: WHO 2021 global air quality guidelines; US EPA indoor air guidance.

Sample data
[the translated demo label for this sample]
```

Two selections, passed in reverse order to prove **library order** wins:

```
Community Clean-Air Brief — Mumbai

This is regional model information, not a ward-level or building-level air-quality measurement.

Coverage: regional model grid for Mumbai, a 12-hour forecast window of 5 published points (3 hours apart, 1 h mean). Not observed history.

Chosen actions (2)
1. Run the kitchen exhaust or open a window while cooking
Why: Cooking adds fine particles indoors, and EPA's indoor guidance puts source control and ventilation first.
Source: U.S. Environmental Protection Agency
2. Skip incense, dhoop and scented candles indoors
Why: Burning incense or candles indoors adds particles to the air in that room.
Source: U.S. Environmental Protection Agency

Attribution
…
```

Hindi, same two actions — the same code path, `messages/hi.json` words (Devanagari copied from the run, not retyped):

```
समुदाय स्वच्छ-हवा ब्रीफ़ — Mumbai

यह क्षेत्रीय मॉडल की जानकारी है — किसी वार्ड या इमारत स्तर का वायु-गुणवत्ता माप नहीं।

कवरेज: Mumbai के लिए क्षेत्रीय मॉडल ग्रिड, 12 घंटे की पूर्वानुमान अवधि में 5 प्रकाशित बिंदु (3 घंटे के अंतर पर, 1 h mean)। देखा गया इतिहास नहीं।

चुनी गई क्रियाएँ (2)
1. खाना बनाते समय रसोई का एग्ज़ॉस्ट चलाएँ या खिड़की खोलें
क्यों: खाना बनाने से घर के अंदर बारीक कण जुड़ते हैं, और EPA का इनडोर मार्गदर्शन स्रोत नियंत्रण और वेंटिलेशन को पहले रखता है।
स्रोत: U.S. Environmental Protection Agency
2. घर के अंदर अगरबत्ती, धूप और सुगंधित मोमबत्तियाँ छोड़ें
क्यों: घर के अंदर अगरबत्ती या मोमबत्ती जलाने से उस कमरे की हवा में कण जुड़ते हैं।
स्रोत: U.S. Environmental Protection Agency
```

`formatShareSummary` is the **only** composer: the clipboard and `navigator.share` receive this identical string.
Tests assert byte-identical repeat output and that the limitation, the attribution block and the demo label are
present at 0, 1, 2 and 3 selections, and that a fourth id throws rather than being silently dropped.

Note the deliberate wording: "Not observed history" (a forecast is not a past series), "Not a multi-pollutant AQI"
(one pollutant is never presented as an index), and "Regional model estimate — not a station measurement".

---

## 7. No submission surface (asserted, not promised)

`tests/unit/community-routes.test.ts` walks `app/api/**/route.ts` and fails if any path segment contains
post/comment/like/reaction/report/ranking/leaderboard/profile/submission/feed/upload. It also asserts:

- exactly one community endpoint, `GET` only, no request body;
- no `/api/ai/*` route exists anywhere;
- no map, geo, location or station endpoint.

The screen has no form that submits anywhere; the dialog's textarea is `readOnly`; nothing is written to
`localStorage`, cookies or the server.

---

## 8. No AI and no external provider call

There is no Gemini client, no prompt, no provider SDK and no fetch in this slice. `@google/genai` is not
installed. The E2E suite records every network request across selection and sharing and asserts none targets
`/api/ai/*`; the only request the screen makes is its own initial navigation (the brief is server-rendered).
OD-3.11 (a fifth AI workflow) is untouched and still open.

---

## 9. Verification (commands and results, this session)

| Command                                           | Result                                                                                                          |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `npx prettier --check .`                          | **All matched files use Prettier code style** (17 files were re-formatted in this pass)                         |
| `npx eslint src tests app`                        | **0 errors, 0 warnings**                                                                                        |
| `npx tsc --noEmit`                                | clean                                                                                                           |
| `npx vitest run`                                  | **571 passed / 35 files** (was 520 / 30)                                                                        |
| `npx vitest run --coverage`                       | **95.49 % stmts / 89.97 % branches / 96.13 % funcs / 97.19 % lines** — thresholds unchanged (85 / 75 / 80 / 85) |
| `npx next build`                                  | success, **14 routes** (adds `ƒ /api/community/brief`)                                                          |
| `npx playwright test tests/e2e/community.spec.ts` | **151 passed, 9 skipped** (32 cases × 5 viewports; axe runs at 390 and 1440 only)                               |
| axe (with and without the dialog)                 | **0 serious, 0 critical** at 390 and 1440, EN and HI                                                            |
| Live `curl`                                       | `/community` 200 · `/api/community/brief` 200 + `no-store` + `x-ratelimit-limit: 30` · `/api/health` 200        |

Coverage detail: `src/domain/community.ts` 97.29 % lines / 86.66 % branches, `src/lib/rate-limit.ts` 95 % lines /
81.25 % branches. The overall number moved down from 3.2-b's 97.26 % lines because two new modules are exercised
through route tests rather than unit tests — no gate was lowered.

---

## 10. i18n parity

**625 keys in `messages/en.json`, 625 in `messages/hi.json`, parity `true`**; 97 of them are `community.*`. No
placeholder copy remains for this screen. Hindi numbers and units stay in the same `en-IN` formatting path, and the
Hindi summary is long, complete and untruncated (asserted).

---

## 11. Screenshots

Taken with `.cache/communityshot.cjs` against the dev server on `http://localhost:3201`:

`.cache/community/default-1440.png`, `chart-1440.png`, `three-selected-1440.png`, `dialog-1440.png`,
`table-1440.png`, `default-390.png`, `dialog-390.png`, `default-hi-1440.png`, `dialog-hi-1440.png`.

Reviewed for clipping and overflow, then corrected (see §11.1). The dialog's long-summary clipping reported in
the first pass was a real layout defect, not a cosmetic one, and is now fixed and measured.

### 11.1 Correction (2026-11-24) — long summary was clipped in the share dialog

**Root cause.** The dialog had no height budget of its own; only the textarea was capped (`max-h-[45vh]`,
`rows={14}`). A viewport-relative cap on one child ignores what the header, the status line and the action row
already consume, so the dialog itself grew past the viewport and was centred by `m-auto`. Measured on the old
build with three actions (1 297-character summary):

| Case                          | Dialog                              | Content vs dialog                             | Result                                                                             |
| ----------------------------- | ----------------------------------- | --------------------------------------------- | ---------------------------------------------------------------------------------- |
| 390 × 844                     | 118 → 726                           | textarea 304 → 625, buttons 665 → 705         | `copy` hit-test missed; the box only _looked_ fine                                 |
| 390 × 664                     | 39 → 625                            | textarea capped at 45vh, buttons at 564 → 604 | actions within the page but the dialog was at its limit                            |
| 200 % zoom (195 × 422 CSS px) | 8 → 414 but content laid out to 762 | textarea at 444, Copy at 674, Close at 722    | **actions 340 px below the visible dialog, unreachable**; 250 px horizontal scroll |

So: the summary was reachable in the DOM and copyable in tests, but a reader at a short height or at 200 % zoom
could not see or reach the buttons at all, and the textarea's cap was computed against the wrong budget.

**Fix (one component, no dependency).** `src/features/community/share-summary-dialog.tsx`:

- the dialog is the viewport-bounded box: `max-h-[calc(100dvh-1rem)]`, `overflow-hidden`, `flex flex-col`, and
  `open:flex` so it is a column only while open (see the regression note below);
- the header is `shrink-0`; everything below it is one scroll region (`min-h-0 flex-1 overflow-y-auto
overscroll-contain`), so at tight sizes the region scrolls instead of pushing controls off-screen;
- the textarea keeps its own scroll with a real budget: `h-[clamp(7rem,36dvh,22rem)]`, `resize-y`,
  `overflow-auto`, `rows={10}` — a sensible minimum height, a maximum, and no `vh`-only cap;
- the action row wraps and its buttons may shrink and wrap their label (`[&>*]:min-w-0 [&>*]:whitespace-normal`),
  which is what removes the horizontal overflow at 200 % zoom.

**Measured after the fix** (three actions, EN and HI):

| Case                   | Dialog    | Textarea                      | `scrollTop` at end | Copy / Close                                        |
| ---------------------- | --------- | ----------------------------- | ------------------ | --------------------------------------------------- |
| 1440 × 1000            | 184 → 816 | 350 px client, 594 px content | 244 = max          | inside dialog, clickable                            |
| 390 × 844              | 128 → 716 | 302 / 890                     | 588 = max          | inside dialog, clickable                            |
| 390 × 664              | 71 → 593  | 237 / 890                     | 653 = max          | inside dialog, clickable                            |
| 390 × 520              | 25 → 495  | 185 / 890                     | max                | reachable, clickable                                |
| 195 × 422 (200 % zoom) | 8 → 414   | 150 / 2 369                   | 2 219 = max        | reachable inside the box after scrolling the region |

After scrolling, the last visible line is the complete sample-label sentence (EN: "Sample data — illustrative
values, not a reading. Generated Fri, 20 Nov, 14:30."; HI ending "बनाया गया शुक्र, 20 नव॰, 14:30।"). The dialog
never scrolls itself, never exceeds the viewport, and the textarea never overflows horizontally.

**One regression found by the new tests and fixed in the same change.** Adding `flex` to the dialog's class list
overrode the UA rule `dialog:not([open]) { display: none }`, so a _closed_ dialog stayed laid out and `toBeHidden()`
failed in the existing Escape test. It is now `open:flex`; the Escape and focus tests pass again. Recorded as
R-51.

**Tests.** 8 new Playwright cases in a `share dialog fits the viewport` group (three-action EN, three-action HI,
complete-not-visible-part, whole-summary selection, complete native share, keyboard order + focus ring, short
viewport, 200 % zoom) and one new axe case with the Hindi dialog open. All measurements come from
`getBoundingClientRect()` / `scrollHeight`, not from looking at a screenshot.

**Screenshots** (`.cache/community/`): `fix-long-dialog-1440-en.png`, `-1440-en-end.png`, `-1440-hi.png`,
`-390-en.png`, `-390-en-end.png`, `-390-hi.png`, `-390-hi-end.png`, `-390x520-en.png`, `-zoom200-en.png`,
`-zoom200-hi.png`.

**Unchanged:** `formatShareSummary`, ordering, attribution, translations, summary content, the API, the forecast
pipeline, the rate guard and the dependency list. The textarea value, the clipboard string and the `navigator.share`
payload are still one identical string (asserted).

**Known and not fixed here (out of scope, R-52):** below roughly 310 CSS px of width (200 % zoom on a small
phone) the page _behind_ the dialog scrolls horizontally by ~55 px. It reproduces with the dialog closed and on
`/` as well, so it belongs to the forecast chart's layout, not to this dialog, and was left for its own change.

---

## 12. Side fix from owner review (not part of 3.3)

`POST /api/journey/compare` answered `503 INTERNAL_ERROR` on an unexpected application exception, conflating "our
code failed" with "the source cannot answer". It now answers **500** with `retryable: true`; `503` is reserved for
`JOURNEY_SOURCE_UNAVAILABLE` and `JOURNEY_METADATA_UNAVAILABLE`.
`tests/integration/journey-route-error.test.ts` (3 cases) asserts 500, the code, `no-store`, and that no stack
trace or data leaks into the body. `docs/API.md` and `docs/PHASE_3_2B_REPORT.md` were updated.

---

## 13. Unresolved assumptions and risks

| Item                     | Statement                                                                                                                                                                                                                                        |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| R-2 (open)               | The Open-Meteo commercial/promotional licence is still unresolved, so this slice reads fixtures only. Nothing here pretends otherwise: every surface carries the demo label.                                                                     |
| R-48                     | The rate guard is per process. It is a load guard, not a security control; a multi-instance deployment needs a shared store.                                                                                                                     |
| Action library           | The eight actions are curated and cited, but they have not been reviewed by a public-health professional. `basis` says what each source supports so a reviewer can check each one.                                                               |
| Hindi                    | The Hindi copy is reviewed for completeness and parity, not by a native medical/technical reviewer.                                                                                                                                              |
| ~~Dialog textarea~~      | **Fixed (§11.1).** The dialog is viewport-bounded and the summary scrolls to its final line at every tested size, including a 200 % zoom equivalent. Remaining, out of scope: the page behind overflows horizontally below ~310 px width (R-52). |
| No selection persistence | Deliberate: no storage key, no cookie. A reload loses the selection, which the tray does not hide.                                                                                                                                               |

---

## 14. Stop point

Slice 3.3 is **built, verified and documented**. It awaits owner review; Slice 3.4 (AI foundations) is still gated
on OD-3.1 (dependency approval) and the remaining AI decisions, and no live model call exists yet in this product.
