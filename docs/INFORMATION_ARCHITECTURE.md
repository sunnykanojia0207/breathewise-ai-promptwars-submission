# Information Architecture — BreatheWise AI 2.0

**Status:** Phase 0. Per-screen specification: purpose, task, hierarchy, components, interactions, every
state, desktop and mobile behaviour, accessibility, AI surfaces, and the API/domain dependencies.

---

## 1. Navigation model

```
App shell
├── Sidebar (≥1024 px)                      Mobile (<1024 px)
│   ├── Brand block (mark + wordmark)       ├── Top context bar (area · demo badge · menu)
│   ├── Primary nav (5)                     ├── Content
│   │   Today          /                    └── Bottom tab bar (4)
│   │   Indoors        /indoors                 Today · Indoors · Journeys · Community
│   │   Journeys       /journeys
│   │   Community      /community           Ask = top-bar sparkles control (every tab)
│   │   AI Copilot     /copilot                → /copilot as a full-height sheet
│   ├── Secondary
│   │   Methodology    /methodology
│   │   Settings       /settings
│   └── Footer: coarse area · Demo badge · language
```

**Desktop: 5 nav items. Mobile: 4 tabs + an `Ask` entry in the top bar.** The Copilot is the fifth
_destination_ but not a fifth _tab_: at 360 px, five tabs force labels to 9 px or ellipses, and the
supplied mobile boards use four tabs with the Copilot pushed as a full-height screen with a back chevron.
The entry points are therefore: Today's AI card, the always-visible `sparkles` control in the context
bar, and any context action (`Ask about this journey`). Each one deep-links to
`/copilot?scope=…`, so the sheet is never a dead end and the URL is shareable.

**Removed from the boards' shell:** the notification bell (the MVP has no notifications; a bell that
never rings is a fake affordance) and the greeting line (it spends the most valuable line on nothing).

**Onboarding shape (from the mobile board):** progress dots + back chevron, **3 questions** (kitchen
exhaust · purifier · indoor combustion), `Continue →`. The children flag moved to Indoors as an optional
question with a stated purpose ("used only to soften tone and prioritise timing advice").

**Routing / deep links**

| Route          | Purpose                                    | Query / segment                                                                                                                                                                                                            |
| -------------- | ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`            | Today                                      | `?area=mumbai`, `?asOf=` (debug)                                                                                                                                                                                           |
| `/indoors`     | Indoor Guardian                            | `?tier=free\|low\|equipment`                                                                                                                                                                                               |
| `/journeys`    | Journey Planner                            | `?d=4&min=15&modes=walk,metro`                                                                                                                                                                                             |
| `/community`   | Community brief                            | `?area=mumbai`                                                                                                                                                                                                             |
| `/copilot`     | Copilot                                    | `?scope=today\|indoor\|journey\|community&q=`                                                                                                                                                                              |
| `/methodology` | Data & sources                             | `#sources`, `#ai` (Phase 3.5: what code decides, what a model may explain, what it cannot do, which model is configured, the guards, the no-AI path, how to report a bad answer, and the verified free/paid data-use fact) |
| `/settings`    | Preferences                                | `#household`, `#ai`, `#data`                                                                                                                                                                                               |
| `/onboarding`  | First-run sheet route (intercepting modal) | —                                                                                                                                                                                                                          |

All query state is shareable and human-readable. No opaque ids in URLs.

---

## 2. Global shell anatomy

| Region              | Content                                                                                                                             | Behaviour                                                                                                |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| **Sidebar**         | Brand, 5 primary items with Lucide icons, "Beta" tag on Copilot, secondary links, area + Demo badge pinned bottom                   | Fixed; collapses to a 76 px icon rail at 1024–1279; becomes bottom tabs < 1024                           |
| **Top context bar** | Page title (mobile), coarse area switcher, language, freshness indicator, overflow menu                                             | Sticky, 64 px desktop / 56 px mobile; translucent ivory with 1 px bottom hairline (no blur over nothing) |
| **Page header**     | Eyebrow (micro caps) · H1 · one-line purpose · primary action                                                                       | Only Today and Indoors carry an eyebrow; Journeys/Community/Copilot rely on the H1                       |
| **Provenance bar**  | Source · updated · **interval** · resolution · confidence · demo flag · "How this is measured →" (five fields, matching the boards) | Appears once per screen, directly under the header or under the hero metric; never repeated per card     |
| **Content**         | 12-col grid, max 1200 px, 24 px gutters (16 px mobile)                                                                              | Reading measure capped at 680 px inside AI answers                                                       |
| **Footer**          | Attribution line (Open-Meteo/CAMS link when live; "recorded demo data" when demo), licence note, methodology link                   | Required by CC BY 4.0                                                                                    |

