# Data Sources & Licensing — BreatheWise AI 2.0

**Status:** Phase 0 research. All terms were read from the providers' own documentation on **2026-11-24**.
Licensing is the constraint that decides our architecture, so this file is a decision record, not a
bibliography. **We are not lawyers; anything ambiguous is treated as "not permitted" until confirmed.**

---

## 1. Requirements for an acceptable source

| Requirement                                              | Why                                          |
| -------------------------------------------------------- | -------------------------------------------- |
| Documented public API, no scraping                       | Legal and operational safety                 |
| Mumbai coverage with a defensible spatial claim          | The demo is Mumbai                           |
| Forecast availability                                    | The product's plan is forward-looking        |
| Free of charge for this use                              | Zero-budget constraint                       |
| Licence compatible with a non-commercial public showcase | Our actual use                               |
| Attribution requirements we can meet in the UI           | Honesty + compliance                         |
| Rate limits we can stay inside with caching              | Reliability                                  |
| Terms that do not grant us rights we do not have         | "Open data" ≠ "free API service for any use" |

---

## 2. Candidate comparison

| Source                                                     | Type                                              | Mumbai coverage                                   | Update                        | Forecast          | Key                | Rate limit                                           | Licence / terms (as read)                                                                                                                                                | Verdict                                                                                  |
| ---------------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------- | ----------------------------- | ----------------- | ------------------ | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| **Open-Meteo Air Quality API** (CAMS/ECMWF data)           | Model output (not station measurements)           | Global grid; India covered                        | Hourly model, ~3-hourly steps | Yes, up to 7 days | None for free tier | Free API: < 10,000/day, 5,000/h, 600/min, per IP/app | Data **CC BY 4.0**; free tier **non-commercial only** (no ads/subscriptions); attribution link required next to any displayed location                                   | **CHOSEN** for MVP, non-commercial, with visible attribution                             |
| **OpenAQ v3**                                              | Aggregated station measurements                   | India stations exist (varies by provider)         | Depends on provider feed      | No                | API key required   | 60/min, 2,000/h                                      | **Per-location licences vary**; must read each location's `licenses` array; attribution to owner **and** OpenAQ required; some entries have unknown or restrictive terms | **DEFERRED** — not in MVP; optional station layer only after per-location licence review |
| **CPCB / NAQI (official India)**                           | Official measurements + national band definitions | Stations exist, but no documented public JSON API | —                             | —                 | —                  | —                                                    | Not a public API for third-party use; scraping is prohibited by our rules                                                                                                | **REFERENCE ONLY** for band thresholds and pollutant framing — cited, never fetched      |
| **WHO 2021 Global Air Quality Guidelines**                 | Health guidance                                   | Global                                            | Static                        | —                 | —                  | —                                                    | Public guidance, citable                                                                                                                                                 | **REFERENCE ONLY** for health-context wording, never as a per-user health claim          |
| **US EPA indoor air guidance / Guide to Air Cleaners**     | Indoor guidance + ACH/CADR explanation            | Global                                            | Static                        | —                 | —                  | —                                                    | US Government work, citable                                                                                                                                              | **REFERENCE ONLY** for indoor action library and the CADR/ACH explanation                |
| Other commercial AQ APIs (IQAir, BreezoMeter, Ambee, etc.) | Varies                                            | Good                                              | Yes                           | Yes               | Yes                | Paid                                                 | Commercial terms, paid keys                                                                                                                                              | **EXCLUDED** — paid, and licence terms conflict with a free showcase                     |

---

## 3. Decision

**Primary provider: Open-Meteo Air Quality API (CAMS model), non-commercial free tier, used in a
provider-independent adapter (`services/air-quality`) with a recorded-fixture demo mode.**

### Why

1. It is the only candidate that is simultaneously free, key-less, documented, India-covering and
   forecast-capable.
2. The licence is unambiguous and satisfiable: CC BY 4.0 with an attribution link we can render.
3. Its honest weakness — it is a **model on a coarse grid, not a station** — is exactly the limitation our
   product design already makes visible. We do not need to hide it; we built the interface around it.

### Obligations we accept

