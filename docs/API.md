# API Contract — BreatheWise AI 2.0

**Status:** Phase 3.6. Ten routes exist and are verified: `/api/health`, `/api/health/ready`,
`/api/air-quality`, `/api/journey/compare`, `/api/community/brief`, `POST /api/ai/copilot` (the Phase 3.4 disabled
foundation) and — new in 3.6 — `POST /api/ai/briefing`, which serves Today's Daily Briefing with one JSON response
(OD-3.7: never SSE). Both AI routes return the deterministic fallback while `AI_ENABLED=false`; no model call is
possible. Sections below that describe planned behaviour are marked; `§4.0` and `§4.1` are as built.

---

## 1. Conventions

| Topic       | Rule                                                                                                                                                                                                                                                                                                |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Base        | Same-origin only. No CORS headers. No auth cookie, no sessions                                                                                                                                                                                                                                      |
| Format      | JSON (`application/json`) everywhere, including both AI routes (OD-3.12); errors use `application/problem+json`                                                                                                                                                                                     |
| Validation  | Every request body and query is parsed with Zod at the boundary; unknown keys rejected (`.strict()`)                                                                                                                                                                                                |
| Envelope    | `{ data, meta }` on success; `{ type, title, status, code, detail, requestId, retryable }` on error                                                                                                                                                                                                 |
| `meta`      | Always: `generatedAt`, `dataKind`, `isDemo`, `sources[]`, `confidence`, `provider`, `freshness`, `clock`, `usableForCurrentGuidance`                                                                                                                                                                |
| Caching     | `Cache-Control: no-store` on **every** response in this build (ADR-025). The Phase 0 design (`s-maxage=900, stale-while-revalidate=1800`) is a live-provider plan and cannot be applied to sample data: a cached body carries a cached _freshness label_, which is false the moment a second passes |
| Time        | ISO 8601 UTC in payloads; local `Asia/Kolkata` only in display copy                                                                                                                                                                                                                                 |
| Units       | SI strings only: `µg/m³`, `min`, `m³/h`, `₹`, `km`. Never bare numbers for a physical quantity                                                                                                                                                                                                      |
| Idempotency | All POSTs are pure functions of their body (no writes), so retry is safe by construction                                                                                                                                                                                                            |
| Rate limits | `/api/ai/*` **as built**: 6/min and 200/day **per workflow bucket**, no IP, no cookie, no query value (R-48). Others: 60/min per bucket                                                                                                                                                             |
| Errors      | Enumerated `code` from `contracts/errors.ts`; `detail` is safe for users, never a stack trace                                                                                                                                                                                                       |

### `EvidenceValue<T>` (used everywhere a number appears)

```json
{
  "kind": "forecast",
  "value": 86,
  "unit": "µg/m³",
  "sourceId": "open-meteo-cams",
  "sourceLabel": "Open-Meteo (CAMS)",
  "observedAt": "2026-11-20T03:30:00Z",
  "retrievedAt": "2026-11-20T09:00:12Z",
  "resolution": "regional model grid",
  "interval": "3-hourly",
  "confidence": "medium",
  "isDemo": false,
  "demoProvenance": null,
  "limitations": ["Regional model estimate; not a station reading."]
}
```

An unavailable value is `{ "kind": "not-available", "value": null, "reason": "…", "reasonCode": "not_provided" | "no_verified_factor" | "insufficient_input" | "source_unavailable" | "observation_expired" | "observation_in_future" | "observation_invalid" | "no_observation", … }`.

**Freshness is not a property of a value.** An `EvidenceValue` carries `observedAt`; how old that is depends
on _when you ask_, so freshness is computed per request and reported once in `meta.freshness` (§2.1).
`demoProvenance` is `"recorded"` (a captured provider response) or `"synthetic"` (illustrative demo data)
and `null` when `isDemo` is false — ADR-021.

`Not available` (no defensible source) and `Not modelled` (deliberately not computed, e.g. cost the user did
not enter) are distinct `reasonCode` values so the UI copy is generated, never improvised.

---

## 2. Read endpoints

### `GET /api/air-quality`

Current conditions + band for one coarse area.

| Query    | Type                       | Default     | Notes                             |
| -------- | -------------------------- | ----------- | --------------------------------- |
| `area`   | enum `mumbai` (extensible) | `DEMO_AREA` | Never lat/lon from the client     |
| `window` | `current \| 24h`           | `current`   | `24h` returns the forecast series |

**200**

```json
{
  "data": {
    "area": { "id": "mumbai", "label": "Mumbai", "resolution": "regional model grid" },
    "pollutant": "pm2_5",
    "concentration": { "kind": "modelled", "value": 86, "unit": "µg/m³", "...": "EvidenceValue" },
    "band": {
      "ordinal": 3,
      "nameKey": "moderate",
      "basis": "CPCB PM2.5 concentration category",
      "indicative": true,
      "averaging": {
        "reference": "24-hour",
        "forecast": "three-hourly",
        "limitationCode": "cpcb_24h_reference_3h_forecast"
      }
    },
    "forecast": [{ "at": "2026-11-20T12:00:00Z", "concentration": { "...": "EvidenceValue" } }]
  },
  "meta": {
    "generatedAt": "…",
    "dataKind": "modelled",
    "isDemo": true,
    "sources": ["open-meteo-cams", "cpcb-naqi"],
    "confidence": "medium",
    "freshness": "fresh"
  }
}
```