---

## 3. Screen A — Today (`/`)

**Purpose.** Answer four questions in five seconds: what is happening · what it means for my family ·
what to do next · why.

**Target user.** All five segments; optimised for the family parent at 7 a.m. on a phone.

**Main task.** Understand today and commit to one action.

**Visual hierarchy (mobile column order = desktop reading order):**

1. Hero metric block — PM2.5 in µg/m³, band pill, **Air Ledger** rail with the indicative-band caption and
   disclosure, one-sentence meaning.
2. Provenance bar (quiet, `--text-secondary`).
3. AI brief (one card, labelled, `Ask a follow-up`).
4. Today's plan — Morning / Afternoon / Evening.
5. Quick actions (Indoor · Journeys · Ask).
6. "What we're not showing you" (limitations, collapsed by default).

**Desktop composition:** 12-col grid → hero metric 5 cols, forecast 7 cols; provenance bar full width;
plan 8 cols, AI brief 4 cols (sticky); quick actions 4 cols. Above the fold at 1440×900 and at 1366×768
the hero, forecast, provenance and the plan's first row are all visible.

**Core components.** `AirQualityHero`, `MetricValue`, `BandPill`, `AirLedger`, `EvidenceBar`,
`AiSurface` + `AiBadge`, `PlanTimeline`, `PlanActionCard`, `QuickActionRow`, `LimitationDisclosure`,
`ForecastChart` (Recharts), `DemoBadge`, `FreshnessDot`.

**Hero composition (from the boards, with anti-slop corrections):** the PM2.5 value is **type, not a tile**:
`EvidenceValue` number at `--text-metric-xl`, `BandPill` beside it, the `AirLedger` rail beneath, and the
caption "Regional model — not a station reading" in `--text-caption`. No wind icon in a tinted circle, no
sparkline inside the metric card (the forecast lives in its own block).

**Interactions.**

| Trigger                          | Result                                                                                                                                                                        |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tap metric                       | Expands units, averaging window, pollutant name, station-vs-model note                                                                                                        |
| Tap band pill                    | Opens band explainer (CPCB PM2.5 concentration table) with source **and the averaging caveat: 24-hour breakpoints applied to a three-hourly forecast value, indicative only** |
| Tap "Why this?" on a plan action | `WhyThisAdvice` panel (rule id, inputs, exclusions, limitation)                                                                                                               |
| Tap "Ask a follow-up"            | `/copilot?scope=today` with facts injected                                                                                                                                    |
| Check an action                  | Local persistence, toast "Saved for today", undo in toast                                                                                                                     |
| Pull to refresh (mobile)         | Revalidate provider; does not block scroll                                                                                                                                    |

**States.**

- _Loading_: hero skeleton is a single 96 px-tall block (no shimmer), provenance placeholder, plan skeleton 3 rows. Page-level suspense boundary on the AI card only.
- _Success_: as above.
- _Stale_: freshness dot amber-free (stone), label "Updated 7 h ago", ghost `Refresh`.
- _Unavailable_: hero becomes `Air data unavailable` + reason + retry; plan renders **season-tagged generic guidance** with a visible "not based on today's data" note.
- _Error_: inline error card in the hero slot only; the rest of the page still renders.
- _Empty_: cannot occur (Today always has either data or an unavailable state by design).
- _Demo_: `DemoBadge` in the sidebar footer, hero caption and chart caption; footer attribution says "Recorded demonstration data, not live".

**Mobile.** Hero first, full-bleed card with 20 px padding; plan tiles stack; AI brief becomes a
collapsed `details`-style card showing the first two sentences + "Read full brief". Sticky bottom bar is
the tab bar only — no floating action button competing with it.

**Accessibility.** The hero metric is a `<data value="86">86 µg/m³</data>` inside a `<h2>`-adjacent
definition list; the Air Ledger has `role="img"` with an `aria-label` ("Moderate band, 3 of 6") plus a
visually available text equivalent, and the indicative-band disclosure is real text, not a tooltip or an
`aria-label`; when a value exceeds the meter's display ceiling the ledger adds a note that the marker is capped
while the Severe category continues. Chart is paired with a `<table>` in a disclosure ("View as table")
so the series is reachable without vision. No information conveyed by colour alone.

