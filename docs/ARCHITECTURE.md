# Architecture — BreatheWise AI 2.0

**Status:** Phase 0 proposal. Nothing in this document has been built; every version below is a
_verified registry version as of 2026-11-24_, not a memory.

---

## 1. Stack decision (verify, don't re-litigate)

The foundation is kept from our previous products because it is already known-good, secure and free:

| Layer                           | Choice                                                                       | Verified version (npm registry, 2026-11-24) | Licence    |
| ------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------- | ---------- |
| Framework                       | Next.js App Router, Turbopack                                                | `next@16.4.6`                               | MIT        |
| UI runtime                      | React                                                                        | `react@19.3.1`                              | MIT        |
| Language                        | TypeScript strict                                                            | `5.9.x`                                     | Apache-2.0 |
| Styling                         | Tailwind CSS v4 + CSS custom-property tokens                                 | `tailwindcss@4.3.5`                         | MIT        |
| Validation                      | Zod                                                                          | `zod@4.6.7`                                 | MIT        |
| Primitives                      | shadcn/ui on **Base UI**                                                     | `@base-ui/react@1.9.0`                      | MIT        |
| Charts                          | Recharts                                                                     | `recharts@3.11.1`                           | MIT        |
| Toasts                          | Sonner                                                                       | `sonner@2.0.8`                              | MIT        |
| Sheets                          | _deferred_ — not installed in Phase 1; route-based full-height screens + CSS | —                                           | —          |
| Command menu                    | _deferred_ — not needed until a searchable picker is implemented             | —                                           | —          |
| Number transitions              | _deferred_ — CSS/instant until an implemented interaction justifies it       | —                                           | —          |
| Motion                          | _deferred_ — CSS transitions only in Phase 1                                 | —                                           | —          |
| Icons                           | Lucide                                                                       | `lucide-react@1.78.0`                       | ISC        |
| Fonts                           | Geist Sans + Mono, self-hosted                                               | `geist@1.9.2`                               | OFL 1.1    |
| AI SDK                          | Google Gen AI SDK                                                            | `@google/genai@3.6.1`                       | Apache-2.0 |
| Unit/integration tests          | Vitest + Testing Library + jsdom                                             | `vitest@5.1.1`                              | MIT        |
| E2E + a11y                      | Playwright + `@axe-core/playwright`                                          | `1.65.1`                                    | Apache-2.0 |
| ORM (optional, not in MVP path) | Drizzle                                                                      | `drizzle-orm@0.45.4`                        | Apache-2.0 |
| Lint/format                     | ESLint 9 flat + Prettier 3                                                   | —                                           | MIT        |

**No database is required to run the product.** That is a feature (ADR-008), not a gap.

Rejected for the MVP: React Query (RSC + route handlers cover it), Zustand (React state + URL state are
enough; the household profile is one context), `ai`/Vercel AI SDK (adds a provider abstraction we already
own, and a second way to call Gemini), Prisma (a server DB we do not have), Framer-Motion **and** `motion`
(one motion library only), any paid or closed UI kit.

---

## 2. Architectural style

**Modular monolith.** One Next.js application, one deploy unit, strict internal boundaries:

```
┌──────────────────────────────────────────────────────────────┐
│  app/            routes, layouts, route handlers              │  presentation
├──────────────────────────────────────────────────────────────┤
│  features/*      screen composition, hooks, local state       │  presentation
├──────────────────────────────────────────────────────────────┤
│  components/ui   shadcn primitives (Base UI, owned code)      │  presentation
│  components/ds   design-system composites                     │
│  components/art  illustration wrapper + catalogue              │
│  components/ai   AI conversation surfaces                     │
├──────────────────────────────────────────────────────────────┤
│  services/*      orchestration, provider adapters, AI calls    │  application
├──────────────────────────────────────────────────────────────┤
│  domain/*        pure rules, calculations, evidence model      │  domain (no I/O)
├──────────────────────────────────────────────────────────────┤
│  contracts/*     Zod schemas shared by client, server, tests   │  boundary
└──────────────────────────────────────────────────────────────┘
data/fixtures/*    recorded provider payloads (demo mode)
public/illustrations/*  original SVG artwork, local, decorative   assets
```

**Boundary laws** (enforced by ESLint `no-restricted-imports` in Phase 1):

1. `domain/**` may import nothing from `components`, `app`, `services`, React or Next. It is pure,
   synchronous, deterministic and 100% unit-testable.
2. `services/**` may import `domain`, `contracts`, `lib`. It may not import React or components.
3. `components/**` may import `contracts`, `lib`, and design tokens. It may not import `services` or
   `data/fixtures` directly.
4. `app/api/**` may import `services`, `contracts`. Route handlers contain no business logic beyond
   parsing, authorising, calling a service and shaping a response.
5. Nothing outside `services/air-quality` and `services/ai` may know a provider's name.

Why not services/ microservices: one team, one deploy, no scale pressure, and the trust boundary we care
about (deterministic vs generative) is a _module_ boundary, not a network one. Recorded as ADR-001.

---

## 3. Runtime topology

```
Browser
  ├── RSC payload (server-rendered Today/Indoors/Journeys/Community)
  ├── client islands: forms, charts, composer, sheets
  └── fetch → /api/*   (same-origin, no CORS, no auth cookie)

Next.js server (Node runtime)
  ├── RSC data functions ──► services/air-quality ──► AirQualityProvider
  │                                                   ├── OpenMeteoProvider (live, if configured)
  │                                                   └── FixtureProvider  (recorded demo)
  ├── /api/ai/* (streaming) ──► services/ai ──► GeminiProvider (+ deterministic fallback)
  ├── in-process LRU cache (provider responses, 15 min) + HTTP cache headers
  └── no database, no queue, no cron
```

**Provider mode is explicit and never mixed:**
`AIR_QUALITY_PROVIDER = "demo" | "open-meteo"` (default `demo`). One request is served entirely by one
provider. `isDemo` is derived from the provider, not from the data. ADR-009.

**Rendering strategy**