| Obligation                                      | Implementation                                                                                                                                                                                                                             |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Attribution link next to any displayed location | `SourceChip` + footer link `Weather data by Open-Meteo.com` and a `Generated using Copernicus Atmosphere Monitoring Service information` line, present wherever a location is displayed (Today, Community, Copilot answers about location) |
| Non-commercial use only                         | No ads, no subscriptions, no payment flow, no promotion of a paid product. If the project ever becomes commercial, the provider decision must be revisited before launch (risk R-2)                                                        |
| Rate limits                                     | One server-side response cache per area with a 30-minute TTL plus single-flight, so a burst of page views becomes one upstream request per warm process; request timeout 8 s; no daily counter is claimed as measured                      |
| No redistribution of raw API as our own service | We expose normalised, attributable values for our own UI; `/api/air-quality` is not a general-purpose data resale API and sets no permissive CORS                                                                                          |
| Accuracy disclaimer                             | "Regional model estimate; not a station reading" on every surface that shows a concentration                                                                                                                                               |

### Live data — implemented (owner-approved integration)

The live Open-Meteo Air Quality API is integrated behind
`src/services/air-quality/open-meteo/` and is the default provider:

| Detail              | Value                                                                                                                                                                                                     |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Endpoint            | `https://air-quality-api.open-meteo.com/v1/air-quality` (fixed host constant; no caller-supplied URL)                                                                                                     |
| Location            | Mumbai, `19.0760, 72.8777`, `timezone=Asia/Kolkata`, `forecast_days=3` — a closed list in `src/services/air-quality/locations.ts`, never coordinates from a request                                       |
| Requested           | `current`: `pm2_5`, `pm10`, `carbon_monoxide`, `nitrogen_dioxide`, `sulphur_dioxide`, `ozone`, `us_aqi`, `european_aqi`; `hourly`: `pm2_5`, `pm10`, `us_aqi`, `european_aqi`                              |
| Key / account       | None. No credential exists for this provider anywhere in the build                                                                                                                                        |
| Validation          | Zod schema over the real payload (`src/contracts/open-meteo.ts`); a body that fails validation is rejected, never partly rendered                                                                         |
| Cache               | 30 minutes per area, in-process, with single-flight (`open-meteo/cache.ts`)                                                                                                                               |
| Timeout / redirects | 8 s `AbortSignal.timeout`, `redirect: "error"`, host allowlist check on the response                                                                                                                      |
| Failure             | Typed code (`timeout`, `rate_limited`, `http_server_error`, `http_client_error`, `invalid_json`, `invalid_payload`, `network`) → explicit `demo_fallback` with the synthetic fixture, badged as demo data |
| Attribution         | "Air-quality data by Open-Meteo" with links to <https://open-meteo.com/> and <https://open-meteo.com/en/terms>, rendered beside the values and on `/methodology`                                          |

OpenAQ is not integrated. Nothing is scraped. No monitoring-station reading is shown or implied.

**Residual (R-2):** the free API is non-commercial with attribution; commercial use or a change of
terms requires a fresh review. Provider accuracy against any CPCB station is **not measured**, so this
build makes no accuracy claim.

### Spatial claim we may and may not make

- **May:** "Regional model estimate for the Mumbai area."
- **May not:** "Ward", "neighbourhood", "your street", "your building", "1 km" or any resolution figure we
  have not verified from the response/documentation.
- The UI text says **"regional model grid"** and shows the resolution string only once it has been verified
  against the actual provider response in Phase 1 (`resolution` lives in `EvidenceValue`, so it can be
  corrected in one place). The concept boards' "≈45 km" figure is treated as **unverified** until checked.

---

## 4. CPCB PM2.5 concentration categories (reference constants, not a data feed)

**Corrected in Phase 3.2-a (correction A).** The value this product holds is a **PM2.5 concentration in
µg/m³**, so it must be classified with the PM2.5 **concentration** rows of the CPCB table — not with the
0–500 NAQI sub-index cut-offs. Applying the index cut-offs to a concentration labelled 62 µg/m³ as
"Satisfactory" when the PM2.5 row makes it "Moderate".

Source: CPCB, _About AQI_ — `https://airquality.cpcb.gov.in/ccr_docs/About_AQI.pdf`, PM2.5 row, retrieved
2026-11-24:

| Category     | PM2.5 concentration (µg/m³) |
| ------------ | --------------------------- |
| Good         | 0–30                        |
| Satisfactory | 31–60                       |
| Moderate     | 61–90                       |
| Poor         | 91–120                      |
| Very Poor    | 121–250                     |
| Severe       | above 250                   |

Rules that follow from this and are enforced in `src/domain/air-quality.ts`:

1. **The basis label is "CPCB PM2.5 concentration category", defined once** in
   `src/contracts/air-quality.ts` and imported by both the fixture contract and the domain. No surface calls the
   value an AQI, an index or a sub-index, and the category position is named `ordinal`, never `index`.