**AI.** AI-1 briefing: 3–5 sentences, ends in one action; `AiBadge` with model name; `EvidenceBar` under
it listing source ids; `Explain` and `Not right?` controls.

**Dependencies.** `GET /api/air-quality` (current + 24 h forecast), `POST /api/ai/briefing`, deterministic
`buildDailyPlan`, `deriveBand`, `assessFreshness`, `scoreConfidence`.

---

## 4. Screen B — Indoor Air Guardian (`/indoors`)

**Purpose.** Turn household facts into a prioritized, affordable indoor-air action plan.

**Target user.** Families, conscious households, RWA members.

**Main task.** Leave with the next three things to do at home.

**Hierarchy.** Header band with one line of purpose (not a photo hero) → status/notice → household form
(desktop left, 5 cols; mobile after the plan summary) → action plan by tier (main) → purifier sizing →
AI Indoor Coach.

**Tier filter labels carry computed counts:** `Free (3)` · `Low cost (2)` · `Equipment (1)` — counts come
from the plan, never typed. The sizing card footer credits the basis verbatim: _"Formula from the US EPA
guide to residential air cleaners. ACH is a target you can change, not a measurement."_

**Components.** `IndoorStatusNotice`, `HouseholdForm`, `ChoiceChips`, `MeasureField` (L/W/H),
`ActionPlan`, `ActionTierGroup`, `ChecklistItem`, `EffortTag` (Free / Low cost / Equipment),
`PurifierSizing`, `FormulaBlock`, `AiSurface` (Indoor Coach), `EvidenceBar`.

**Interactions.** Editing any answer re-runs the deterministic plan in < 100 ms (pure function, no
network). Tier filter is a segmented control with counts. Room dimensions are optional; typing them
enables the sizing card. "Explain my plan" calls AI-3. An optional final question — _"Anyone under 10 at
home?"_ — changes tone and timing only, and says so next to the field.

**States.**

- _Empty (no profile)_: form open, plan area shows an empty state explaining what will appear and why we ask.
- _Partial_: answers incomplete → plan renders what it can and marks missing inputs.
- _Loading_ (AI only): coach card shows 3-line skeleton; plan itself is instant.
- _Success_: plan + sizing + coach.
- _Unavailable_: if provider air data is down, the outdoor-derived part of the plan is replaced by
  "outdoor estimate unavailable — indoor actions still apply".
- _Error_: sizing with invalid numbers → inline field errors, never a NaN.
- _Stale_: outdoor component flagged in the notice.

**Mandatory notice (always visible, not dismissible):**

> **No indoor measurement.** This app has no indoor sensor. Everything here is guidance based on your
> answers and the outdoor estimate — not a reading from your home.

**Mobile.** Status notice directly under the title; form collapses into accordion groups (Home · Sources ·
Room size); plan appears above sizing; each action row is 44 px+ with the checkbox on the leading edge.

**Accessibility.** Grouped fieldsets with legends; choice chips are real radio/checkbox inputs visually
restyled (not divs); formula is text, not an image; the sizing result has `aria-live="polite"`.

**AI.** AI-3 Indoor Coach: narrates and prioritizes the _existing_ plan, explains tier reasoning, never
adds actions. Deterministic fallback: the plan itself with tier headings.

**Dependencies.** `POST /api/indoor/plan`, `POST /api/indoor/purifier-sizing`, `POST /api/ai/indoor-coach`,
`buildIndoorPlan`, `sizePurifier` (CADR = volume × ACH, assumptions explicit).

---

## 5. Screen C — Journey Planner (`/journeys`)

**Purpose.** Compare travel modes on three independent impacts and let the user choose with eyes open.

**Target user.** Commuters and parents doing the school run.

**Main task.** Choose a mode with the trade-off understood.

**Hierarchy.** Journey inputs (5 cols) → mode comparison (7 cols) → impact ledger (full width, three
equal columns) → what-if control → AI explanation. On mobile: inputs → mode cards (horizontal snap) →
ledger stacked as three rows → what-if.