- `/`, `/indoors`, `/journeys`, `/community`: server components fetch through services with
  `revalidate` 900 s, then hydrate interactive islands.
- `/copilot`: shell server-rendered, thread client-held in React state, one JSON answer per question from a route
  handler (OD-3.12 — no stream).
- All AI answers: `POST` + one JSON body (`application/json`), validated in full by `readCopilotEnvelope` before
  anything renders; `AbortController` cancels the browser request on Stop or unmount.

---

## 4. Folder structure (concrete)

```
urban-air-quality-assistant/
├── AGENTS.md  DESIGN.md  README.md  .env.example
├── app/
│   ├── layout.tsx  globals.css  error.tsx  not-found.tsx  global-error.tsx
│   ├── (shell)/
│   │   ├── layout.tsx                       # AppShell: sidebar, context bar, tab bar
│   │   ├── page.tsx                         # A. Today
│   │   ├── indoors/page.tsx                 # B. Indoor Air Guardian
│   │   ├── journeys/page.tsx                # C. Journey Planner
│   │   ├── community/page.tsx               # D. Community Clean-Air Brief
│   │   ├── copilot/page.tsx                 # E. AI Copilot
│   │   ├── methodology/page.tsx             # data, licences, AI boundaries
│   │   └── settings/page.tsx
│   ├── onboarding/page.tsx                  # first-run sheet route
│   └── api/
│       ├── health/route.ts  health/ready/route.ts
│       ├── air-quality/route.ts  air-quality/forecast/route.ts
│       ├── indoor/plan/route.ts  indoor/purifier-sizing/route.ts
│       ├── journey/compare/route.ts
│       ├── community/brief/route.ts
│       └── ai/briefing/route.ts  ai/copilot/route.ts
│           ai/indoor-coach/route.ts  ai/what-if/route.ts
├── src/
│   ├── components/
│   │   ├── ui/          # shadcn/ui on Base UI: button, dialog, sheet, tabs, tooltip, …
│   │   ├── ds/          # MetricValue, ValueCell, BandMeter, AirLedger, EvidenceBar, DemoBadge,
│   │   │                # KindBadge, EmptyState, ErrorState, Skeleton, FormulaBlock
│   │   ├── ai/          # AiSurface, AiAnswer, EvidenceChips, Composer, RefusalCard, FallbackAnswer
│   │   └── product/     # AirQualityHero, PlanTimeline, ImpactLedger, PurifierSizing, CoverageCard
│   ├── features/
│   │   ├── today/       # components/, hooks/useTodayFacts.ts, lib/deriveHero.ts
│   │   ├── indoors/     # components/, hooks/useHouseholdPlan.ts
│   │   ├── journeys/    # components/, hooks/useJourneyComparison.ts
│   │   ├── community/   # components/, hooks/useCommunityBrief.ts
│   │   ├── copilot/     # components/, hooks/useAnswerStream.ts
│   │   └── household/   # provider + form (shared by onboarding and indoors)
│   ├── domain/
│   │   ├── shared/      # result.ts (Result<T,E>), invariant.ts, ids.ts
│   │   ├── evidence/    # value.ts (EvidenceValue<T>), kinds.ts, validate.ts
│   │   ├── air-quality/ # band.ts, units.ts, freshness.ts, confidence.ts, types.ts
│   │   ├── recommendations/ # engine.ts, explain.ts, rules/{morning,afternoon,evening,
│   │   │                    #   commute,schoolRun,severe}.ts, severity.ts
│   │   ├── indoor/      # plan.ts, purifier.ts (CADR), sources.ts, tiers.ts — built as indoor.ts (3.1-a)
│   │   ├── journey/     # compare.ts, exposure.ts, emission-class.ts, cost.ts
│   │   └── community/   # brief.ts, actions.ts
│   ├── services/
│   │   ├── air-quality/ # provider.ts (port), open-meteo.ts, fixtures.ts, normalize.ts, cache.ts, index.ts
│   │   ├── ai/          # client.ts, briefing.ts, copilot.ts, indoor-coach.ts, what-if.ts,
│   │   │                # context.ts (allowlist builder), evidence-guard.ts, fallback.ts,
│   │   │                # rate-limit.ts, telemetry.ts
│   │   ├── journey/     # service.ts
│   │   ├── community/   # service.ts
│   │   └── household/   # (client-side only helpers, no server persistence)
│   ├── contracts/       # air-quality.ts, indoor.ts, journey.ts, community.ts, ai.ts, common.ts, errors.ts
│   ├── prompts/         # v1/briefing.md, v1/copilot.md, v1/indoor-coach.md, v1/what-if.md,
│   │                    # v1/system.md, CHANGELOG.md
│   ├── lib/             # env.ts (Zod-validated), http.ts, format.ts (Intl), cache.ts,
│   │                    # logger.ts, telemetry-client.ts, cn.ts
│   ├── providers/       # HouseholdProvider, ConsentProvider, PreferencesProvider
│   └── styles/          # tokens.css, base.css, typography.css
├── data/
│   ├── fixtures/        # mumbai-2026-11-20T09-00Z.json + manifest.json (capturedAt, source, licence)
│   └── reference/       # cpcb-naqi-breakpoints.json, who-aqg-2021.json,
│                        # indoor-actions.json (built, 3.1-a — citation + basis per action)
├── tests/
│   ├── unit/            # domain/*
│   ├── integration/     # route handlers, adapters, evidence guard
│   ├── e2e/             # 5 journeys × 5 viewports, a11y
│   ├── ai/              # schemas, parity, eval harness (recorded), adversarial set
│   └── fixtures/        # builders + golden bundles
├── scripts/
│   ├── record-fixtures.ts     # captures provider JSON with provenance manifest
│   ├── verify-honesty.ts      # fails if a rendered value is absent from fixtures
│   └── ai-eval.ts             # offline eval; live mode opt-in via env flag
├── public/                    # illustrations (svg), favicon, og image
├── docs/                      # this documentation set
└── .cache/                    # npm, tmp, playwright browsers (git-ignored)
```