2. **PM2.5 is the only pollutant with a cited row.** `classifyConcentration("no2", …)` throws rather than
   falling back to the PM2.5 table; adding a pollutant means adding a cited row first.
3. **Fractional rule:** the published ranges are inclusive integers, and _a value above a published upper
   bound belongs to the next band even by a fraction_ — 30 is Good, 30.5 is Satisfactory, 250 is Very Poor,
   250.5 is Severe. A concentration has no published category between two rows, so it is never rounded to the
   more comfortable side.
4. **The band is not a multi-pollutant AQI.** It describes one pollutant at a regional grid scale, and every
   surface that shows it also shows the concentration, the source and the grid caveat.
5. **The meter marker is positioned inside the band it is labelled with** (`bandMeterPercent`), so the drawing
   and the word cannot contradict each other. The open-ended Severe band uses a documented 500 µg/m³ display
   ceiling (`METER_CEILING_UG_M3`) for marker placement **only** — a scale bound, not a health threshold and not
   a maximum concentration. A recorded value above it is displayed exactly and only the marker is clipped.
6. **The averaging periods differ, and the product says so.** The CPCB rows are **24-hour average** breakpoints;
   the regional forecast publishes **three-hourly** points whose own averaging period cannot be established from
   the source. The band is therefore an _indicative reference band_: it carries `indicative: true` and the typed
   limitation `cpcb_24h_reference_3h_forecast`, and it is never described as an official CPCB category or a
   24-hour average. The published threshold numbers are used exactly as published. The source's `interval` field
   stays separate from the band basis, so the measurement period and the band are never conflated.

Open-Meteo's precomputed `us_aqi` and `european_aqi` **are** returned by the provider and are shown on
the Today screen — but only as _provider indices_, each with its full standard name (US EPA breakpoints,
European Environment Agency bands), its provider unit (`USAQI`, `EAQI`), `isCpcb: false`, and a line
stating that neither is the Indian CPCB National Air Quality Index and neither is comparable with the
CPCB PM2.5 concentration categories. They are never converted into, compared with, or blended into a
band, a score or a recommendation. Calling either one "AQI" without its authority would be a category
error, not just a labelling issue.

The live path publishes **hourly** model values, so the band carries the limitation code
`cpcb_24h_reference_hourly_model` and the hourly-model averaging disclosure rather than the
three-hourly one used by the synthetic fixture.

---

## 5. Station data policy (OpenAQ), deferred

If a station layer is added later, all of the following must be true first:

1. The exact location's `licenses` array is read at request time and stored with the value.
2. Attribution names the **owner**, not just OpenAQ.
3. `redistributionAllowed` and `commercialUseAllowed` are checked, not assumed.
4. A station value is always labelled with distance, instrument type and timestamp; never blended with the
   regional model into a single number.
5. The UI distinguishes "measured at a station 3.2 km away" from "regional model" in wording, colour role
   and evidence panel — two different `kind`s, never merged.

No station layer ships in the MVP. This is a deliberate honesty decision: the ability to show a mixed
picture is not worth the risk of implying ward-level accuracy.

---

## 6. Emissions factors — the position we take

We refuse to invent an India-specific per-kilometre emissions factor. There is no single defensible number:
it depends on vehicle class, age, fuel, load, speed, and city. Using a European or US average would be a
fabrication in an Indian context.

Therefore `emissionClass` returns one of: `no-tailpipe` · `shared-transport` · `tailpipe-at-kerb` · `unknown`,
each with a cited basis (WHO/CPCB framing on source proximity to breathing height and local tailpipe
emissions). Numeric emissions are `not-available` with the reason "no verified India-specific per-kilometre
factor is configured in this app". If a citable dataset is added later, it enters behind the same
`EvidenceValue` interface with a licence entry — no other code changes.

Exposure is likewise **not** a dose. We compute "minutes outdoors at the current band" as an _exposure
opportunity_, an ordinal + duration, and we say so. No µg inhaled, no body weight, no health outcome.

---

## 7. Indoor constants