**Components.** `JourneyForm`, `NumberField`, `ModeChips`, `ModeCard` (icon + mode + one-line character),
`ImpactLedger`, `ImpactColumn` (Exposure / Emissions / Cost), `ValueCell` with `kind` badge,
`WhatIfControl` (time shift + mode swap), `FormulaBlock`, `AiSurface` (trade-off narration).

**Interactions.** Mode cards select on tap; ledger updates deterministically; selecting a mode never
labels it "best". Time-shift slider moves the journey start across the forecast and recalculates exposure
opportunity + band. Cost is only shown when the user provided it.

**States.**

- _Empty_: example journey prefilled and labelled "Example — adjust to your trip".
- _Incomplete_: fewer than 2 modes → ledger explains "choose at least two modes to compare".
- _Success_: three ledgers with `kind` badges (`Exposure opportunity`, `Not available`, `Your input`).
- _Unavailable_: emissions cell = `Not available` + reason + "Why we don't estimate this" link.
- _Error_: distance 0 or > 100 → inline validation with the allowed range.
- _Stale_: forecast used for exposure opportunity is timestamped in the ledger footer.

**Hard rule.** No composite score, no "greenest" badge, no rupees-per-kg framing. The three columns are
visually equal in weight; a selected card changes border/background only.

**Mobile.** Mode cards become a horizontally scrollable row with visible partial next card (snap
points). Ledger rows stack; each row shows label, value, `kind` badge on its own line.

**Accessibility.** Mode selection is a `group` of toggles with `aria-pressed`; comparison table has real
`<th scope>` headers and a caption; the what-if slider has a visible numeric readout and keyboard arrow
support.

**AI.** AI-4 What-if: explains the meaning of the difference and its limits. Fallback: a deterministic
sentence template per comparison.

**Dependencies.** `POST /api/journey/compare`, `POST /api/ai/what-if`, `compareJourneys`, `exposureOpportunity`
(PM2.5 concentration category + minutes, never a dose), `emissionAvailability` (unavailable for every mode;
the qualitative `emissionClass` was withdrawn), `userCost` (entered fare only — fares are never summed).

**As built (Phase 3.2-b).** The screen ships the parts that do not need a model, and it differs from the
target above where the target assumed one number per mode:

- **Layout.** Notice (what this is / is not) → published forecast window + freshness + provenance → trip form
  → result region. The result is, in order: **one** journey-level exposure panel, the mode rows (emissions and
  cost as separate columns), fare differences, the limitation list, and source/timing.
- **Exposure appears once.** There is no per-mode exposure column and no impact ledger with an exposure cell per
  mode: the forecast is a regional model grid, so repeating it per mode would present one value as three
  measurements. The panel names the anchor point and how far it is from the departure (≤ 90 min).
- **The category is qualified in visible text**, not in a tooltip: "indicative CPCB reference band … 24-hour
  concentration breakpoints applied to a three-hourly value … not an official CPCB AQI value or a 24-hour
  average." The limitation list repeats the same code (`cpcb_24h_reference_3h_forecast`).
- **Emissions are "Not modelled" in every row**, with one explanatory line. There is no class, no kg, no zero
  for walking, and nothing to sort by.
- **Fare differences, not totals.** A pair is listed only when both fares were entered; the value is a signed
  difference between two alternatives (`Walk − Bus: −₹15`). No "cheaper", no "saving", no total.
- **States.** The result region has `data-state` = `idle | pending | ready | rejected | metadata | source |
error`. A `ready` result may still carry a typed exposure absence: `insufficient_input` (no duration),
  `no_observation`, `observation_expired`, `outside_forecast_coverage`, `forecast_gap`, `source_unavailable` —
  each with its own sentence and no placeholder number.
- **Deferred.** The time-shift what-if control and the AI-4 explanation are later slices (OD-3.1/3.7/3.11);
  nothing on this screen calls a model.

---

## 6. Screen D — Community Clean-Air Brief (`/community`)

**Purpose.** Give a building or neighbourhood a shared, honest picture plus coordinated actions.

**Target user.** RWA office bearers, apartment groups, school parent groups.

**Main task.** Pick 2–3 coordinated actions and share the brief.

**Hierarchy.** Region + coverage card → forecast trend → "What this covers" (coverage facts) →
"Not a ward measurement" notice → community action library → selected-actions summary → share.

**Components.** `RegionHeader`, `CoverageCard`, `ForecastChart` (shared with Today), `LimitationNotice`,
`CommunityActionCard`, `SelectionTray`, `CopySummaryButton`, `ShareButton`, `DemoBadge`, `EvidenceBar`.