---

**As built (after Phase 2.1).** The tree above is the target shape. What exists on disk today:
`app/(app)/layout.tsx` + `page.tsx` (Today), `app/(app)/{indoors,journeys,community,methodology,settings}/`,
`app/copilot/`, `app/onboarding/`, `app/api/health{,/ready}`, `app/api/air-quality`, `src/{components/{ui,ds,shell,providers},features/{today,methodology,copilot,onboarding,foundation},domain,lib,services,contracts,styles}`,
`data/fixtures/`, `messages/`, `tests/{unit,e2e,stubs}`. Not yet built: `src/components/ai`, the indoor,
journey and community feature folders, the remaining API routes, and any database layer.

Phase 2.1 introduced `src/contracts/fixture.ts` (a strict Zod boundary for demo data) and
`src/services/air-quality/fixture-source.ts` (server-only loader, manifest cross-check).

**As built (after Phase 2.2).** The provider port exists and has two implementations:

```
src/services/air-quality/
  provider.ts           # the port: AirQualityProvider → ProviderObservation | ProviderFailure
  fixture-provider.ts   # the only enabled provider; reads the validated fixture, no network
  unavailable-provider.ts # development-only failing provider (registry refuses it in production)
  provider-registry.ts  # env + scenario → implementation; throws ProviderSelectionError otherwise
  snapshot.ts           # the one place an observation meets a clock → freshness assessment
  scenarios.ts          # ?scenario= offsets (pure data)
  fixture-source.ts     # loader + manifest cross-check (Phase 2.1)
src/domain/freshness.ts # pure policy: thresholds, buckets, future/invalid handling
src/services/today.ts   # provider → snapshot → pure view model; page and API both call this
```

The port carries no freshness field. A provider returns `observedAt`/`retrievedAt` and the application
computes the state per request, so a cache can never freeze "fresh". Selecting a provider is explicit and
validated (`AIR_QUALITY_PROVIDER=demo` only, O-4); there is no DI container and no dynamic plugin load.

**As built (after Phase 2.3).** Household personalisation is a client-only layer over the same domain
functions. Nothing here has a server route, and the server render never touches storage:

```
src/contracts/household.ts            # two strict Zod records: bw.v1.household, bw.v1.profile
src/lib/household-store.ts            # read/validate/discard, save with v+savedAt, clear all bw.v1.*
                                      # + a cached immutable snapshot for useSyncExternalStore
src/components/providers/household-provider.tsx  # status (loading|ready), household, profile, save, clear
src/domain/household.ts               # answers → HouseholdSignals / PlanHouseholdContext (no numbers)
src/features/household/
  choice-group.tsx                    # the only two answer controls (single + multi, aria-pressed)
  use-personalised-plan.ts            # client re-derivation from the server's own forecast points
  household-summary.tsx               # Today strip: chips + privacy line + empty state
  household-indoor-note.tsx           # Indoors: applicable levers, "no indoor sensor" notice
  household-settings.tsx              # /settings#household: answers, preferences, clear-data
```

**Data-flow rule.** The forecast, unit and freshness come from the server; the household comes from
`localStorage`; `derivePlan()` (the one rule engine) combines them. A household can therefore change _which_
action is shown and _why_, and can never change a value — enforced by a unit test that compares evidence
sets with and without a household.

**No server state.** There is no cookie, no header and no request field carrying a household answer, so
there is nothing to log, leak or cache. The indoor plan endpoints sketched in `docs/API.md` are marked
**superseded** rather than deferred: there will be no `POST /api/indoor/*` at all (ADR-028 §1).

**As built (after Phase 2.4).** Plan check state is a second record on the same storage architecture
(ADR-027). The shared primitives were extracted rather than duplicated, so there is still one way to touch
`localStorage`:

```
src/lib/local-store.ts               # key prefix, JSON read/write, availability probe, clear, change event
src/contracts/plan-ledger.ts         # bw.v1.plan.<date>: strict v1 record, 5 known action IDs
src/domain/plan-ledger.ts            # pure: India date key, 12 h window, entry transitions (no clock, no DOM)
src/lib/plan-ledger-store.ts         # per-day read, write, load-time prune, cached snapshot, subscribers
src/features/plan/use-plan-ledger.ts  # useSyncExternalStore + effect-based pruning + 250 ms coalescing
src/features/plan/plan-check-in.tsx   # Done / Not done / Reset, aria-pressed, live status line
```

**One clock, one identity.** `clock.effectiveAt` names the India-local day and stamps `updatedAt`; identity is
`<period>:<ruleId>` from `PLAN_ITEM_IDS`, so copy, order and translation cannot move an answer. A change to what
an action means or when it applies requires a new `ruleId`; that is the only thing allowed to reset a check-in. Reads never
refresh expiry; only an explicit mark/change/reset writes a new stamp. Reads are scoped to the current
India-local date, so a previous day's record is never applied even though it is kept. `pruneLedgers()` runs in
an effect on load over every `bw.v1.plan.*` key and applies the same 12 h rule to all of them: expired entries
go individually, a record goes when its last entry expires, and a malformed or badly dated record goes at
once. The date key decides which day an answer belongs to, never how long it lives.

**Nothing is derived.** No completion count, percentage, streak or savings figure is computed. "Done" is the
reader's own report, and the copy says so in both languages.

---

**As built at Phase 3.1-a (indoor).** The generic tree above is still the target. The indoor slice exists as
three files, not five:

| File                                 | Role                                                                                                                                                                                                                          |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `data/reference/indoor-actions.json` | 11 cited actions (id, tier, copy keys, effort, optional minutes, priority, `source`, `basis`, `verifiedAt`), plus `sizingSource`/`sizingBasis` and a `conventions` block that spells out eligibility in data                  |
| `src/contracts/indoor.ts`            | strict Zod contracts, closed ID vocabularies, room bounds (0.5–20 m), ACH policy bounds (1–12, base 4.9), `SIZING_FORMULA`, and plan invariants (tier prefix, unique ids, ordered groups, exact `actionCount`, https sources) |
| `src/domain/indoor.ts`               | `buildIndoorPlan` (facts gate the set, one in-tier promotion), `sizePurifier`, `clampAch` — pure, no clock, no storage, no network, no model                                                                                  |