| Constant                                        | Source                                                                                                                                                                                                                                                                         | How handled                                                                                                                                                                                                                    |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Required CADR (m³/h) = room volume (m³) × ACH` | Standard air-cleaner sizing arithmetic, explained in US EPA's _Guide to Air Cleaners in the Home_ (2nd edition, `https://www.epa.gov/indoor-air-quality-iaq/guide-air-cleaners-home`)                                                                                          | Shown as a formula block with units; the reader can change ACH. The file's `sizingBasis` also states that the formula is arithmetic, not a measurement                                                                         |
| Base ACH 4.9                                    | **This app's own rounded derivation**, not an EPA or AHAM target. EPA publishes minimum CADR by room area assuming an 8-ft ceiling; 0.65 cfm per square foot at 8 ft is 0.65 × 60 ÷ 8 = 4.875 air changes per hour, rounded here to 4.9                                        | Displayed as an editable assumption; clamped to 1–12; never presented as a measured value or an EPA figure. The derivation is written out in `sizingBasis` and pinned by a test                                                |
| Action library (11 actions)                     | EPA _Improving Indoor Air Quality_, EPA _Sources of Indoor Particulate Matter (PM)_, EPA _Strategies for Improving Indoor Air Quality While Cooking_ (infographic), EPA _Guide to Air Cleaners in the Home_ (2nd edition); WHO _Household air pollution and health_ fact sheet | Stored in `data/reference/indoor-actions.json` (Phase 3.1-a) with one citation and a `basis` sentence per action; tiers (free/low-cost/equipment) are ours and labelled as prioritisation, not regulation. Verified 2026-11-24 |

The eleven actions, with the source each cites:

| Tier      | Action id                              | Cites                                                                                                                                                                                 |
| --------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| free      | `free/exhaust-every-cook`              | EPA cooking strategies — on whenever cooking, 10–20 min after, back burners; only offered when a kitchen exhaust exists                                                               |
| free      | `free/reduce-indoor-burning`           | EPA _Sources of Indoor PM_ — reduce or remove an indoor source; EPA does not name incense/dhoop/coils, so the app states that the source-control principle is being generalised       |
| free      | `free/air-out-when-cleaner`            | EPA _Improving Indoor Air Quality_ — opening windows raises the outdoor ventilation rate; the 15-minute duration is the app's instruction, and the outdoor-air condition is the app's |
| free      | `free/close-windows-when-outdoor-poor` | EPA _Sources of Indoor PM_ — outdoor air enters through open doors, windows and cracks                                                                                                |
| free      | `free/keep-smoke-away-from-sleeper`    | WHO household air pollution fact sheet — exposure pattern, framed as a general precaution, not a medical conclusion                                                                   |
| free      | `free/smoke-outdoors`                  | EPA _Sources of Indoor PM_ — smoking products as an indoor PM source                                                                                                                  |
| low-cost  | `low-cost/hvac-filter`                 | EPA cooking strategies — MERV 13 or the highest the system takes; only offered when a compatible ducted system is confirmed                                                           |
| low-cost  | `low-cost/replace-cleaner-filter`      | EPA _Guide to Air Cleaners_ — filters need regular replacement; no interval published, so the manual governs                                                                          |
| low-cost  | `low-cost/clean-exhaust-grille`        | EPA cooking strategies — routinely clean surfaces, appliances and the hood's grease filter; only offered when an exhaust exists                                                       |
| equipment | `equipment/portable-air-cleaner`       | EPA _Guide to Air Cleaners_ — single-room device, size by CADR, supplements source control and ventilation                                                                            |
| equipment | `equipment/outdoor-vented-exhaust`     | EPA cooking strategies — addressed to homes that already vent outdoors; the professional-installation and combustion-backdrafting caveats are the app's, not EPA's                    |

The action list is chosen to be supportable from those five sources alone. Two facts gate the set rather than
enriching it: kitchen-exhaust presence (cook-time action and grille maintenance require one; fitting one requires
that none exists) and a session-only answer about a compatible ducted HVAC system (the filter action). The HVAC
answer is asked for one visit, is never persisted and is never sent.

Excluded on purpose, and recorded in the file's `conventions` block: air fresheners and scented candles (they add
to indoor particles), ozone generators (unsafe), houseplants as air cleaners (no meaningful effect at room scale),
and every effectiveness percentage. The only duration in the file is 15 minutes on the airing action, and the
conventions state that it is an instruction, not a measured clearance time.

No indoor concentration is ever produced. The indoor section has no `µg/m³` value anywhere, by design, and a
unit test asserts that no serialised indoor plan contains a percentage, an effect size or a concentration.

---

## 7.1 Community action library (Phase 3.3)

Stored in `data/reference/community-actions.json`: eight actions over three approved sources, one citation and one
`basis` sentence each. `basis` states **what the source supports** and **which part is the app's own framing**, so a
reviewer can check the action without reading the app's prose.