`resolution` is a free-text field until Phase 1 verifies the provider's actual grid cell size against a
real response; until then the API must return `"regional model grid"` and the UI must never print a
kilometre figure (see `docs/DATA_SOURCES_AND_LICENSING.md` §3).

`400 INVALID_INPUT` for an unknown area. `503 PROVIDER_UNAVAILABLE` / `504 PROVIDER_TIMEOUT` with
`retryable: true`.

**As built (Phase 2.1, `app/api/air-quality/route.ts`).** The route projects the same view model the Today
page renders, so the screen and the API cannot disagree.

| Behaviour         | Value                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Data source       | `AIR_QUALITY_PROVIDER=open-meteo` (default) serves the live Open-Meteo model; `demo` forces the synthetic fixture; a development `?scenario=` always uses the fixture                                                                                                                                                                                                                                                                                                                                                     |
| `area`            | `mumbai` only; anything else → `400 INVALID_INPUT` with the served id in `detail`                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `window`          | `current` → `forecast: []`; `24h` → the fixture's six points                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Unknown query key | `400` (strict object; no silent ignore)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `band`            | `{ ordinal, nameKey, basis: "CPCB PM2.5 concentration category", indicative: true, averaging: { reference, forecast, limitationCode, disclosure } }` — `ordinal` is a **category position 1–6**, not a NAQI index value; `nameKey` is a key, not English prose, so the client localises it. `averaging.forecast` is `"three-hourly"` for the fixture and `"hourly model"` for live data, with the matching limitation code (`cpcb_24h_reference_3h_forecast` / `cpcb_24h_reference_hourly_model`) and disclosure sentence |
| Cache             | `cache-control: no-store` on every response, success or error: a sample value must never be cached as a reading                                                                                                                                                                                                                                                                                                                                                                                                           |
| Provider failure  | The synthetic fixture stands in as `dataMode: "demo_fallback"` with `meta.fallbackFrom = { providerId, reason }`; only if that also fails is `503 AIR_QUALITY_UNAVAILABLE` returned. A failed refresh is never reported as live                                                                                                                                                                                                                                                                                           |
| `meta`            | `generatedAt`, `dataKind`, `isDemo`, `demoProvenance`, `dataMode`, `fallbackFrom`, `fixtureId`, `observationId`, `observedAt`, `retrievedAt`, `sources`, `confidence`, `provider`, `location`, `freshness`, `clock`, `usableForCurrentGuidance`                                                                                                                                                                                                                                                                           |

#### Live provider fields (added with the Open-Meteo integration)

`dataMode` is the transport fact and is never inferred by a client from `isDemo`:

| `dataMode`      | Meaning                                                     |
| --------------- | ----------------------------------------------------------- |
| `live`          | Fetched from Open-Meteo for this request                    |
| `cached`        | A provider response served from the 30-minute server cache  |
| `demo`          | The synthetic fixture, by configuration                     |
| `demo_fallback` | The synthetic fixture, **because** the live provider failed |

When the provider answered, four extra groups appear in `data`. Each stays separate and none of them
feeds the band or a recommendation:

```jsonc
"pollutants": [
  { "code": "pm2_5", "value": 55.5, "unit": "μg/m³", "kind": "modelled", "interval": "1 h mean" }
  // one entry per requested pollutant; `value: null` means the provider returned null
],
"providerIndices": [
  { "code": "us_aqi", "value": 189, "unit": "USAQI", "standard": "United States Air Quality Index",
    "authority": "US Environmental Protection Agency breakpoints", "isCpcb": false }
  // european_aqi is a separate value with its own standard; never merged, never converted
],
"providerIndexDisclosure": "US AQI and European AQI are the provider's own indices … neither is the Indian CPCB National Air Quality Index …",
"location": { "areaId": "mumbai", "latitude": 19.099998, "longitude": 72.90001,
              "timezone": "Asia/Kolkata", "resolution": "model grid cell (city centre)" },
"attribution": { "label": "Air-quality data by Open-Meteo", "url": "https://open-meteo.com/",
                 "termsUrl": "https://open-meteo.com/en/terms" }
```

Units are the provider's own strings (`μg/m³` with U+03BC, `USAQI`, `EAQI`), preserved verbatim.
Concentrations are never clamped, zero-filled, inferred from another pollutant, or scaled. `forecast`
(`window=24h`) is the provider's **hourly** PM2.5 series and is distinct from the
current model hour, which is carried by `observedAt`.

### 2.1 Freshness (Phase 2.2)

The provider returns an observation; the application service computes freshness from `observedAt` and an
effective time **on every request** (ADR-025). The thresholds are the documented ones plus a proposed expiry:

| State         | Age of `observedAt` | What the API serves                                                                                                                                                                             |
| ------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fresh`       | `< 2 h`             | Value, band, forecast (with `window=24h`)                                                                                                                                                       |
| `aging`       | `2 h – 6 h`         | Same, plus `meta.freshness.state: "aging"`                                                                                                                                                      |
| `stale`       | `6 h – 24 h`        | Same, plus `meta.freshness.state: "stale"`                                                                                                                                                      |
| `expired`     | `≥ 24 h`            | **No current value**: `concentration.state: "absent"`, `band: null`, `forecast: []`, `usableForCurrentGuidance: false`. The sample is returned once, clearly labelled, as `data.recordedSample` |
| `unavailable` | no observation      | `503` problem+json, `code: "AIR_QUALITY_UNAVAILABLE"`, typed `reason`, **no value anywhere in the body**                                                                                        |

```jsonc
// meta.freshness (every 200)
{ "state": "fresh", "ageMs": 3600000, "ageBucket": { "unit": "hours", "value": 1 },
  "observedAt": "2026-11-20T08:00:00.000Z", "effectiveAt": "2026-11-20T09:00:00.000Z",
  "basis": "scenario", "policyVersion": "2026-11-24.1", "reason": null }