The two indoor facts that gate the set are the household's kitchen-exhaust answer (already local, ADR-026) and
a **session-only** answer about a compatible ducted HVAC system, asked on `/indoors` for that visit only. It is
not a household attribute, is not written to `bw.v1.*`, and is not sent. Room dimensions follow the same rule
(ADR-028 §6).

There is **no** `app/api/indoor/*` route and none is planned (ADR-028 §1). `/indoors` renders this engine
directly (Slice 3.1-b): the page is a server shell around one client screen that calls `buildIndoorPlan` and
`sizePurifier` and decides nothing itself.

**As built at Phase 3.2-a (journeys).** The comparison is a pure engine plus a strict boundary; the route and the
screen are Slice 3.2-b.

| File                           | Role                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/contracts/air-quality.ts` | The **single** home of the band vocabulary: `CONCENTRATION_BAND_BASIS`, `BAND_AVERAGING_LIMITATION`, `BAND_AVERAGING_DISCLOSURE`, the 24-hour/three-hourly period labels, `BAND_ORDINALS`/`BandOrdinal`. Imported by the fixture contract, the domain and the API, so the basis string and the averaging caveat cannot drift apart                                                                                                                                                                                                            |
| `src/contracts/journey.ts`     | Seven-mode vocabulary (OD-3.4), strict input (distance 0.1–100 km, optional minutes 0–720, 2–4 unique modes, `departureAt` as an ISO instant with an explicit offset, optional per-mode INR fare), strict output with **one** journey-level exposure (`bandOrdinal` + `bandIndicative`, never an `index`) plus emissions and cost per mode and **no score/winner/total field anywhere**, typed absence reasons (`… outside_forecast_coverage`, `forecast_gap`), `MAX_ANCHOR_DISTANCE_MINUTES = 90`, `ANCHOR_SELECTION_RULE`, limitation codes |
| `src/domain/journey.ts`        | `exposureOpportunity` (an **indicative** CPCB PM2.5 reference category of the nearest published anchor to the departure instant, at most 90 minutes away, + minutes, journey-scoped), `emissionAvailability` (unavailable for every mode), `compareJourneys`, `pairwiseComparisons`, `nearestAnchor`, `forecastCoverage`, `isWithinCoverage`, `indiaDateTime`, `indiaDepartureIso` — pure, no clock, no network, no storage, no model                                                                                                         |

Freshness is an **input**, not something the engine reads: `journeyForecastSchema` carries
`freshness: "fresh" | "aging" | "stale" | "expired" | "unavailable"`, assessed by the caller with
`domain/freshness.ts`. That keeps the engine clock-free and makes the expired branch a unit-testable value. An
expired, missing or out-of-coverage forecast still produces the mode and cost rows — exposure becomes a typed
absence with its reason (`observation_expired`, `source_unavailable`, `outside_forecast_coverage`,
`forecast_gap` for a sparse series whose nearest point is more than 90 minutes away), emissions stay
unavailable, cost stays `not-modelled`.

**Classification semantics (correction A).** `src/domain/air-quality.ts` exposes
`classifyConcentration(pollutant, value)` over `PM25_BANDS`, the CPCB **PM2.5 concentration** rows (µg/m³), and
`bandMeterPercent` for the meter position. There is no index-based band table in the codebase: the old
`classifyBand`/`BANDS`/`BAND_THRESHOLDS` pair was removed rather than kept beside the new one, so a concentration
cannot be classified twice with different results. Every consumer (Today view, forecast chart, plan timeline,
API route, journey engine) passes the pollutant explicitly, and the fixture contract pins
`bandBasis` to the **shared contract constant** rather than to a second copy of the string.

**As built at Phase 3.2-b (journey comparison, service + route + screen).** One service call feeds both the API
and the page, so there is exactly one place where a forecast becomes a comparison result:

| File                               | Role                                                                                                                                                                                                                                                                                                                                                                |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/contracts/journey-view.ts`    | The `meta` and pre-comparison `JourneyContext` shapes. They live in `contracts/` because they cross the wire: `POST /api/journey/compare` returns this `meta`, and the screen renders it. The same definition prevents page/API drift and keeps UI code from importing a server module even for a type                                                              |
| `src/services/journey.ts`          | Server-only binding: provider → snapshot → `toJourneyForecast` → `compareJourneys`. Also `getJourneyContext` (the published window, freshness and provenance the page renders before the first request). Refuses a forecast whose measurement period is not stated (`ForecastMetadataError`) instead of guessing a 24-hour reference                                |
| `app/api/journey/compare/route.ts` | Strict body and strict query schema, `no-store` on every response, problem+json codes (`INVALID_INPUT`, `JOURNEY_SOURCE_UNAVAILABLE`, `JOURNEY_METADATA_UNAVAILABLE`, `INTERNAL_ERROR`), no stack traces, no fallback value                                                                                                                                         |
| `app/(app)/journeys/page.tsx`      | Server shell: renders the header and `getJourneyContext`, so the form's default departure cannot point at a window the server would refuse                                                                                                                                                                                                                          |
| `src/features/journeys/*`          | The client screen: `journey-input.ts` (form → strict body via `indiaDepartureIso`, never `new Date(y,m,d,h,m)`), `journey-form.tsx`, `mode-choice.tsx`, one journey-level `journey-exposure.tsx`, `journey-modes.tsx`, `journey-pairs.tsx`, `journey-absence.tsx`, `journey-limitations.tsx`, `journey-provenance.tsx`, `journey-notice.tsx`, `journey-context.tsx` |

**As built at Phase 3.3 (community brief, service + route + screen).** The screen and the JSON are two
projections of one brief, and the chart is the Today chart reading the same `TodayView`:

| File                               | Role                                                                                                                                                                                                                                                                                                                                              |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/contracts/community.ts`       | Closed vocabularies (areas, action ids, tiers, seasons, source ids, limitation codes, absence reasons), the `.strict()` reference schema validated at module load, the `.strict()` brief schema, `orderSelection`, and the summary's message-key map. There is no field for a ward, a street, a building, a station, a score, a rank or a profile |
| `src/contracts/community-view.ts`  | The server `meta` shape. It lives in `contracts/` because it crosses the wire (route → client) and because UI code must not import a server service for a type                                                                                                                                                                                    |
| `src/domain/community.ts`          | Pure: `buildCommunityBrief` (12-hour window of published points, coverage facts, library), `selectTrendWindow`, `orderSelection`, `formatShareSummary` — the single source of truth for copied and shared text                                                                                                                                    |
| Reference data                     | `data/reference/community-actions.json`, parsed by the schema at import time, so an uncited or duplicated action fails the build                                                                                                                                                                                                                  |
| `src/services/community.ts`        | Server-only binding: provider → snapshot → `buildTodayView` → brief + meta. Calls no AI and reads no cookie                                                                                                                                                                                                                                       |
| `app/api/community/brief/route.ts` | `GET` only, strict query, `no-store` everywhere, rate guard, `INVALID_INPUT`/`RATE_LIMITED`/`COMMUNITY_SOURCE_UNAVAILABLE`/`INTERNAL_ERROR`                                                                                                                                                                                                       |
| `app/(app)/community/page.tsx`     | Server shell: calls the same service, passes brief + meta + `TodayView` to the client screen                                                                                                                                                                                                                                                      |
| `src/features/community/*`         | `community-screen.tsx` (selection state only), `coverage-card.tsx`, `community-actions.tsx`, `selection-tray.tsx`, `share-summary-dialog.tsx` (native `<dialog>`, no new UI library), `community-copy.ts`                                                                                                                                         |
| `src/lib/rate-limit.ts`            | Shared fixed-window guard: named buckets, no IP, no cookie, no log. 30/min for the brief; memory is per process (recorded as a limitation)                                                                                                                                                                                                        |

`ForecastChart` gained a `variant="community"` prop and an optional `points` subset. It was not forked: the same
geometry, the same accessible table and the same band vocabulary serve both screens, and the component receives
the points instead of deciding them.

`ClockInfo` moved from `src/services/air-quality/snapshot.ts` to `src/domain/freshness.ts` (it describes the
freshness clock) and is re-exported from the service for existing callers, because the contract layer may depend
on the domain but never on a service.

The screen holds **no rule**: the anchor, the category, the absence reason, the emissions state, the fares and
the limitation codes are all server values. The only client-side computation is form → request body, and the
browser sends no household profile (asserted in `tests/e2e/journeys.spec.ts`).

**As built at Phase 3.6 (Daily Briefing — one workflow, still no generation path).** The phase adds the first
workflow that consumes the 3.4 pipeline, and no new capability: with `AI_ENABLED=false` it is a deterministic card.

| File                                                           | Role                                                                                                                                                                                                                                                                                                        |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/domain/briefing.ts`                                       | The deterministic four-part briefing (`summary`, `meaning`, `action`, `limitation`) derived from `CurrentTodayView`, plus `bundleIds` (what a generated answer may cite). Pure, dictionary-only, imported by the card — so the server render, the post-failure render and the evidence chips cannot diverge |
| `src/services/ai/briefing.ts`                                  | `briefingFactsId(view)` (hash of the facts) and `requestBriefing`, which runs `answerWithAi` with the briefing workflow. The only caller of the pipeline for this workflow                                                                                                                                  |
| `app/api/ai/briefing/route.ts`                                 | `POST`, closed body `{factsId, language, style, household?}`; recomputes the facts id (mismatch → `400`), derives evidence server-side, returns one JSON envelope with `no-store`                                                                                                                           |
| `src/features/ai/ai-briefing.tsx`                              | The card body: renders the deterministic parts, upgrades once when consented **and** a model is configured, validates the whole answer client-side before replacing anything, never moves focus                                                                                                             |
| `src/features/today/briefing-preview.tsx`                      | The frame: title, the briefing, evidence sizing line, illustration, methodology link and the Copilot link                                                                                                                                                                                                   |
| `app/(app)/page.tsx`, `src/features/today/today-dashboard.tsx` | Compute `factsId` on the server for a current view and pass it down; an absent view passes `null` and renders no briefing                                                                                                                                                                                   |

**As built at Phase 3.5 (AI trust surfaces — still no generation path).** The phase adds presentation and
preferences, not capability: no new route, no new dependency, no new data flow.

| File                                          | Role                                                                                                                                                                                                                                                |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/features/ai/ai-status.ts`                | One module-cached `GET /api/health/ready` probe; reads `checks.ai.{configured,model}` defensively. The UI's only source of "is a model configured", so no rendered file reads `AI_ENABLED`                                                          |
| `src/features/ai/ai-badge.tsx`                | The label. `generated` prints "AI-generated" plus the model id the server reports; `fallback` prints "Not AI"; a generated block with no configured model prints "not configured" rather than claiming output                                       |
| `src/features/ai/ai-surface.tsx`              | The structural distinction: AI-tinted panel vs sunken panel, `data-ai` marker, `aria-live="polite"` answer region                                                                                                                                   |
| `src/features/ai/ai-disclosure.tsx`           | The two lists ("would be sent" / "never sent"), the household row only when both preferences are on, and the free-tier data-use statement with its source                                                                                           |
| `src/features/ai/evidence-chips.tsx`          | `usableEvidenceIds` keeps only ids that match `EVIDENCE_ID_PATTERN` **and** exist in the supplied bundle; an invented id renders nothing                                                                                                            |
| `src/features/ai/scope-chip.tsx`              | States the scopes actually supplied and whether household answers are in or out                                                                                                                                                                     |
| `src/features/ai/fallback-answer.tsx`         | Renders the deterministic fallback with its own heading, `data-ai="fallback"` and the sunken treatment                                                                                                                                              |
| `src/features/ai/refusal-card.tsx`            | Ten refusal reasons, each with exactly two real internal links; `role="note"`, no error styling                                                                                                                                                     |
| `src/features/ai/ai-unavailable.tsx`          | Failure code plus a retry only for retryable codes; `AI_DISABLED` gets no button, because retrying cannot help                                                                                                                                      |
| `src/features/ai/ai-preview.tsx`              | The one call this build can make: `POST /api/ai/copilot` from `/settings`, gated on the narration preference, body limited to `question`/`language`/`style`                                                                                         |
| `src/features/settings/ai-consent.tsx`        | Two `role="switch"` preferences over the existing `bw.v1.consent` contract, cascade on withdrawal, record count on clear, and a complete "use without AI" path                                                                                      |
| `src/features/methodology/ai-methodology.tsx` | Eight answers on `/methodology`: what code decides, what a model may explain, what it cannot do, which model is configured, the guards, the no-AI path, how to report a bad answer, and Google's free/paid data-use fact with its verification date |
| `src/domain/ai-fallback.ts`                   | The fallback matrix, moved out of `services/` so UI code can render it (ADR-032)                                                                                                                                                                    |
| `src/services/ai/fallback.ts`                 | Now a `server-only` re-export of the domain module, so server callers keep one import path                                                                                                                                                          |

**As built at Phase 3.4 (AI foundations — no generation path).** The phase adds a boundary, not a feature: one
context builder, one client module, one fallback matrix, and one disabled route.

| File                                                             | Role                                                                                                                                                                                                                                                                                                                                                                |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/contracts/errors.ts`                                        | The closed failure vocabulary (`INVALID_INPUT`, `RATE_LIMITED`, `AI_DISABLED`, `AI_TIMEOUT`, `AI_INVALID_OUTPUT`, `AI_REFUSED`, `AIR_QUALITY_UNAVAILABLE`, `PROVIDER_UNAVAILABLE`), one status/retryability each, guard failures and their mapping, and `buildProblem` (the shared `about:blank` envelope, built without `next/server` so unit tests can assert it) |
| `src/contracts/ai/shared.ts`                                     | Style/language enums, the workflow list, the `evidenceId` pattern, the refusal shape (exactly two redirects), `aiMetaSchema`, the context caps, and the JSON-Schema mirrors for the shared pieces                                                                                                                                                                   |
| `src/contracts/ai/{briefing,copilot,indoor-coach,what-if}.ts`    | One `.strict()` Zod schema plus a **hand-written** JSON-Schema mirror and a parity fixture per workflow. No shape has a field for a score, a rank, a percent, a saving or a measurement                                                                                                                                                                             |
| `src/contracts/consent.ts` + `src/lib/consent-store.ts`          | `bw.v1.consent` (`v`, `savedAt`, `aiNarration`, `shareHouseholdContext`), strict parse with discard, `useSyncExternalStore` snapshot, and `clearConsent`. Independent values (ADR-030)                                                                                                                                                                              |
| `src/components/providers/consent-provider.tsx`                  | Client provider in the root layout, same hydration-flag pattern as the household provider                                                                                                                                                                                                                                                                           |
| `src/services/ai/context.ts`                                     | The **only** bundle builder: allowlisted typed items, per-workflow scopes, duplicate rejection, caps (question 500, history 6 × 2000), consent-gated household, content id                                                                                                                                                                                          |
| `src/services/ai/guards.ts`                                      | Schema, evidence membership/scope/duplication, unit-aware numeric membership (constants such as PM2.5 and 24-hour are exempt), rule-id membership, indoor permutation, three what-if dimensions                                                                                                                                                                     |
| `src/services/ai/fallback.ts`                                    | Deterministic text per failure code × workflow × locale, composed from dictionary keys; carries `kind:"fallback"`, `generated:false`, `model:null`                                                                                                                                                                                                                  |
| `src/services/ai/client.ts`                                      | The only `@google/genai` importer. `resolveAiClient` refuses without the flag **and** a key; the disabled branch never constructs; counters make that testable                                                                                                                                                                                                      |
| `src/services/ai/answer.ts`                                      | The pipeline: rate guard → context → cache → client → prompt → schema → guards → answer or fallback, with redacted telemetry at each exit                                                                                                                                                                                                                           |
| `src/services/ai/{rate-limit,cache,telemetry,prompt}.ts`         | 6/min + 200/day per workflow bucket; 10-minute answer cache keyed by hash; allowlisted log record; runtime twin of `system.md`                                                                                                                                                                                                                                      |
| `src/services/ai/evidence-from-view.ts`                          | Evidence for a Copilot request, derived from the same `getTodayResult` view the screen renders, so a caller cannot inject a number                                                                                                                                                                                                                                  |
| `src/services/ai/eval.ts` + `scripts/ai-eval.ts` + `tests/ai/**` | 107 synthetic cases (25 adversarial), bundle-hash and prompt-version drift checks, and the mandatory `QUALITY GATES: NOT MEASURED (synthetic outputs)` line (ADR-031)                                                                                                                                                                                               |
| `src/prompts/v2/*`                                               | Versioned prompt files, never executed; `system.md` carries `[S1]`–`[S10]` and its runtime twin is `SYSTEM_RULES`. `v1` is retired with its CHANGELOG entry                                                                                                                                                                                                         |
| `app/api/ai/copilot/route.ts`                                    | AI-2 (Phase 3.7): strict body with `scope` + user-role `history`, scope-derived bundle, `no-store`, deterministic fallback at 200, 400 for a rejected request, 429 with `Retry-After`; no client construction                                                                                                                                                       |
| `src/features/settings/ai-settings-card.tsx`                     | The only user-visible change in 3.4: a read-only status card (DESIGN.md §14.3). **Deleted in Phase 3.5**, replaced by `ai-consent.tsx`                                                                                                                                                                                                                              |
| `src/lib/canonical-json.ts`                                      | Sorted-key canonical JSON and content ids, shared by the bundle builder, the cache and the eval harness                                                                                                                                                                                                                                                             |
| `src/services/ai/copilot.ts`                                     | The Copilot workflow: `scope` → bundle (`today` via `evidenceFromTodayView`, `community` via `evidenceFromCommunityBrief`), user-only history trimmed to six, one `answerWithAi` call                                                                                                                                                                               |
| `src/services/ai/evidence-from-brief.ts`                         | The `community` bundle: the same current reading and band plus `community.trend` (categorical), `community.coverage` (12 h) and `community.stations` (0) — no plan rules, no indoor, no journey                                                                                                                                                                     |
| `src/domain/copilot-response.ts`                                 | The only reader of a Copilot body: answer / refusal / fallback / malformed, with `SCOPE_EVIDENCE_SCOPES` filtering chips client-side and `readRetryAfter`                                                                                                                                                                                                           |
| `src/features/copilot/*`                                         | The conversation screen: `copilot-screen`, `conversation`, `answer-view`, `composer`, `suggested-prompts`, `rate-limit-notice`, `use-copilot`, `copilot-scope`                                                                                                                                                                                                      |
| `src/services/ai/indoor-coach.ts`                                | AI-3: recomputes the plan from validated inputs, derives the household context, one `answerWithAi` call                                                                                                                                                                                                                                                             |
| `src/services/ai/evidence-from-indoor.ts`                        | The indoor bundle: ≤ 6 `indoor.<slug>` + matching `rule.<slug>`, the two sizing-method items, and `band.current` only when Today is current                                                                                                                                                                                                                         |
| `src/domain/indoor-briefing.ts`                                  | The deterministic floor (four lines + the cap), the bundle prefix and `planSummary`                                                                                                                                                                                                                                                                                 |
| `src/features/indoors/indoor-coach.tsx`                          | The coach card: deterministic explanation, consent gating, one explicit request, validated render                                                                                                                                                                                                                                                                   |
| `src/domain/what-if-verdict.ts`                                  | The universal-verdict gate: superlatives and Hindi verdict words always reject; an English comparative rejects unless the same sentence names a dimension. Pure, log-free, sentence-by-sentence (OD-3.24)                                                                                                                                                           |
| `src/domain/what-if-briefing.ts`                                 | The two-state summary schema and builder, the closed `changed` set, the deterministic floor and the bundle id list — one pure module used by **both** the server response and the card before it asks                                                                                                                                                               |
| `src/services/ai/evidence-from-comparison.ts`                    | The what-if bundle from two recomputed comparisons: departures, exposure anchors or typed absences, bands, **categorical** emissions, entered fares, durations and the one journey-level delta                                                                                                                                                                      |
| `src/services/ai/what-if.ts`                                     | AI-4: one provider + one clock, two `getJourneyComparison` calls, the summary, the bundle, one `answerWithAi` call — no household key at all                                                                                                                                                                                                                        |
| `src/features/journeys/journey-what-if.tsx`                      | The what-if card: same-distance rule, floor, disclosure, one explicit request, `readWhatIfEnvelope`, three equal dimension rows                                                                                                                                                                                                                                     |

The architectural rule this phase makes true: there is **no path** from a raw provider payload, a `localStorage`
record or a request body into a prompt except through `context.ts`, and `context.ts` accepts only typed evidence
and rule records. `next build` places the SDK in server chunks only; `.next/static` contains no `genai`, `GEMINI`
or `AIza` string.

**Indicative, not official (second correction).** The CPCB rows are 24-hour average breakpoints; the regional
forecast publishes three-hourly points. Every band therefore carries `indicative: true` and the typed limitation
`cpcb_24h_reference_3h_forecast`, and the ledger renders `BAND_AVERAGING_DISCLOSURE`: _"Indicative PM2.5 reference
band: CPCB 24-hour concentration breakpoints applied to a three-hourly regional forecast value. This is not an
official CPCB AQI value or a 24-hour average."_ The published thresholds themselves are used unchanged. The
500 µg/m³ meter ceiling is a display bound only: the concentration is never clamped (`meterCapped` plus an
accessible ledger note explain the clipped marker), and the numeric category position is `ordinal`, never
`index`.

---

## 5. The evidence model (the architectural heart)

Every displayed value is an `EvidenceValue`, never a bare number:

```ts
export type DataKind = "measured" | "modelled" | "estimated";
export type AbsenceReason =
  "not_provided" | "no_verified_factor" | "insufficient_input" | "source_unavailable";
export type DemoProvenance = "recorded" | "synthetic"; // ADR-021
export type Confidence = "high" | "medium" | "low";
export type EvidenceInterval = "instant" | "15 min mean" | "1 h mean" | "8 h mean" | "24 h mean";

interface EvidenceMeta {
  sourceId: string;
  sourceLabel: string;
  observedAt: string; // ISO 8601, when the source says the value applies
  retrievedAt: string; // ISO 8601, when we fetched it
  resolution: string; // "regional model grid" — a phrase, never a km figure
  interval: EvidenceInterval;
  confidence: Confidence;
  isDemo: boolean;
  demoProvenance: DemoProvenance | null; // null when isDemo is false
  limitations: readonly string[]; // free text, shown in the UI
  limitationCodes?: readonly LimitationCode[]; // structured, so copy can be localised
}

type EvidenceValue<T = number> =
  | (EvidenceMeta & { state: "present"; kind: DataKind; value: T; unit: string; formula?: string }) // ADR-028: how a computed value was produced
  | (EvidenceMeta & { state: "absent"; reason: AbsenceReason });
```

`state` is the discriminant, not `kind`: an absent value still has a data kind (a forecast that could not be
produced is still a forecast), and the UI branches on presence. `limitationCodes` was added in Phase 2.1 so
a limitation sentence can be rendered in English or Hindi without shipping English inside a data object.

Rules enforced by `src/domain/evidence.ts` helpers and by tests:

- `state === 'absent'` ⇔ a `reason` from the closed `AbsenceReason` set; there is no null value to render.
- `isDemo` is set by the provider adapter, never by a component.
- The AI context serialiser refuses any object without `sourceId`, `observedAt`, `kind`, `isDemo`.
- A UI test asserts: every rendered metric has a sibling provenance affordance.
- `formula` is optional and additive (Phase 3.1-a). A value that carries one is still governed by `kind`; the
  field exists so application-computed arithmetic (CADR) is auditable, not so a number can claim to be
  measured. Legacy objects without it stay valid, and a test pins that against the real Phase 2.1 samples.

This is the single most important decision in the codebase: it makes "no fabricated numbers" a type
constraint instead of a code-review habit. ADR-003.

---

## 6. Caching and data flow

**As built (Phase 2.2): no response cache at all.** The value cache below is the live-provider plan; a
fixture is read from disk and a freshness state is _derived per request_, so caching either one would cache
a lie (ADR-025).

| Layer                | TTL                                                                          | Key                                                |
| -------------------- | ---------------------------------------------------------------------------- | -------------------------------------------------- |
| Fixture read         | none (file is small; re-read per request)                                    | —                                                  |
| Observation value    | none in this build; 15 min planned for a live provider                       | `provider:area:window`                             |
| HTTP response        | `no-store` on every route, success or error                                  | —                                                  |
| Freshness state      | **never cached** — recomputed from `observedAt` + effective time per request | —                                                  |
| Client (React cache) | per request                                                                  | —                                                  |
| AI answers           | 10 min, opt-in                                                               | `hash(factsBundleId + normalizedQuestion + style)` |

Cache misses on a cold start must never delay the first paint beyond the skeleton (streamed RSC).
Provider calls are wrapped in `Promise.race` with a 6 s timeout; on timeout the last good value is served
as `stale` with its timestamp. Never serve an empty page because a provider was slow.

**Call budget (licensing constraint, not just cost):** Open-Meteo free tier allows 10,000 calls/day. With a
15-minute server cache, a single instance makes ≤ 96 calls/day for one area. A module-level
`callCounter` increments per upstream request and a `/api/health/ready` field reports the count;
`verify-honesty.ts` asserts the cache is not bypassed in tests.

---

## 7. Error handling and observability

**Error model.** One `AppError` shape crosses every boundary:
`{ code, message, userMessage, retryable, source, requestId }`. Route handlers map it to
`application/problem+json` with the same `code`. Codes are enumerated in `contracts/errors.ts`
(`PROVIDER_UNAVAILABLE`, `PROVIDER_TIMEOUT`, `DATA_STALE`, `AI_DISABLED`, `AI_TIMEOUT`, `AI_INVALID_OUTPUT`,
`AI_REFUSED`, `RATE_LIMITED`, `INVALID_INPUT`, `INTERNAL`).

**Structured logging.** JSON lines to stdout with `requestId`, `route`, `durationMs`, `provider`, `status`,
and — for AI — `model`, `promptVersion`, `inputTokens`, `outputTokens`, `validated`, `fallbackUsed`.
Never log: question text, household answers, latitudes/longitudes at full precision, API keys.

**Observability without a paid vendor:** `GET /api/health` (liveness), `GET /api/health/ready`
(provider mode, cache size, upstream call count, AI configured yes/no, fixture manifest date). A dev-only
`/_debug` route (import.meta.env.DEV only) renders the current facts bundle and evidence IDs.

**Error surfaces.** Route-level `error.tsx` per segment; `global-error.tsx` for the shell; an error id
(`requestId` short form) shown to the user so a screenshot is actionable.

---

## 8. Configuration

`.env.example` (names only, no values):

```
AIR_QUALITY_PROVIDER=demo            # demo | open-meteo
OPEN_METEO_BASE_URL=https://air-quality-api.open-meteo.com/v1
DEMO_AREA=mumbai
AI_ENABLED=false                     # true only with a key present
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.8-flash
AI_TIMEOUT_MS=8000
AI_RATE_LIMIT_PER_MIN=6
NEXT_PUBLIC_APP_VERSION=
```

`lib/env.ts` parses with Zod at boot:

- server-only variables have no `NEXT_PUBLIC_` prefix and are never imported into a client module;
- `AI_ENABLED=true` without `GEMINI_API_KEY` fails fast with a readable message;
- `AIR_QUALITY_PROVIDER=open-meteo` without an explicit `DEMO_AREA` fails fast;
- unknown `GEMINI_MODEL` values are rejected against an allowlist (ADR-010).

---

## 9. Performance budget

| Metric                           | Target                                            | Where enforced                    |
| -------------------------------- | ------------------------------------------------- | --------------------------------- |
| LCP (mid-range Android, 4G, `/`) | < 2.0 s                                           | Lighthouse CI script (Phase 4)    |
| CLS                              | < 0.05                                            | Playwright layout-shift assertion |
| JS on `/` (gzip, first load)     | < 200 KB                                          | `next build` output checked in CI |
| Font files                       | ≤ 2 families, subset latin, `swap`                | Review                            |
| Chart bundle                     | Recharts imported only inside client chart leaves | Boundary test                     |
| AI first token                   | < 1.8 s p50, < 4 s p95                            | Telemetry                         |

Server components stay server components; charts, forms, sheets and the composer are the only client
islands. Motion is CSS transitions only until a gesture-driven overlay justifies a library (ADR-019).

---

## 10. Testing architecture

See `docs/TESTING.md`. The pyramid: pure domain unit tests (fast, many) → contract/schema parity tests →
route-handler integration tests with mocked providers → Playwright E2E and a11y at five viewports → AI
evaluation suites (recorded by default, live opt-in). No test hits the network.

---

## 11. Deployment (later phases, documented now so the architecture stays compatible)

- Target: a single Node host or a serverless platform with streaming support.
- No database, no persistent volume, no cron.
- Env: `AIR_QUALITY_PROVIDER=demo` for the judging build (deterministic, no rate-limit risk); `open-meteo`
  one hour before a live demo, then reverted.
- Rollback: redeploy the previous build; no state to migrate.
- Security headers and CSP are set in `next.config.ts` (`docs/SECURITY.md` §7).