| Tier        | Action id                                | Cites                                    | App's own framing (stated in `basis`)                                          |
| ----------- | ---------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------ |
| `household` | `household/kitchen-exhaust-when-cooking` | EPA indoor air guidance                  | Ten minutes after cooking                                                      |
| `household` | `household/skip-incense-and-candles`     | EPA indoor air guidance (source control) | Incense/dhoop are named as the app's generalisation of "reduce indoor sources" |
| `household` | `household/hepa-cleaner-one-room`        | EPA _Guide to Air Cleaners in the Home_  | One room, not whole-home; no CADR number is shown here                         |
| `household` | `household/damp-clean-during-dust`       | EPA indoor air guidance                  | Wet cloth versus dry sweeping; no frequency claim                              |
| `community` | `community/no-open-burning`              | WHO 2021 global air quality guidelines   | "Coordinate with neighbours" is social framing, not a health effect            |
| `community` | `community/one-short-trip-without-a-car` | WHO 2021 global air quality guidelines   | One trip per week is an ask, not a modelled reduction                          |
| `community` | `community/share-the-school-run`         | WHO 2021 global air quality guidelines   | Same                                                                           |
| `community` | `community/walk-together-once-a-week`    | WHO 2021 global air quality guidelines   | Same                                                                           |

Sources, all previously approved: `who-2021-aqg`, `epa-indoor-air`, `epa-air-cleaners`.

**No number is produced by this library.** There is no effectiveness percentage, no "reduces PM2.5 by x", no
modelled exposure change and no emissions saving. A test asserts that a serialised brief contains no `%`, no
`reduction`, no `saving` and no score/rank field, and that selecting an action changes only the list.