**Interactions.** Selecting actions updates a local tally ("3 of 4 selected"); "Copy summary" writes a
plain-text brief that _includes_ the limitation line and the attribution; `navigator.share` used when
available, otherwise clipboard + toast.

**States.**

- _Success_: all regions populated.
- _Unavailable_: no forecast → coverage card shows what is missing; actions still render (they are
  seasonal and general, and labelled as such).
- _Empty_: no actions selected → tray shows "Pick an action to build your brief".
- _Error_: clipboard denied → fallback dialog with a `<textarea>` and "Select all".
- _Stale/Demo_: both labelled in the coverage card.

**Hard rule.** No submissions, no comments, no likes, no rankings, no accusations, no "neighbours
reporting". The community surface is a _brief_, not a feed.

**Explanation-of-absence pattern (adopted from the boards).** Where something is missing, say what is
missing and why showing it would be dishonest, in full sentences — the board's footer is the model:

> "A seven-day observed trend is not shown. This build reads a forecast horizon, not a historical series,
> and inventing the difference would be a fabrication."

Shorter variants are used in place (`12-hour trend` in the chart header, with the full sentence in
`/methodology#absence`). This pattern replaces every generic "No data" empty state in the product.

**Mobile.** Coverage card collapses to a 2×2 fact grid; actions are full-width cards; the share action is
a sticky bottom-of-content button within thumb reach.

**Accessibility.** The chart keeps its table fallback; the selection tray announces count changes via
`aria-live="polite"`; the copied summary is also announced.

**AI.** Optional: no AI call on first paint. "Summarize for our group" generates a short, shareable
paragraph from the same facts, with an AI label retained in the copied text.

**Dependencies.** `GET /api/community/brief` (the only community endpoint), the shared forecast path
(`getAirQualitySnapshot` → `buildTodayView`), `buildCommunityBrief`, `formatShareSummary`.

**As built (Slice 3.3, 2026-11-24).** What shipped differs from the plan in four deliberate ways:

| Plan                                         | As built                                                  | Why                                                                                                                              |
| -------------------------------------------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| "3 of 4 selected"                            | `n of 3`, with 2–3 required for a shared brief            | The owner's brief fixed the cap at three; a fourth choice disables visibly rather than silently failing                          |
| Separate `CopySummaryButton` / `ShareButton` | One "Review and share" action opening a native `<dialog>` | The reader must be able to inspect the exact text; copy and share then use the same string                                       |
| `GET /api/air-quality/forecast`              | Not built, and not needed                                 | The brief carries the same published points from the same snapshot; a second forecast endpoint would be a second source of truth |
| AI paragraph ("Summarize for our group")     | Not built (OD-3.11, ADR-030 not proposed)                 | A fifth AI workflow doubles the prompt/eval surface for one sentence; no AI call occurs on first paint or during the flow        |

The coverage card shows: coverage (regional model grid — Mumbai area), forecast horizon (12 hours from the
first published point), observation averaging period (`1 h mean`, from the source), forecast point spacing
(derived from the published timestamps), sample generated (the model-run time, only when present) and
"no stations configured in this data source". The trend is five published three-hourly points; the table
fallback carries all five.

The selection is component state only — no cookie, no `localStorage`, no server call. A zero selection still
produces a copyable brief (limitation + attribution + sample label), and the tray says what to do next.

---

## 7. Screen E — BreatheWise AI Copilot (`/copilot`)

**Purpose.** A real, contextual, evidence-bound assistant — the product's signature capability.

**Target user.** Anyone with a follow-up question; the parent who wants their own situation addressed.

**Main task.** Get a specific, trustworthy answer to a question about today, their home, or their trip.

**Hierarchy.** Header (title + `Powered by Gemini` chip + scope chip + New chat) → conversation →
suggested prompts → composer. Evidence lives _inside_ each answer, not in a side panel on mobile.

**Components.** `CopilotHeader`, `ScopeChip`, `ConversationList`, `UserMessage`, `AiAnswer`
(`directAnswer`, `why[]`, `limitation`, `evidenceIds[]`), `EvidenceChips`, `EvidencePanel` (drawer on
mobile, inline accordion on desktop), `SuggestedPrompts`, `Composer`, `AiDisclosure`, `RefusalCard`,
`RateLimitNotice`.

**Interactions.**