// meta.clock — where "now" came from
{ "basis": "scenario", "effectiveAt": "…", "anchorAt": "…", "offsetMs": 0, "simulated": true }
```

A `scenario` clock basis means the sample declares the moment it depicts; the API never rewrites
`observedAt`/`retrievedAt` to make a sample look new. `basis: "real"` is what a live provider will use.

`GET /api/air-quality/forecast` is not implemented yet; `window=24h` carries the same data.

### 2.2 Development scenarios

`?scenario=fresh|aging|stale|expired|unavailable` moves **only the clock** (or, for `unavailable`, selects a
provider that always fails). The fixture, its timestamps and its value never change — which is exactly why
the freshness label cannot be faked by a response. The parameter is absent from the production schema, so a
production request receives `400 INVALID_INPUT` for an unknown key.

### `GET /api/air-quality/forecast`

`?area=mumbai&hours=24` → `{ data: { points: [...] }, meta }`. Same error contract.

### `GET /api/community/brief` (Slice 3.3, as built)

Read-only. `?area=mumbai` (the only area in this build) → the same brief `/community` renders.

| Aspect             | As shipped                                                                                                                                                |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Method             | `GET`, no body, no cookie read, no profile, no stored selection                                                                                           |
| Query              | `area` defaults to `mumbai` and is a closed enum; any other value or an unknown key → `400 INVALID_INPUT`                                                 |
| Caching            | `cache-control: no-store` on every response, including `400`, `429` and `503`                                                                             |
| Guard              | shared fixed-window limiter (30/min per process, bucket `community-brief`); `429 RATE_LIMITED` + `retry-after`, plus `x-ratelimit-*` headers on successes |
| Dev hook           | `?scenario=fresh\|aging\|stale\|expired\|unavailable`, compiled out in production (unknown key → 400)                                                     |
| Success            | `{ data: CommunityBrief, meta: CommunityMeta }`                                                                                                           |
| Unavailable source | `503 COMMUNITY_SOURCE_UNAVAILABLE` (no `data`, `usableForCurrentGuidance: false`)                                                                         |
| Unexpected failure | `500 INTERNAL_ERROR`, no stack trace, no fallback value                                                                                                   |

`data` is validated by `communityBriefSchema` (`.strict()`): `area`, `coverage`, `trend`, the eight-action
library, `selection {min:2,max:3}`, `guidanceOnly:true`, `freshness`, `currency` and unique limitation codes.
Provenance for the first published point is attached as a typed `EvidenceValue`, so `EvidenceBar` renders it
unchanged.

```json
{
  "data": {
    "schemaVersion": 1,
    "area": { "id": "mumbai", "label": "Mumbai" },
    "coverage": {
      "scope": "regional-model-grid",
      "resolution": "regional model grid",
      "horizonHours": 12,
      "periods": "1 h mean",
      "modelRun": "2026-11-20T09:00:00.000Z",
      "hasStations": false,
      "stationsConfigured": 0,
      "forecastNotObserved": true
    },
    "trend": {
      "state": "present",
      "unit": "µg/m³",
      "interval": "1 h mean",
      "stepHours": 3,
      "horizonHours": 12,
      "points": [{ "at": "2026-11-20T09:00:00.000Z", "value": 58 }]
    },
    "actions": [
      {
        "id": "household/kitchen-exhaust-when-cooking",
        "tier": "household",
        "season": "all-year",
        "titleKey": "community.action.kitchenExhaust.title",
        "whyKey": "community.action.kitchenExhaust.why",
        "sourceId": "epa-indoor-air",
        "citation": "… https://www.epa.gov/…"
      }
    ],
    "selection": { "min": 2, "max": 3 },
    "guidanceOnly": true,
    "freshness": "fresh",
    "currency": "current",
    "limitationCodes": [
      "forecast_not_observation",
      "regional_not_ward",
      "no_stations_configured",
      "three_hourly_forecast",
      "cpcb_24h_reference_3h_forecast"
    ]
  },
  "meta": {
    "generatedAt": "…",
    "dataKind": "modelled",
    "isDemo": true,
    "demoProvenance": "synthetic",
    "fixtureId": "…",
    "area": { "id": "mumbai", "label": "Mumbai", "resolution": "regional model grid" },
    "sources": ["synthetic-demo-cams-shape", "cpcb-pm25-concentration"],
    "provider": { "id": "fixture", "label": "…", "clockMode": "scenario", "isLive": false },
    "freshness": { "…": "…" },
    "clock": { "…": "…" },
    "coverage": {
      "horizonHours": 12,
      "periods": "1 h mean",
      "modelRun": "…",
      "hasStations": false
    },
    "trendUsable": true
  }
}
```

The trend is **published points only** — five three-hourly values inside a 12-hour window. There is no
resampling, no interpolation, no hourly curve, and no station field anywhere in the response. When the sample is
expired the endpoint still answers `200`, with `trend: { state: "absent", reason: "observation_expired" }` and
`currency: "expired"`: the values are never served as current. When the provider cannot answer at all it is
`503`, because there is no observation to describe.

Implementation: `src/contracts/community.ts` (schema + closed vocabularies), `src/domain/community.ts`
(`buildCommunityBrief`, `formatShareSummary`), `src/services/community.ts`, `app/api/community/brief/route.ts`,
`src/lib/rate-limit.ts`, `src/contracts/community-view.ts` (wire `meta` type). The screen and the JSON read one
service, so they cannot disagree about coverage, freshness or the window.

---

## 3. Deterministic compute endpoints

These exist so the server owns the rules and the client cannot invent a number.

### `POST /api/journey/compare`

> **Implemented in Phase 3.2-b** (`app/api/journey/compare/route.ts` → `src/services/journey.ts` →
> `compareJourneys` in `src/domain/journey.ts`). The authoritative shapes are `src/contracts/journey.ts`
> (input/output) and `src/contracts/journey-view.ts` (`meta`, and the pre-comparison context the page
> renders). The response is a projection of the same service call the screen makes, so page and API cannot
> disagree.

```json
{
  "distanceKm": 6.4,
  "minutes": 28, // optional; without it exposure is absent
  "modes": ["walk", "bus"], // 2–4 unique, from the seven canonical modes
  "departureAt": "2026-11-20T14:30:00+05:30", // ISO 8601 with an explicit offset
  "fares": { "bus": 12 } // optional, INR, user-provided only
}
```

**200** → `{ data: JourneyCompareOutput, meta }`, where the output carries `exposure` **once** for the journey
(with `scope: "journey"`, `bandOrdinal` 1–6, `bandIndicative: true` and its anchor's `at`, `localDate`,
`localTime`), `modes[].emissions`,
`modes[].cost`, `pairs[]`, `minutes` + `durationSource: "user-provided"`, `formula` and `limitationCodes`.
There is **no** per-mode exposure and **no** `totalEnteredCostInr`.

Design rules this endpoint inherits and cannot relax:

- **Canonical modes are exactly** `walk`, `cycle`, `two-wheeler`, `bus`, `train`, `metro`, `car` (OD-3.4).
  There is no second vocabulary and no aliasing; a household travel answer preselects one of these by an
  explicit 1:1 table.
- **`departureAt` is an instant, not an hour.** It must carry an explicit offset (`Z` or `±HH:MM`); the engine
  selects the single nearest 3-hourly forecast point by **absolute time difference**, breaks a tie with the
  earlier timestamp, never wraps across dates and never interpolates or extrapolates. A departure outside the
  forecast's coverage returns `reason: "outside_forecast_coverage"`; inside coverage, a nearest point further
  than **`MAX_ANCHOR_DISTANCE_MINUTES = 90`** (a sparse series) returns `reason: "forecast_gap"`. The 3-hourly
  resolution is stated as a limitation code on every response.
- **`exposureScope: "journey"`** marks exposure as journey-level: it is stated once, outside the mode rows,
  because the forecast is regional. A per-mode exposure difference does not exist and cannot be expressed.
  The band is an **indicative** CPCB PM2.5 reference category (`bandBasis`), never an AQI index and never an
  official CPCB category: its 24-hour breakpoints are applied to a three-hourly forecast value
  (`cpcb_24h_reference_3h_forecast`).
- **`emissions` is `{ state: "unavailable", reason: "no_verified_factor" }` for all seven modes.** No class,
  no kg, no zero for walking or cycling.
- **`cost` is `{ state: "provided", amountInr }` only where a fare was sent**, otherwise
  `{ state: "not-modelled" }`. Nothing is inferred from distance, and no default fare exists. Fares of
  alternative modes are never summed: a "total trip cost" would describe a journey nobody takes.
- **No score, rating, winner or recommendation field exists** in either schema (both are `.strict()`), so the
  response cannot rank modes even if a client asks for it.
- The body carries no household object, no name, no fine location and no identifier; an unknown key is a
  `400`.

**Implementation notes (Phase 3.2-b).**

| Aspect             | Behaviour                                                                                                                                                                                                                                                                                                    |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Method             | `POST` only. There is no `GET`: the comparison depends on the departure instant and is never cached.                                                                                                                                                                                                         |
| Body               | Strict Zod (`journeyCompareInputSchema`). Date-only or offset-less `departureAt`, 1 or 5 modes, duplicate modes, `distanceKm` outside 0.1–100, `minutes` outside 0–720 or fractional, a fare outside ₹0–₹10,000, malformed JSON or any unknown property → `400` with `code: "INVALID_INPUT"` and `issues[]`. |
| Forecast           | Loaded server-side from the same fixture snapshot the Today page uses. The client cannot send a forecast, anchor, band, threshold, freshness label or household profile — there is no field for them.                                                                                                        |
| Anchor             | Chosen by the domain from `departureAt`: nearest published point by absolute difference, tie → earlier, no interpolation or extrapolation, `> 90` min → `forecast_gap`.                                                                                                                                      |
| Cache              | Every response (including `400`/`503`) is `cache-control: no-store`.                                                                                                                                                                                                                                         |
| Success            | `200` `{ data, meta }`. `meta.forecast.coverage` carries the published window in UTC plus `from/toLocalDate` and `from/toLocalTime` (India); `meta.exposureUsable` is `false` whenever the exposure is a typed absence.                                                                                      |
| Source unavailable | `503` `code: "JOURNEY_SOURCE_UNAVAILABLE"`, `exposureUsable: false`, `isDemo: true`, no `data`, no category, no fallback number.                                                                                                                                                                             |
| Period unknown     | `503` `code: "JOURNEY_METADATA_UNAVAILABLE"` — the source did not state the measurement period of its points, so no 24-hour reference can be applied.                                                                                                                                                        |
| Unexpected failure | `500` `code: "INTERNAL_ERROR"`, no stack trace and no provider internals. `503` is reserved for a source that cannot answer (`JOURNEY_SOURCE_UNAVAILABLE`, `JOURNEY_METADATA_UNAVAILABLE`); an application bug is a server fault, not unavailability.                                                        |
| Dev hook           | `?scenario=fresh\|aging\|stale\|expired\|unavailable`, validated against a strict query schema; unknown values are `400` and the hook is compiled out in production (R-9).                                                                                                                                   |
| Privacy            | No account, no identifier, no coordinates and no household answer in the body; the request is one trip.                                                                                                                                                                                                      |

### `POST /api/indoor/plan`

> **SUPERSEDED (Phase 3.1-a, ADR-028).** This route **will not be built.** The indoor plan is computed on the
> device by `buildIndoorPlan()` in `src/domain/indoor.ts` from `data/reference/indoor-actions.json` plus the
> household answers already in `localStorage`. Sending household enums to a server to receive advice that a pure
> function produces locally would create the personalisation state ADR-026 forbids for no benefit. The shapes
> below are kept only as the record of what was rejected; the shipped output type is `indoorPlanSchema`.

```json
{
  "kitchenExhaust": "sometimes",
  "hasPurifier": false,
  "indoorSources": ["incense"],
  "sensitiveMember": "yes",
  "room": { "lengthM": 4.0, "widthM": 3.0, "heightM": 2.8 }
}
```

**200** → `{ data: { groups: [ { tier: "free"|"low-cost"|"equipment", actions: [ { id, title, why, evidenceIds[], effort, minutes, sourceId } ] } ], notice: "…no indoor sensor…" }, meta }`

> **Phase 2.4 note.** Plan check state has **no endpoint** either. `bw.v1.plan.<date>` is written and read by the
> client only (ADR-027). No route accepts an `itemId`, a status or a date, no cookie or header carries one, and
> `/api/air-quality` is unchanged: the same numbers are returned whether or not anything is marked done.

> **Phase 2.3 note.** The household profile has **no endpoint**: it is read on the client from
> `localStorage` and never sent (ADR-026). The `/api/indoor/*` routes above remain unimplemented plans; when
> one is built, the request body is the only place household values may appear, it must use the stored enums
> (`sensitiveMember`, not a children flag), and the response must not echo them back.

### `POST /api/indoor/purifier-sizing`

> **SUPERSEDED (Phase 3.1-a, ADR-028).** Also not built. `sizePurifier({ room, ach })` runs in the browser from
> values that exist only for the visit. A missing or invalid room returns `state: "unavailable"` with
> `missing: "room-dimensions"` (a typed absence), not `422`, and the arithmetic never leaves the device.

```json
{ "room": { "lengthM": 4.0, "widthM": 3.0, "heightM": 2.8 }, "ach": 4.9 }
```

**200** → `{ data: { volumeM3: EvidenceValue, ach: EvidenceValue, requiredCadr: EvidenceValue, formula: "CADR (m³/h) = volume (m³) × ACH", assumptions: ["…"] }, meta }`

`422 INVALID_INPUT` when a dimension is missing or ≤ 0 → the client must render `Not available`, never 0.

---

## 4. AI endpoints

### 4.0 `POST /api/ai/copilot` (as built in Phase 3.7 — one JSON response, two scopes)

AI-2: the conversation screen. **One request, one complete response.** OD-3.12 withdrew SSE, so there is no stream,
no `text/event-stream`, no partial frame, no pseudo-streaming and no typing animation: the client validates the whole
document before it renders a character of it, and `answer` is `null` until it does.

**Request** (`.strict()`; an unknown key is `400 INVALID_INPUT`, including `aiEnabled`, `mode`, `factsId` and any
field that could carry a reading):

```json
{
  "question": "Why is the band moderate this evening?",
  "scope": "today" | "community",
  "language": "en" | "hi",
  "style": "plain" | "standard",
  "history": [
    { "role": "user", "text": "…up to 2,000 characters…" }
  ],
  "household": {
    "sensitiveMember": true,
    "indoorCombustion": false,
    "hasPurifier": false,
    "kitchenExhaust": "sometimes",
    "focus": "outdoor"
  }
}
```

- `question` is **2–500** characters. `scope` defaults to `today`, `language` to `en`, `style` to `standard`,
  `history` to `[]`.
- `scope` is the allowlist from OD-3.13: **`today`** or **`community`**. `indoors` and `journeys` are rejected with
  `400` rather than narrowed to Today — both would need facts only the browser holds (ADR-028), and a client-supplied
  fact is the one thing this boundary has never allowed (ADR-036).
- `history` is **user-role only** (OD-3.14, R-67): at most **six** entries, each ≤ 2,000 characters, `role` is the
  literal `"user"`, and `.strict()` rejects an extra key. An entry with `role:"assistant"` is `400 INVALID_INPUT`
  before any bundle is built — text the app appears to have written is the most persuasive context a model can
  receive, so it is never accepted as context. The current question is separate.
- `household` is optional, closed-enum and **absent** unless both consent switches were on. Presence is the
  assertion; it is never echoed in a response, never cached and never logged.

**Success** (200, `no-store`) — evidence derives server-side, per scope:

| Scope       | Evidence supplied                                                                                           |
| ----------- | ----------------------------------------------------------------------------------------------------------- |
| `today`     | `aq.current`, `band.current`, `aq.peak`, `aq.cleanest` + the plan's `rule.*` ids                            |
| `community` | `aq.current`, `band.current`, `community.trend`, `community.coverage`, `community.stations` (no plan rules) |

```json
{
  "workflow": "copilot",
  "scope": "today",
  "generated": false,
  "fallbackUsed": true,
  "meta": { "generated": false, "fallback": true, "model": null, "promptVersion": "v2" },
  "answer": null,
  "fallback": {
    "kind": "fallback",
    "workflow": "copilot",
    "code": "AI_DISABLED",
    "language": "en",
    "reason": "The AI narrator is switched off in this build, so this is the plain-language version.",
    "body": "The answer below is drawn from the current today view and the cited guidance.",
    "limitation": "Deterministic text written by this app's own rules. No model output was used.",
    "evidenceIds": ["aq.current", "band.current", "aq.peak", "aq.cleanest", "rule.…"],
    "generated": false,
    "fallback": true,
    "model": null,
    "promptVersion": "v2"
  },
  "failureCode": "AI_DISABLED",
  "code": "AI_DISABLED",
  "retryable": false,
  "bundleId": "0123456789abcdef0123456789abcdef"
}
```

A generated answer replaces `answer` with the Copilot contract (`directAnswer` 20–400 chars, `why` ≤ 4 lines,
`limitation` ≤ 200, `evidenceIds` ⊆ bundle) and sets `generated:true`, `fallbackUsed:false`, `meta.model`. A refusal
sets `answer:{ refusal:{ reason, redirects:[…, …] } }` with exactly two redirects.

| Failure                                                                                                                                               | Status  | Shape                                                                                                           |
| ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------- |
| Unknown key, question <2 or >500, bad enum, unsupported scope, assistant-role history, seven history entries, entry >2,000 chars, bad household shape | 400     | `{ type:"about:blank", title, status, code:"INVALID_INPUT", detail, retryable:false }` — no answer, no fallback |
| 7th request inside a minute (bucket = workflow)                                                                                                       | 429     | problem envelope with `code:"RATE_LIMITED"`, `Retry-After` header, and the deterministic fallback attached      |
| AI disabled, timeout, provider unavailable, invalid output, guard rejection, empty answer                                                             | **200** | deterministic fallback, `fallbackUsed:true`, precise `failureCode`, `retryable`                                 |
| No current observation, or an expired community brief                                                                                                 | **200** | fallback with `code:"AIR_QUALITY_UNAVAILABLE"`, `bundleId:null`                                                 |

Copilot answers `200` for handled failures (ADR-035/ADR-034): a question the reader typed deserves an explicit
answer-shaped result. Only a rejected request (`400`) and the local rate guard (`429`) are transport errors.

**Built in 3.8:** see §4.2 (`POST /api/ai/indoor-coach`). **Deferred:** `POST /api/ai/what-if` (3.9); its contract
already exists as a Zod schema in `src/contracts/ai/`, so the route is transport work, not design work. `GET` is not
exported on any AI route.

### 4.1 `POST /api/ai/briefing` (as built in Phase 3.6 — one JSON response)

AI-1: Today's four-part briefing. **One request, one complete response** — OD-3.7 forbids SSE here, so there is no
stream, no partial frame, no client-side streaming state, and the UI renders nothing from a response it has not
validated in full.

**Request** (`.strict()`; an unknown key is `400 INVALID_INPUT`, including `aiEnabled`, `mode`, `scope`):

```json
{
  "factsId": "e3b0c44298fc1c14 9afbf4c8996fb924…",
  "language": "en" | "hi",
  "style": "plain" | "standard",
  "household": {
    "sensitiveMember": true,
    "indoorCombustion": false,
    "hasPurifier": false,
    "kitchenExhaust": "sometimes",
    "focus": "outdoor"
  }
}
```

- `factsId` is issued by the Today page (`briefingFactsId(view)`): a hash of the fixture id, area, effective time,
  pollutant, value, band, peak, cleanest window and plan rule ids. The route recomputes it from its own
  `getTodayResult` view and answers **`400`** if it does not match — a facts id from another day, another area or
  another observation is never narrated.
- `household` is optional, closed-enum and **absent** unless the reader turned both consent switches on in their own
  browser. Presence is the assertion; the server never invents it, never stores it and never echoes it.
- The client cannot submit a concentration, band, freshness, threshold, source id or rule definition: there is no
  field for one.

**Success** (200, `no-store`) — evidence and rules derive server-side from the same view the screen renders:

```json
{
  "workflow": "briefing",
  "generated": false,
  "fallbackUsed": true,
  "meta": { "generated": false, "fallback": true, "model": null, "promptVersion": "v1" },
  "answer": null,
  "fallback": {
    "kind": "fallback",
    "code": "AI_DISABLED",
    "workflow": "briefing",
    "language": "en",
    "...": "…"
  },
  "failureCode": "AI_DISABLED",
  "code": "AI_DISABLED",
  "retryable": false,
  "bundleId": "0123456789abcdef0123456789abcdef",
  "factsId": "e3b0c44298fc1c14 9afbf4c8996fb924…"
}
```

A generated answer replaces `answer` with the four-part contract (`summary` ≤ 480 chars, `meaning` ≤ 240,
`actions` 1–3 each bound to a supplied `ruleId`, one `limitation`, `evidenceIds` ⊆ bundle) and sets
`generated:true`, `fallbackUsed:false`, `meta.model`.

| Failure                                                                                                            | Status  | Shape                                                                           |
| ------------------------------------------------------------------------------------------------------------------ | ------- | ------------------------------------------------------------------------------- |
| Unknown key, missing/mismatched `factsId`, bad enum, bad household shape                                           | 400     | problem envelope, `code:"INVALID_INPUT"`, no answer and no fallback             |
| 7th request inside a minute, or the daily budget is spent                                                          | 429     | problem envelope, `code:"RATE_LIMITED"`, plus `Retry-After`                     |
| AI disabled, timeout, invalid output, unknown evidence, numeric or unit mismatch, empty answer, source unavailable | **200** | the deterministic fallback with `fallbackUsed:true` and the precise reason code |

Briefing answers `200` for handled failures on purpose: the reader asked for an explanation of a screen that is
already complete without it, so an HTTP error would suggest the screen is broken. Copilot keeps its own statuses
(a question the reader typed deserves an explicit "not attempted"). See ADR-034.

### 4.2 `POST /api/ai/indoor-coach` (as built in Phase 3.8 — original inputs only)

AI-3: explains the indoor plan that `/indoors` already shows. One request, one complete JSON document — the same
transport rule as the other two workflows (OD-3.12). The body carries **original inputs**, never a plan: the route
recomputes with `buildIndoorPlan`, so no client-supplied action id, tier, CADR, size or room can become evidence
(ADR-037, OD-3.17).

**Request** (`.strict()`; an unknown key is `400 INVALID_INPUT` — including `plan`, `actions`, `priorityOrder`,
`room`, `roomDimensions`, `volumeM3`, `cadr`, `ach`, `household`, `factsId`, `aiEnabled` and `mode`):

```json
{
  "language": "en" | "hi",
  "style": "plain" | "standard",
  "inputs": {
    "kitchenExhaust": "yes" | "sometimes" | "no",
    "hasPurifier": true,
    "indoorSources": ["incense", "mosquito-coils"],
    "sensitiveMember": "yes" | "no" | "prefer-not-to-say",
    "hvac": "yes" | "no"
  }
}
```

- `inputs` is `indoorInputSchema` **verbatim**: closed enums, unique sources, `"none"` exclusive, and `sensitiveMember`
  / `hvac` optional so "unanswered" is never coerced to "no".
- **There is no field for a room dimension, a volume, a CADR or an ACH value** (OD-3.16). The reader's sizing inputs
  stay in their browser; the coach explains the method and the documented 4.9 ACH default, and says that a changed rate
  belongs to the calculator.
- No consent field and no household object: the plan's inputs _are_ the household answers, and the client sends them
  only when both consent switches are on (OD-3.20). Presence is the assertion.

**Success** (200, `no-store`):

```json
{
  "workflow": "indoor-coach",
  "generated": false,
  "fallbackUsed": true,
  "meta": { "generated": false, "fallback": true, "model": null, "promptVersion": "v2" },
  "answer": null,
  "fallback": {
    "kind": "fallback",
    "code": "AI_DISABLED",
    "workflow": "indoor-coach",
    "language": "en",
    "...": "…"
  },
  "failureCode": "AI_DISABLED",
  "code": "AI_DISABLED",
  "retryable": false,
  "bundleId": "0123456789abcdef0123456789abcdef",
  "planSummary": { "actionCount": 9, "bundleActions": 6, "actionIds": ["free-smoke-outdoors", "…"] }
}
```

Evidence supplied, all derived from the recomputed plan: `indoor.<slug>` for at most **six** actions in plan order, the
matching `rule.<slug>` items (`period:"indoor"`), `indoor.sizing-ach` (4.9, no unit), `indoor.sizing-method`
(categorical), and `band.current` **only** when the Today view is current (OD-3.19). A generated answer replaces
`answer` with `indoorCoachAnswerSchema` (`opening`, `priorityOrder`, `steps`, `limitation`, `evidenceIds`), where
`priorityOrder` must be a multiset permutation of `steps[].ruleId` and every rule id must exist in the bundle.

| Failure                                                                                                 | Status  | Shape                                                                                   |
| ------------------------------------------------------------------------------------------------------- | ------- | --------------------------------------------------------------------------------------- |
| Unknown key, bad enum, empty / duplicate / `none`-mixed sources, any room / size / plan field           | 400     | problem envelope, `code:"INVALID_INPUT"`                                                |
| 7th request inside a minute                                                                             | 429     | problem envelope, `code:"RATE_LIMITED"`, `Retry-After`, deterministic fallback attached |
| AI disabled, timeout, invalid output, `priority_mismatch`, `evidence_unknown`, numeric or unit mismatch | **200** | deterministic fallback, `fallbackUsed:true`, precise `failureCode`                      |
| Today's view expired or unavailable                                                                     | **200** | still a real indoor answer — the band item is simply absent (OD-3.19)                   |

### 4.3 `POST /api/ai/what-if` (as built in Phase 3.9 — two original inputs only)

AI-4: explains what changed between two journey comparisons. One request, one complete JSON document (OD-3.12). The
body carries **two original input sets** — `previous` and `current` — never a comparison, a delta or a score. The route
recomputes both with the same `compareJourneys` the `/journeys` screen already used, from **one provider and one
clock**, so the two states cannot come from two different forecasts (ADR-038, OD-3.22).

**Request** (`.strict()`; an unknown key is `400 INVALID_INPUT` — including `comparison`, `output`, `delta`,
`exposure`, `emissions`, `fareDifference`, `summary`, `score`, `ranking`, `winner`, `recommended`, `household`,
`factsId`, `aiEnabled`):

```json
{
  "language": "en" | "hi",
  "style": "plain" | "standard",
  "previous": { "distanceKm": 4.2, "minutes": 30, "modes": ["walk", "bus"],
                "departureAt": "2026-11-20T14:30:00+05:30", "fares": { "bus": 20 } },
  "current":  { "distanceKm": 4.2, "minutes": 30, "modes": ["walk", "bus"],
                "departureAt": "2026-11-20T17:30:00+05:30", "fares": { "bus": 25 } }
}
```

- `previous` and `current` are `journeyCompareInputSchema` **verbatim**: closed modes, 2–4 unique, an offset-carrying
  departure instant, optional duration and optional per-mode fares. "Not modelled" is never `0`.
- **The two distances must be equal** (OD-3.25). A different distance is `400` with
  `detail:"previous and current must describe the same distance"` — two different trips are not a what-if.
- No consent field and no household object: the workflow needs no household data, so the client asserts only
  `aiNarration` consent by sending the request. Presence is the assertion (ADR-030 pattern).

**Success** (200, `no-store`):

```json
{
  "workflow": "what-if",
  "generated": false,
  "fallbackUsed": true,
  "meta": { "generated": false, "fallback": true, "model": null, "promptVersion": "v2" },
  "answer": null,
  "fallback": {
    "kind": "fallback",
    "code": "AI_DISABLED",
    "workflow": "what-if",
    "language": "en",
    "...": "…"
  },
  "failureCode": "AI_DISABLED",
  "code": "AI_DISABLED",
  "retryable": false,
  "bundleId": "f05dba83b71cf156fd8d74672946e22c",
  "comparisonSummary": {
    "sameDistance": true,
    "changed": ["departureAt", "fares"],
    "previous": {
      "departureLocalTime": "14:30",
      "minutes": 30,
      "exposure": {
        "state": "present",
        "bandOrdinal": 2,
        "anchorValue": 58,
        "anchorUnit": "µg/m³",
        "…": "…"
      },
      "emissions": { "state": "unavailable", "reason": "no_verified_factor" },
      "costs": [
        { "mode": "walk", "state": "not-modelled" },
        { "mode": "bus", "state": "provided", "amountInr": 20 }
      ]
    },
    "current": { "departureLocalTime": "17:30", "…": "…" },
    "forecast": {
      "effectiveAt": "2026-11-20T09:00:00.000Z",
      "interval": "1 h mean",
      "isDemo": true,
      "fixtureId": "mumbai-synthetic-2026-11-20T09Z"
    }
  }
}
```

`comparisonSummary` is **server-owned and schema-validated** before it is returned: both states, the same-distance flag,
what changed (the closed `departureAt | modes | fares | minutes` set), whether each state's exposure is present or
absent **with its reason**, the categorical emissions absence, the cost evidence a reader actually entered, and the one
forecast both states were read from. It contains no score, no ranking, no winner, no percentage and no saving.

Evidence supplied, all derived from the two recomputed comparisons: `journey.departure.{a,b}`,
`journey.exposure.{a,b}` (the anchor concentration in `µg/m³`, or a categorical absence with its reason),
`journey.band.{a,b}` (category name, never a number), `journey.emissions.{a,b}` (**categorical, `no_verified_factor`,
never numeric and never `0`**), `journey.minutes.{a,b}` when the reader stated a duration,
`journey.cost.<mode>.{a,b}` only for a mode with a fare, and `journey.exposure-delta.a` when both states have an anchor.
A generated answer replaces `answer` with `whatIfAnswerSchema` (`headline`, `tradeoffs` **exactly three** with one
sentence per dimension, `caveat`, `evidenceIds`), and the guard also rejects a _sentence_ that asserts a universal
verdict (`universal_verdict`, OD-3.24).

| Failure                                                                                                           | Status  | Shape                                                                                                      |
| ----------------------------------------------------------------------------------------------------------------- | ------- | ---------------------------------------------------------------------------------------------------------- |
| Unknown key, bad enum, 1 / 5 / duplicate modes, offset-less departure, out-of-range fare, **different distances** | 400     | problem envelope, `code:"INVALID_INPUT"`                                                                   |
| 7th request inside a minute                                                                                       | 429     | problem envelope, `code:"RATE_LIMITED"`, `Retry-After`, deterministic fallback attached                    |
| AI disabled, timeout, invalid output, wrong dimension set, `universal_verdict`, numeric or unit mismatch          | **200** | deterministic fallback, `fallbackUsed:true`, precise `failureCode`                                         |
| Either comparison cannot be described by the source (no observation, forecast metadata)                           | **200** | deterministic fallback, `failureCode:"AIR_QUALITY_UNAVAILABLE"`, `bundleId:null`, `comparisonSummary:null` |

There is no `GET`: a what-if is a computation over two inputs, not a resource. Every response is `no-store`, and the
rate guard's bucket is keyed by the workflow alone, so this workflow cannot spend the Copilot, briefing or indoor
budgets.