Excluded on purpose (recorded in the file's `conventions.excluded`): neighbour reporting or accusations
("your neighbour is burning waste"), complaint filing, anything that attributes pollution to a named person or
household, "percent cleaner air" claims, and every indoor measurement.

---

## 7.2 Gemini as a narration source (Phase 3.4 — installed, not called)

`@google/genai@3.6.1` is installed and pinned but never used in this build: `AI_ENABLED=false` and no key exists,
so no request is made and there is nothing to attribute yet. What is settled is the **licensing posture** for when
it is enabled:

| Question                         | Position                                                                                                                                                                                              |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Is generated text a data source? | No. It is narration over values this app already owns. Gemini is never a source of a number, a threshold, a measurement or a citation, and the model has no field in which to put one                 |
| Which model ids are allowed      | The allowlist in ADR-010 (`gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.1-flash-lite`); a model id outside the list is a config error, not a runtime choice                                       |
| Attribution                      | Any generated block carries an "AI-generated" marker and the model name (AGENTS.md §5.9); the fallback carries the opposite marker. Attribution for _data_ is unchanged by the presence of a narrator |
| Payload                          | Only the typed evidence bundle and the question. No household fact unless both consents are on (ADR-030); no provider payload, no local-storage record, no ledger key                                 |
| Retention                        | Google's terms govern the transcript; this app keeps nothing. The 10-minute answer cache holds a hash-keyed answer in process memory only and is never written to disk                                |
| Cost and quota                   | Free-tier limits only; 200 calls/day per instance by design. Any paid plan is an owner decision and a new dependency-style approval                                                                   |
| If the licence changes           | The disabled path is the default and the product is complete without it: every workflow has a deterministic fallback, so withdrawing Gemini removes a narrator, not a feature                         |

**Data-use disclosure (Phase 3.5).** `/methodology` now states the free/paid distinction in the reader's own
words, with its source: Google's pricing page says free-tier content is used to improve their products and paid-tier
content is not. It also states that this build has AI disabled, so no tier applies, and that "free usage does not
mean private usage". The fact is verified against `ai.google.dev/gemini-api/docs/pricing` on **25 November 2026**
and the verification date is printed next to the claim. Re-verify it before any live capture: a pricing-page change
invalidates the sentence, not the architecture.

The eval harness is subject to the same position: synthetic mode never contacts a provider, and recorded/live
modes refuse to run until capture is approved (ADR-031).

---

## 8. Attribution block (used verbatim in the UI)

> Air quality: **Open-Meteo.com** (CC BY 4.0), generated using Copernicus Atmosphere Monitoring Service
> information. Regional model estimate — not a station measurement.
> Bands: **CPCB PM2.5 concentration categories** (µg/m³). Not a multi-pollutant AQI.
> Indoor guidance: **US EPA** indoor air guidance (adapted).
> Health context: **WHO 2021 Global Air Quality Guidelines**.
> Actions (community brief): **WHO 2021 global air quality guidelines**; **US EPA indoor air guidance**.

Demo builds additionally show: _"Recorded demonstration data captured on <date>. Not live."_

---

## 9. Compliance checklist (Phase 1 gate)

- [ ] Attribution present on every surface that displays a location or a concentration
- [ ] No ads, no subscription, no paid tier anywhere in the product or README
- [ ] Server cache verified to keep calls under 9,000/day
- [ ] `/api/air-quality` has no permissive CORS and no bulk export
- [ ] `resolution` value verified against a real response before display
- [ ] CPCB PM2.5 concentration thresholds carry `citation` + `retrievedAt` (cited in
      `src/domain/air-quality.ts` today; a data file is the Phase 3.10 target)
- [ ] No station data used before per-location licence review
- [ ] No numeric emissions factor in the codebase (grep gate)
- [ ] Demo fixture manifest includes licence + attribution URL + sha256
- [ ] `/methodology` states all of the above in plain language

---

## 10. Risks

| #   | Risk                                                                                         | Mitigation                                                                                                                                                                                                                                                                            |
| --- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R-2 | **Residual:** the free Open-Meteo tier is non-commercial and provider accuracy is unmeasured | Live integration is owner-approved and shipped with attribution and terms links. No accuracy or commercial-clearance claim is made; commercial use or a change of terms requires a fresh review before launch. Repeated in `README.md` and `/methodology`                             |
| R-3 | Open-Meteo changes free-tier terms                                                           | Terms re-checked at each phase gate; the adapter boundary means a swap touches one module                                                                                                                                                                                             |
| R-4 | A judge asks "is this real data?"                                                            | Every response carries `dataMode` (`live` / `cached` / `demo` / `demo_fallback`) and every value carries its `kind`. Live provider data is labelled model-based; fallback data is badged as demo with the reason. There is no mode switch in the UI and no claim of a station reading |
| R-5 | Model-vs-station confusion in the UI                                                         | Every value carries `kind`; wording differs by kind; the evidence panel explains the difference                                                                                                                                                                                       |

### 8. Journey comparison (Phase 3.2-a)

| Dimension            | Where the number comes from                                                                                                                                                                                                                                                                                                                | What is deliberately absent                                                                                                                                                                                                                                                                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Exposure opportunity | The **existing** CAMS-shaped regional forecast (`data/fixtures/mumbai-synthetic.json`, synthetic) and the existing CPCB **PM2.5 concentration** categories (`src/domain/air-quality.ts`). One published 3-hourly point: the nearest anchor to the **departure instant**, measured as an absolute time difference, at most 90 minutes away. | No interpolation or extrapolation, no hour-of-day wrapping, no sparse-series guess (a gap is typed `forecast_gap`), no route data, no street-level figure, no inhaled dose, no personal risk. The forecast is a regional model grid, not a measurement of the reader's road, and the band is indicative only (24-hour breakpoints on a three-hourly value). |
| Emissions            | **Nothing.** No verified India-specific per-kilometre emissions factor has been approved for this project. `emissionAvailability()` returns `unavailable` with `reason: "no_verified_factor"` for all seven modes.                                                                                                                         | CO₂ amounts, savings, offsets, comparative classes, qualitative rankings, and any implied zero for walking or cycling. Reopening this needs an approved factor set with a citation, not a code change.                                                                                                                                                      |
| Cost                 | The reader. A fare exists only where they typed one (INR, 0–10,000, exact value preserved).                                                                                                                                                                                                                                                | Any fare derived from distance or from another mode, any default fare, any "typical" or "average" fare, and any currency conversion.                                                                                                                                                                                                                        |

The 3-hourly forecast resolution and the regional (non-route) scope are stated as limitation codes
(`three_hourly_forecast`, `regional_not_route`) on every comparison, and a third
(`mode_duration_unavailable`) states that a mode-specific duration does not exist. The anchor rule is data
(`ANCHOR_SELECTION_RULE` in `src/contracts/journey.ts`) so the UI, the tests and the docs quote one sentence:
nearest published point to the departure **instant**, absolute time difference, tie → earlier timestamp, a
departure outside the forecast's coverage returns no anchor, no interpolation (ADR-029).

Fares are **not** a data source and not a model: they are exactly what the reader typed, per mode, and they
are never summed, because choosing the bus means not paying the car fare. The ₹10,000 per-mode maximum is a
validation guard against a typo, not a claim about typical fares.