| Trigger                   | Result                                                                                                                  |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Suggested prompt          | Fills + sends                                                                                                           |
| Send                      | Optimistic user bubble, streaming answer, `Stop` control                                                                |
| Evidence chip             | Opens panel: source, timestamp, resolution, confidence, demo flag                                                       |
| "Why this advice?"        | Adds a structured why block (deterministic rule reference)                                                              |
| "Explain in simple words" | Re-ask with `style: plain`                                                                                              |
| "Not right?"              | Opens 3 quick reasons (too general / wrong context / missed my home) — feedback stored locally, no free text by default |
| New chat                  | Clears thread (confirm if > 4 messages)                                                                                 |

**States.**

- _Empty_: 3 contextual suggested prompts + one line on what it can and cannot do.
- _Streaming_: direct answer types in; evidence chips appear only after validation passes (never before).
- _Validated success_: answer + chips + limitation.
- _Refusal_: `RefusalCard` with a calm explanation and 2 redirect options.
- _Fallback_: model output failed schema or evidence validation → `FallbackAnswer` shows deterministic
  explanation with "This answer did not come from AI" meaning preserved.
- _Rate limited / budget_: inline notice, composer disabled with a reason, suggestions still clickable? No — disabled with same notice (one honest state, not two).
- _Offline_: composer disabled with "AI needs a connection"; existing thread readable.
- _Error_: one inline error card with `Retry`, preserving the question text.

**Mobile.** Full-height sheet from the top-bar `sparkles` control or a context action, with a back
chevron in the header (the boards' pattern). Composer sits above the safe area with the send button in the
thumb arc; keyboard opening preserves scroll position (visualViewport API); evidence panel is a Vaul
sheet at 85 % height. The sheet is deep-linkable, so closing and reopening restores the same scope.

**Desktop.** Two-column: conversation (max 720 px measure) + a sticky 320 px evidence rail that mirrors
the selected answer's evidence. Conversation column centred at 1440.

**"Why this advice?" block (from the boards).** Inside an answer, a three-tile grid: **Forecast trend** ·
**Data source** · **Limitation** — each one line. This is the inline, low-friction version; the full
`WhyThisAdvice` sheet (used / not used / limitation + rule id) stays available behind "More detail".

**Accessibility.** One `aria-live="polite"` region, on the newest answer only (no streaming region exists: the
answer arrives whole, OD-3.12); the composer is a
`textarea` with `Enter` to send and `Shift+Enter` for newline (documented in helper text); messages are a
`list`; evidence chips are buttons with `aria-expanded`; focus returns to the composer after each send;
reduced-motion removes the typing effect (blocks appear).

**Dependencies.** `POST /api/ai/copilot` (one JSON response, two scopes), `POST /api/ai/briefing`, evidence allowlist builder,
`validateEvidence`, `fallbackAnswer`, rate limiter, consent gate.

---

## 8. Shared surfaces

| Component       | Used on                                           | Notes                                                                     |
| --------------- | ------------------------------------------------- | ------------------------------------------------------------------------- |
| `EvidenceBar`   | Today, Indoors, Journeys, Community               | One per screen; expands into a table of source rows                       |
| `DemoBadge`     | Sidebar footer + hero captions + copied summaries | Stone, hatched, never amber (amber = air-quality caution)                 |
| `AiBadge`       | Every AI block                                    | Sparkle glyph + model name + "AI-generated"                               |
| `WhyThisAdvice` | Dialog/sheet from any recommendation              | Three sections: used · not used · limitation                              |
| `ValueCell`     | Everywhere a number appears                       | Renders value, unit, `kind`, source tooltip, and `Not available` + reason |
| `EmptyState`    | All                                               | Says what belongs here + one action                                       |
| `ErrorState`    | All                                               | Plain-language cause + retry + error id                                   |

---

## 9. Content model (copy rules per surface)

- Metric captions state the _nature_ of the value: "Regional model estimate, not a station reading" or
  "Station reading, 3.2 km away".
- Every AI block ends with a limitation sentence, in `--text-secondary`, not hidden.
- Button labels are verbs with objects: "Compare modes", "Copy brief", "Explain this advice".
- No exclamation marks. No "Breathe easy!". No emoji anywhere in UI chrome (the reference image's waving
  hand is deliberately dropped).
- Numbers always carry units; units are separated by a non-breaking space (`86 µg/m³`).
