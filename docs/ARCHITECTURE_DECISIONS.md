# Architecture Decisions — BreatheWise AI 2.0

**Status:** Phase 0. ADR-001 … ADR-018 proposed and awaiting owner approval. Format: context → decision →
consequences → alternatives rejected. Superseded decisions are kept, never deleted.

---

## ADR-001 — Modular monolith over services

**Context.** Five destinations, one team, zero budget, a 5-minute demo. The only boundary that protects
the product promise is _deterministic vs generative_, which is a code boundary.
**Decision.** One Next.js app with five internal layers (routes → features → services → domain →
contracts) and lint-enforced import laws.
**Consequences.** One deploy, one test runner, no network trust problem. Domain stays pure and fast.
Refactoring one destination cannot break another's data path.
**Rejected.** Separate AI service (adds ops for no isolation gain); BFF + client SPA (duplicate routing).

## ADR-002 — Keep the known-good stack

**Context.** Next 16 / React 19 / TS strict / Tailwind 4 / Zod 4 / Vitest / Playwright already ship in our
previous four products and are verified current.
**Decision.** Keep it. **Installed in Phase 1:** `@base-ui/react` (via shadcn/ui), `lucide-react`,
`sonner`, `clsx`, `tailwind-merge`, `class-variance-authority`, `geist` (fonts, ADR-022). **Deferred (ADR-019):**
`cmdk`, `vaul`, `number-flow`, `motion`. **AI phase only:** `@google/genai`.
**Consequences.** No migration risk; velocity preserved; runtime dependency count well under 20.
**Rejected.** Vite/React Router (loses RSC data fetching and streaming ergonomics); Remix (equivalent
capability, more migration); SvelteKit (team familiarity).

## ADR-003 — `EvidenceValue<T>` as the only number type

**Context.** Data honesty is the product. Previous incident class: a number rendered without provenance.
**Decision.** Domain functions return `EvidenceValue<T>`; every renderer accepts only that type; a
validator rejects `value === null` without a `reason`, or any value missing `sourceId`/`kind`/`isDemo`.
The AI context serialiser refuses non-`EvidenceValue` input.
**Consequences.** "No fabricated numbers" becomes a type error rather than a review opinion. Slight
verbosity in every view model. Tests can assert honesty structurally.
**Rejected.** A `metadata` side-channel object (drifts); trusting components to look up provenance.

## ADR-004 — shadcn/ui on Base UI, Radix rejected

**Context.** shadcn/ui made Base UI the default in July 2026; new components and docs target it first.
Base UI is `@base-ui/react@1.9.0`, MIT, by the Radix/Floating UI authors, and adds Combobox, Autocomplete,
Number Field, Toast and Preview Card that Radix never shipped. Radix remains supported, not deprecated.
**Decision.** shadcn/ui components copied into `src/components/ui`, on Base UI. Radix is not installed.
**Consequences.** One primitive layer; components are owned code (licensed MIT, attribution kept); the
`asChild` → `render` API applies; a future migration is unnecessary.
**Rejected.** Radix (a second-class path for new components, and a duplicate primitive layer if we later
need Combobox); MUI/Ant (opinionated look we would fight); Mantine (same); headless UI (fewer primitives).

## ADR-005 — AI surfaces leave lavender for teal "AI Mist"

**Context.** The supplied concept boards use lavender surfaces and a purple sparkle for AI. Purple is the
single strongest "generic AI product" signal, and it sits outside the brand's forest/teal/ivory world.
**Decision.** `--surface-ai: #EFF6F5` (teal-50) with `--border-ai: #DAEBEA` and a teal-bronze sparkle.
AI stays recognisable through _four_ signals: tinted surface, sparkle glyph, `AI-generated` badge with the
model name, and an evidence panel — not through a borrowed hue.
**Consequences.** One coherent palette; AI is still unmistakable. Reversible by changing one token.
**Status.** **Accepted by the owner on 2026-11-24 (O-1).** Teal AI Mist ships; lavender does not.
**Rejected.** Keep lavender (brand incoherence); monochrome AI (indistinguishable from data).

## ADR-006 — Demo badge is stone, amber is reserved for air-quality caution

**Context.** The concept boards use amber both for "Demo data" and for air-quality warnings, so neither
reads reliably.
**Decision.** `DemoBadge` = stone surface with a hatched pattern and the words "Demo data". Amber and clay
are used **only** for air-quality band/caution semantics.
**Consequences.** Provenance and risk become two visually distinct systems. Requires a hatch pattern in
CSS (`repeating-linear-gradient`), which is cheap and works in both themes.

## ADR-007 — No accounts, no server-side household persistence

**Context.** The challenge needs personalization; the brief forbids unnecessary identity and the product
must work for a judge with no setup.
**Decision.** Household profile, plan check state, consent, language and saved views live in
`localStorage` under a versioned key (`bw.v1.*`). No auth, no cookies beyond a preference cookie, no
database. Server requests carry the household facts in the request body only for the duration of the call.
**Consequences.** Nothing to breach; nothing to migrate; a new browser is a new user (acceptable for a
household tool). Losing local storage loses personalization — mitigated by an export/import JSON in Phase 4.
**Rejected.** Anonymous server sessions (still a database + a breach surface); accounts (explicitly out of
scope).

## ADR-008 — No database in the MVP

**Context.** Every feature is derivable from a provider response + local preferences. A database would add
a schema, migrations, backups and threat surface with no user benefit.
**Decision.** No DB in the runtime path. Drizzle + Postgres remain a documented option for AI evaluation
storage in development only (`docs/DATABASE.md` §5).
**Consequences.** Deploy is stateless; rollback is a redeploy. "Database: not configured" is a valid,
healthy state reported by `/api/health/ready`.
**Rejected.** SQLite in the repo (fixtures already cover demo determinism).

## ADR-009 — Provider mode is explicit; demo data is recorded, never authored

**Context.** Synthetic numbers silently mixed with live data is the failure mode this challenge punishes.
**Decision.** `AIR_QUALITY_PROVIDER=demo|open-meteo`. One request is served by one provider. Fixtures are
_captured_ provider responses stored with a manifest (`capturedAt`, endpoint, source, licence). Nothing in
`data/fixtures` may be hand-typed. `isDemo` is set by the adapter, appears on every surface, and is part of
every export and copied summary.
**Consequences.** Deterministic, offline-capable demo; honest provenance; a script (`record-fixtures.ts`)
makes re-capturing trivial.
**Rejected.** A `?demo=1` query flag (easy to lose in navigation); seeding fixtures into a database (opaque).

## ADR-010 — One model provider, allowlisted model ids, structured outputs only

**Context.** The stable Gemini Flash model is free-tier, supports structured outputs and 1M input / 64k
output. The Phase 0 candidate was a preview id; the owner has directed a stable default instead. Model names
change, so the id must never be hardcoded into a call site.
**Decision.** `@google/genai` 3.6.x (introduced in the AI phase only), default **`gemini-3.8-flash`**,
env-overridable (`GEMINI_MODEL`) against a boot-validated allowlist of stable ids
(`gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.1-flash-lite`). All calls use
`responseMimeType: application/json` + `responseJsonSchema` + Zod re-validation. No free-text parsing, no tool
calling, no grounding in the MVP.
**Consequences.** Output is always parseable; an unknown or retired model id fails fast at boot rather than
during a demo; no preview model is required to run. Free-tier prompt data may be used to improve Google's
products — disclosed in consent (`docs/SECURITY.md` §6) and mitigated by strict context minimisation.
**Rejected.** Two providers in the MVP (double the eval surface); `grounding` (paid, free tier unsupported,
and would let the model introduce outside numbers).

## ADR-011 — Zod schemas are the single source of AI contract truth, with JSON-Schema mirrors

**Context.** PlainTerms proved this pattern: hand-written `responseJsonSchema` mirrors drift from Zod.
**Decision.** Zod owns validation and types; a JSON-Schema mirror sits beside each schema for Gemini; a
unit test feeds the same payload fixtures through both and asserts identical acceptance. Every object is
`.strict()`.
**Consequences.** Schema drift becomes a failing test. Slightly duplicated definitions, deliberately.

## ADR-012 — Dual authorisation of AI output: schema + evidence

**Decision.** An AI answer is rendered only if (1) it validates against its Zod schema and (2) every
`evidenceId` it cites exists in the allowlisted bundle for that request. Failure of either → the
deterministic fallback replaces the answer, labelled as not-AI. Numbers in AI prose must appear in the
bundle: a numeric-fidelity check extracts all numerics from the output and rejects any not present in the
context (tolerance: formatting of the same value).
**Consequences.** No hallucinated citations reach the screen; the fallback path is exercised by tests
because it is legitimate product state, not an exception.

## ADR-013 — Impact dimensions are three ledgers, never a score

**Decision.** Exposure opportunity, environmental emissions and household cost are distinct
`EvidenceValue`s rendered in equal-weight columns. No function in `domain/journey` returns a combined
number; a lint rule forbids a `score`/`rating` field in the journey contracts.
**Consequences.** Honest trade-offs; a slower demo story (three numbers instead of one badge) that is the
actual product argument.

## ADR-014 — No invented India-specific emissions factors

**Context.** Road transport emission factors vary by vehicle age, fuel, load and city; a single per-km
number would be a fabrication.
**Decision.** `emissionClass` returns a _qualitative class_ (`no-tailpipe` | `shared-transport` |
`tailpipe-at-kerb` | `unknown`) with a cited basis (CPCB/WHO framing on source proximity), and a numeric
value is `not-available` unless a future, verified, citable dataset is added behind the same interface.
**Consequences.** Some screens deliberately show "Not available"; this is designed and explained, not a
gap. See the emissions position in `docs/DATA_SOURCES_AND_LICENSING.md` §6.

## ADR-015 — Server-side AI only; keys never reach the browser

**Decision.** All Gemini calls happen in route handlers. No `NEXT_PUBLIC_*` AI variable exists. A bundle
scan test asserts no `GEMINI` string appears in client chunks.
**Consequences.** No key exposure path; the client cannot be tricked into calling a paid provider.

## ADR-016 — Rate-limit and budget guards before the model

**Decision.** Per-IP token bucket (6 requests/min, burst 3) + a per-instance daily counter (default 200) +
a 500-character input limit + an 8 s timeout + 1 retry with jitter for 429/503 only. Exceeding returns
`RATE_LIMITED` with `retryAfter`, and the UI degrades to deterministic content.
**Consequences.** A judge cannot accidentally exhaust the free tier; abuse costs nothing.

## ADR-017 — One source of truth for a value's nature

**Context.** Recovered from the legacy product and preserved verbatim: `data_kind` stores the _basis_
(observed/forecast/modelled/estimated) and `is_demo` stores _provenance_; the API derives
`dataKind = isDemo ? 'demo' : basis`. Never add `demo` to the basis enum.
**Decision.** Adopt as `EvidenceValue.kind` + `EvidenceValue.isDemo`, with a single derivation function
`displayKind()`.
**Consequences.** No ambiguity between "how was it produced" and "is it a recording". Migration-safe if a
database is ever added.

## ADR-018 — Accessibility and honesty budgets are release gates

**Decision.** No phase is complete until: zero axe serious/critical findings on every route at 390 and
1440; a keyboard-only pass on the primary flow; and 100 % of displayed air-quality values carrying
provenance (asserted by `scripts/verify-honesty.ts` in CI).
**Consequences.** Some visual ideas get rejected late; the product cannot ship a number without its origin.

---

## ADR-019 — Interaction libraries are deferred until an implemented interaction needs them

**Context.** Phase 0 approved cmdk, Vaul, NumberFlow and motion up front. Nothing in Phase 1 needs them:
the Copilot can be a pushed route, sheets do not exist yet, no number changes after an action, and CSS
covers every current transition. An unused dependency is pure surface area (bundle, audit, upgrade).
**Decision.** Phase 1 installs **Base UI + shadcn/ui + Lucide + Recharts + Sonner** only. `cmdk`, `vaul`,
`number-flow` and `motion` are deferred and documented as such in `DESIGN.md` §18 and
`docs/ARCHITECTURE.md`. Each returns only with a justification ADR naming the implemented interaction.
**Consequences.** Smaller bundle and audit surface; the Copilot uses a route with browser-back semantics
(better than a sheet for deep links); numbers cross-fade instead of rolling; motion is CSS.
**Rejected.** Installing everything up front (violates "do not add dependencies without approval" and the
brief's "do not use every library").

## ADR-020 — Hindi ships in the MVP (owner decision O-3)

**Context.** Phase 0 defaulted Hindi to Phase 4 to protect scope.
**Decision.** Hindi ships with the MVP. Every user-facing string lives in `messages/en.json` and
`messages/hi.json` from Phase 1's shell onward; no screen ships hardcoded copy. Values, units and numerals
stay Latin/SI in both languages; only prose, labels and dates localise. The language choice persists in the
browser and sets `<html lang>`.
**Consequences.** ~15 % more copy work per screen, paid once. Requires a copy-key lint before Phase 3.
**Rejected.** Machine-translating at runtime (adds a dependency, a failure mode and a quality risk).

## ADR-021 — Demo data has two provenances: recorded capture vs synthetic demo

**Context.** O-4 forbids live provider requests in Phase 1, so no real capture can exist. Phase 0 said
fixtures must be recorded, never authored — a rule written to stop invented numbers masquerading as
measurements. Those two constraints collide.
**Decision.** `EvidenceValue` carries `demoProvenance: 'recorded' | 'synthetic'`. Until live capture is
approved, demo data is **synthetic** and is labelled differently in the UI: "Sample data for demonstration —
illustrative values, not a reading", never "recorded". Synthetic fixtures live in `data/fixtures/` with a
manifest entry naming the basis, and `verify-honesty.ts` asserts that every synthetic value is displayed with
the synthetic label. A recorded capture, when approved, keeps its capture timestamp and hash and is labelled
"recorded demonstration data".
**Consequences.** The product is honest about the difference between _illustrative_ and _real-but-old_ — a
distinction most demo products blur. The demo story is weaker than a real capture and stronger than a fake.
**Rejected.** Waiting for capture approval (blocks the build); presenting synthetic values as recorded
(a fabrication).

---

## ADR-022 — Phase 1 additions justified one by one

**Context.** The approved scope was a component system, an icon family, charts, toasts and a test stack.
Three things were not on that list and had to be added to build the approved design at all.
**Decision.**

1. **`geist@1.9.2`** (OFL 1.1) — `DESIGN.md` §4 names Geist Sans + Geist Mono. The package ships the font
   files locally; the alternative (`next/font/google`) fetches at build time from a third party, which turns
   an offline build into a failure and adds a remote dependency to a privacy-conscious product.
2. **`clsx` + `tailwind-merge` + `class-variance-authority`** — the standard, tiny primitives behind
   shadcn/ui's component signature. Without them "shadcn/ui as the primitive system" cannot be honoured.
3. **`eslint 10.15.0`** — current stable. Its bundled plugins still declare `^9`, so this is a deliberate
   peer-range exception, verified by a probe import that the boundary rule fires.
   **Consequences.** Two small libraries and one font package, all MIT/OFL, all dev-side except the font.
   **Rejected.** A system font stack (loses the tabular figures the data UI depends on); skipping shadcn
   primitives (would mean hand-rolling a11y for every control).

---

## ADR-023 — The forecast chart is hand-drawn SVG (Phase 2.1)

**Context.** DESIGN.md §11 named Recharts as the chart library. Phase 2.1's brief forbids new dependencies
without approval, and the phase needed exactly one chart: a single-series, six-point forecast with value
labels, three time ticks and a table disclosure.

**Decision.** Draw the one chart as inline SVG from `src/domain/forecast.ts` (`buildChartGeometry`), a pure
function covered by six unit tests. Two geometries are rendered, one per breakpoint (360×200 under `sm`,
720×240 above), because a single scaled viewBox either renders 6 px labels on a phone or 28 px labels on a
desktop. Recharts stays approved-but-uninstalled.

**Why.** (a) No dependency, no bundle, no review of a charting library's a11y in this phase; (b) the path is
a function of the data, so the drawing is testable and byte-identical across renders (no hydration drift);
(c) the table disclosure already carries the accessible form of the data. When a second chart appears
(Journeys comparison, Community trend), Recharts is installed and this chart is reconsidered — not before.

**Consequences.** Chart features beyond a line and dots (zoom, brush, stacked areas) would be hand-built;
that is a deliberate stop, not a strategy. Animation is one `stroke-dashoffset` draw, 400 ms, disabled under
`prefers-reduced-motion`.

**Rejected.** Installing Recharts for one series now (dependency + bundle for a chart with no interactions);
a canvas chart (not accessible, not SSR-safe); a single scaled SVG (unreadable labels at one end).

---

## ADR-024 — Illustration is an original SVG library, not inline art per page

**Context.** The approved boards lean on illustrated atmosphere: a botanical sidebar foot, a Mumbai horizon
behind the greeting, a family in the briefing, and one image per destination card. Phase 2.1 shipped
functional but visually plain. Repeating hand-written `<svg>` blocks inside five components would make every
page its own art project, bloat the client bundle with the same paths, and give no single place to keep the
palette or the accessibility rules.

**Decision.** Ship **29 original SVG files** in `public/illustrations/` across six families (botanical and
environmental, Mumbai, people, indoor, transport, community, AI identity), and expose exactly one React
wrapper — `Illustration` in `src/components/art/` — plus a typed catalogue (`ILLUSTRATIONS`) that records each
file's intrinsic width and height. Rules:

1. Artwork is **decorative by contract**: `alt=""` and `aria-hidden="true"` in the wrapper; every file also
   carries its own `<title>`/`<desc>`. Nothing that matters is picture-only.
2. Artwork is **local and static**: no external image host, no image API, no fonts, filters or raster data,
   and no `<text>` inside an SVG (so nothing needs translating and nothing can be clipped by a locale).
3. Artwork is **never data**: no gauges, no value marks, no arrows implying a measured direction of airflow,
   no map, no ward or street shapes. Narrative scenes only.
4. Palette comes from the existing ramps (forest, sage, ivory, clay, AI Mist teal). A family may be tinted by
   its context, never by a new colour.
5. Dimensions live in the catalogue so `<img>` reserves its box (CLS 0) and art scales by container width.
6. The AI family (mist, copilot mark, explanation) uses AI Mist teal only — no purple, no neon, no glow.

**Why.** One component owns lazy loading, sizing and accessibility; one folder is the single place to audit
weight (189 KB total, largest 19 KB); the pages stay readable; and the artwork can be replaced file by file
without touching a component.

**Consequences.** The illustration library is now a product surface with its own review burden: a new scene
must be drawn to the same flat editorial rules, not dropped in from a stock set. The files are authored with
local scripts kept in `.cache/art` (git-ignored) — the repo carries the SVGs, not the generator.

**Rejected.** Inline SVG per component (duplication, bundle cost, palette drift); a stock icon/illustration
library (licence and sameness); raster images (weight, scaling, no palette control); an image CDN (external
dependency, privacy, and it would break the offline-verification rule).

---

## ADR-025 — Freshness is derived per request from an explicit policy; responses are never cached

**Status:** accepted (Phase 2.2). Owner review pending on the **24 h expiry** value only.

**Context.** Phase 2.1 shipped one synthetic sample (`observedAt` 08:00Z, `generatedAt` 09:00Z) and the screen
said "Sample data" but never said how old the sample was. The documents define freshness only partly:
`docs/TESTING.md` says `< 2 h` fresh, `2–6 h` ageing, `> 6 h` stale and requires unknown/future cases;
`docs/UX_FLOWS.md` F9 shows a stale provenance bar with the values still visible. **Nothing defines when a
sample stops being usable, what the API should serve then, or whether a freshness label may be cached.** The
Phase 2.2 brief forbids inventing thresholds without recording the gap.

**Decision.**

1. **Three documented thresholds are used as written** — fresh `< 2 h`, ageing `< 6 h`, stale `< 24 h` — and
   one is added: **`expired ≥ 24 h`**. After 24 h the sample is still shown in the evidence panel as
   `Recorded sample (not current)`, but no band, no plan, no briefing, no forecast and no API
   `concentration.value` are served from it. 24 h is chosen because the forecast horizon is 18–24 h: a sample
   older than the entire forecast window cannot describe "now" by any reading.
2. **The policy lives in one pure module** (`src/domain/freshness.ts`) with a version string
   (`2026-11-24.1`) that travels in every assessment, so a change is visible in the payload rather than silent.
   Half-open intervals put a value exactly on a threshold into the older state ("2 h old" is ageing).
3. **No clock in the domain.** `assessFreshness({ observedAt, effectiveAt, basis })` takes the effective time.
   Future timestamps inside a 5-minute skew tolerance are treated as `now`; beyond that the state is
   `unavailable` with `reason: "future_timestamp"` — never a negative age and never a clamped "fresh".
4. **Freshness is computed on every projection** — page and API both call `getTodayResult()`, which calls
   `getAirQualitySnapshot()`; a provider returns `observedAt`/`retrievedAt` only, never a state.
5. **`Cache-Control: no-store` on every response**, including 200s. A cached body carries a cached freshness
   label, and that label is false as soon as the clock moves. `no-store` is therefore a correctness
   requirement, not a performance choice, and it replaces the Phase 0 `s-maxage=900` plan for as long as the
   payload contains a derived state.
6. **The fixture declares its own scenario clock.** A fixture's `generatedAt` is the moment it depicts;
   evaluating it against the wall clock would make the demo permanently `expired` (which is why
   `?state=fresh|aging|stale|expired` moves the clock instead of the data). This is surfaced as
   `meta.clock.basis: "scenario"` and a `ScenarioNote` sentence in the hero — the label is what keeps the
   shortcut honest. A live provider will declare `clockMode: "real"` and be evaluated against request time.

**Consequences.** An expired sample has no "current air" surface at all, by type, so a component cannot
render it as one (`TodayView` is a discriminated union). Every new provider must state its clock mode and must
not return a freshness field. The expiry number is a product policy that belongs to the owner: changing it is
a one-line edit in `FRESHNESS_POLICY` plus a version bump, but it must be a recorded decision.

**Rejected.** Re-tuning the documented 2 h/6 h thresholds (they are the documented contract); storing
`freshness` on the fixture or observation (it is not a property of a value); caching the derived state with a
TTL (a cache cannot know when a label became false); clamping future timestamps to `fresh` (it hides a broken
feed); making the whole demo `expired` by evaluating against the real clock (a broken demo is not an honest
demo); a client-side freshness calculation (two clocks, two answers).

---

## ADR-026 — Household answers are a coarse, local, closed-enum profile that reorders advice

**Status:** accepted (Phase 2.3).

**Context.** Phase 2.1/2.2 shipped a family plan that was identical for every household. The documents ask
for personalisation without narrowing honesty: `PRODUCT_VISION.md` (name _their_ household, local by default),
`INFORMATION_ARCHITECTURE.md` (`/settings` → `#household`, five questions maximum, editable, never re-asked),
`UX_FLOWS.md` F1 (Today must render before any question), `SECURITY.md`/`DATABASE.md` (browser-only storage,
key format `bw.v1.<domain>`, `v: 1`, `savedAt`, closed values, no free text). The documented shape carried a
`hasYoungChildren: boolean` and optional room dimensions.

**Decision.**

1. **One documented key per concern.** `bw.v1.household` holds the four household answers; `bw.v1.profile`
   holds area, focus and usual travel (it replaces the unversioned numeric-key object the Phase 1 onboarding
   wrote there). Both are versioned and strict; a legacy or unknown shape is **discarded**, never migrated in
   silence, and the user simply answers again.
2. **A coarse sensitivity answer replaces the children flag.** The stored value is
   `sensitiveMember?: 'yes' | 'no' | 'prefer-not-to-say'` — under-10 is mentioned only inside the question
   text, next to over-65 and breathing conditions. There is no child-specific field anywhere, so no
   child-identifying data can exist even in principle. **`prefer-not-to-say` is a real answer**: it is stored,
   never coerced to `no`, and treated as "not stated".
3. **Nothing is asked before the product works.** Onboarding is six closed questions; steps 4–6 (household)
   can be skipped and save only the preferences. Today renders its full unpersonalised plan with no stored
   data at all, and again after "Clear my data".
4. **Personalisation changes the order and the reason, never a number.** `derivePlan()` gained
   `PlanHouseholdContext` and a `householdReason` code per item
   (`sensitive_member | indoor_combustion | kitchen_exhaust | purifier | null`). Rules:
   morning → `protect_sensitive_member_window` when a sensitive member exists, else
   `shift_outdoor_to_cleanest_window`; afternoon → `ventilate_before_peak`, explained by indoor combustion or
   an under-used kitchen fan; evening → `close_windows_during_peak` when indoor combustion or an indoor focus
   applies, else `hold_outdoor_time_during_peak`. Evidence values, units, confidence and limitation codes come
   from the unchanged forecast; a unit test asserts the evidence sets are identical with and without a
   household.
5. **The server never learns the household.** No route reads it, no request carries it, and there is no
   database. The client re-derives the plan from the **server's own** forecast points with the same pure
   domain function, so the server render and the hydrated render agree until stored answers arrive.
6. **State is read through `useSyncExternalStore`**, with a cached immutable snapshot and a hydrated flag — no
   `setState` inside an effect, no storage read during the server render, no flash of a wrong answer. Settings
   forms are keyed by `savedAt`, so a successful save remounts the form with exactly what was persisted.
   Setting `data-hydrated` on `<html>` gives tests a deterministic "interactive now" signal instead of sleeps.
7. **Storage failure is a state, not an exception.** Quota → `{ ok: false, reason: 'quota' }` and one honest
   notice; storage blocked (private window) → everything works for the visit, nothing persists; a broken key
   is deleted, not repaired.
8. **Clearing is one action.** Settings removes every `bw.v1.*` key in a single confirmed step and reports
   exactly that; a unit test proves unrelated keys survive.

**Consequences.** Phase 2.3 ships with two storage keys, one provider, one store, one pure personalisation
domain and one shared answer control (`ChoiceGroup`/`MultiChoiceGroup`). Indoors gains a household card that
lists applicable levers and states "no indoor sensor is connected". Room dimensions stay unimplemented: no
indoor number exists to feed, so the `MeasureField` from the IA remains deferred to the phase that can use it
honestly.

**Rejected.** Sending the profile to a route (would create server-side personalisation state we cannot
protect); personalising inside the server component (a cookie or a second request would be needed);
`hasYoungChildren` as a stored field (a child-specific flag where a household-level one reads better and
collects less); silent migration of the legacy numeric-key profile (the user cannot see what changed);
client-side "safe/not safe" labels (would be a health claim); room dimensions now (nothing consumes them);
`localStorage` in a React reducer with an effect-based sync (the two effects lint errors this phase fixed).

---

## ADR-028 — Indoor advice and purifier sizing are pure client-side computation over cited data (Phase 3.1)

**Context.** The indoor surface is the one place where the product can give advice without an air-quality
reading — and therefore the one place where it could quietly start inventing one. Phase 3's plan left three
questions open (OD-3.2, OD-3.3, OD-3.9): whether indoor advice needs a server route, whether room size is
persisted, and how a computed number is allowed to appear in an evidence model built for observed numbers.
ADR-026 had already deferred room dimensions because nothing consumed them; Slice 3.1-a is the phase that
consumes them.

**Decision.**

1. **The indoor plan is a pure function.** `buildIndoorPlan(input)` in `src/domain/indoor.ts` reads
   `data/reference/indoor-actions.json`, and returns groups, a notice, and a count. There is no
   `POST /api/indoor/*`, no server component that computes it, no cache and no session. The same input gives
   byte-identical output, which is what makes it testable and what keeps a household answer on the device.
2. **Data, not code, owns the advice.** Each action carries a stable `id`, a `tier`, two translation keys, an
   optional duration, a `priority`, one citation (`source`) and a `basis` sentence stating what the source
   supports and where the app generalises. Adding or retiring advice is a data change with a citation, not a
   JSX edit. The strict schema and a test reject any field named like an effectiveness claim, so
   "reduces PM2.5 by 40 %" cannot be added later without deleting a test that says so.
3. **Tiers are prioritisation, not measurement.** Free actions always precede low-cost, which always precede
   equipment. Within a tier, order is `priority` then `id` (plain string comparison — never
   `localeCompare`, which would make order depend on the device's locale).
4. **Facts gate the set; one fact may promote one row inside its own tier.** Applicability is spelled out
   per action, because several actions are only honest for a home that has the thing being maintained:
   running a kitchen exhaust and cleaning its grille require a kitchen exhaust; suggesting a vented exhaust
   requires that none exists; the HVAC filter action requires a ducted system that takes a filter;
   purifier maintenance requires a purifier, and buying one requires that there is none; burning actions
   require something burning indoors. Beyond the set, one fact may promote one row inside its own tier:
   a sensitive member moves "keep burning away from where someone sleeps" to the top of _free_, and a home
   with no exhaust moves "fit an exhaust that vents outdoors" to the top of _equipment_. Promotion runs only
   over rows that already passed applicability, so it can never surface an action the facts do not support;
   `sensitiveMember` is deliberately absent from the applicability function so it cannot reach the set. This
   keeps ADR-026's promise: personalisation changes _which advice and why_, never a number.
5. **Sizing is arithmetic with a stated assumption.** `sizePurifier({ room, ach })` computes
   `CADR (m³/h) = room volume (m³) × ACH`, rounds to two decimals, and returns the formula, its units, the
   citation, a `basis` sentence and four limitation codes — including `ach-assumption` and
   `not-a-measurement`. Two inputs, two separate policies: the **room** must be real (missing, zero,
   negative, non-finite, partial or over-20 m returns a typed `unavailable` with
   `missing: "room-dimensions"`, and no default room is ever invented), while the **ACH** is a target, so a
   finite value is clamped into 1–12, a missing value uses the documented 4.9 base, and a non-finite value
   uses that same base. An unusable ACH therefore never turns into "missing room dimensions", and the room
   is validated first so the two absences can never be confused. There is no `NaN` and no `Infinity` in
   either state.
6. **Room dimensions are session-only.** They live in component state for the visit, are never written to a
   `bw.v1.*` key, and are never sent anywhere. No storage key was added; `docs/DATABASE.md` §2.1 changes from
   "not stored yet" to "not stored, by design".
7. **A formula may travel with an evidence value, but never changes what it is.**
   `EvidenceValue.present` gains an optional additive `formula` field. `kind` still decides whether a value
   is measured, modelled or estimated, and existing objects without the field remain valid and unchanged —
   pinned by tests against the real Phase 2.1 sample evidence. A computed indoor number is `estimated`, is
   labelled as arithmetic in the UI, and is never rendered as a concentration.

**Correction after owner review (2026-11-24).** The slice first shipped with a weaker, more convenient
applicability rule and one contradiction, corrected here rather than papered over:

- `free/exhaust-every-cook` applied to every home, including homes with no exhaust — telling someone to run
  something they do not have. It is now gated on `kitchenExhaust !== "no"`, and its "you have no exhaust"
  explanation was deleted with it.
- `low-cost/hvac-filter` applied to every home, which is a purchase suggestion for equipment the reader may
  not own. It is now gated on a session-only `hvac` answer (`yes` / `no` / `not-sure`, missing treated as
  unknown), a fact that is asked for one visit, never persisted, never sent, and not added to the household
  profile.
- `equipment/outdoor-vented-exhaust` now requires that no exhaust exists, and `low-cost/clean-exhaust-grille`
  requires one, so the three exhaust actions are mutually consistent.
- Two action ids were renamed to describe what the action actually asks for — `free/burn-outside` →
  `free/reduce-indoor-burning`, `free/air-out-cleanest-window` → `free/air-out-when-cleaner` — because the
  old ids promised moving a fire outdoors and named a "cleanest window" the app cannot identify from a
  3-hourly regional grid.
- The sizing input no longer rejects out-of-range ACH, which had made `clampAch` dead code and turned a
  clamped value into a validation error. The clamp is now the single owner of ACH, and `sizePurifier` calls
  it directly after validating the room.
- Citations were corrected: `sizingSource` now points at the publication its URL actually serves (_Guide to
  Air Cleaners in the Home_, 2nd edition); the 4.9 base is described as this app's rounded derivation of EPA's
  minimum-CADR-by-room-area table at an 8-ft ceiling (0.65 × 60 / 8 = 4.875), not an EPA or AHAM target; the
  grille and filter actions cite EPA's cooking guidance; the vented-exhaust action carries a
  professional-installation and combustion-backdrafting caveat; the indoor-burning action asks for less
  burning rather than a move outdoors and stays separate from the smoking advice; the sensitive-sleeper
  explanation is a general precaution, not a medical conclusion; and the airing action is conditional on
  outdoor air quality and weather instead of promising a cleanest hour.
- The contract now enforces what the engine already did: an action's id prefix must match its tier, ids are
  unique inside a plan and inside the reference data, tier groups are unique and ordered, each action sits in
  a group of its own tier, `actionCount` equals the rows returned, and every source URL is `https`.
- Metadata dates were corrected to the day the work was actually done (2026-11-24). No `retrievedAt`,
  `verifiedAt` or `updatedAt` claims a date after its evidence, and a test pins that a citation date is never
  in the future and never after `updatedAt`.

**Consequences.** Slice 3.1-b can only display what the plan returns; it cannot invent an action, reorder a
tier, or print a percentage. Adding an action requires the reference JSON, both dictionaries (EN and HI) and
the closed ID vocabulary to move together — three deliberate edits instead of one careless one. Hindi parity
is covered by the existing `findMissingKeys()` test, which now also covers the indoor keys. The indoor coach
(Phase 3.4) inherits the same action IDs, so the model can rank advice but cannot introduce a new one.

**Rejected.** A server endpoint for indoor advice (the request would carry room dimensions and household
answers for no benefit); persisting room size (a new data class for a number only used during a visit);
keeping the action list in a component (`tsx` is not a place for a citation); effectiveness percentages or
"clears smoke in 20 minutes" (unsupported by the cited sources, and the minutes field is documented as an
instruction, not a clearance time); interpolating ACH hour by hour (false precision from a 3-hourly
forecast); `localeCompare` ordering (non-deterministic across devices); a `measured` branch for indoor
values (there is no indoor sensor).

## ADR-029 — Journeys classify PM2.5 concentration, anchor on the departure instant, and never merge dimensions (Phase 3.2, corrected 2026-11-24; amended 2026-11-24)

**Context.** `/journeys` compares travel modes on three dimensions. The forecast behind it is a **PM2.5
concentration** on a regional three-hourly grid, so two questions have to be answered honestly: which CPCB
row classifies a concentration, and which published forecast point applies to a given departure. The first
Phase 3.2-a build answered both wrongly — it classified µg/m³ with the 0–500 NAQI sub-index cut-offs, and it
selected an anchor by circular hour-of-day arithmetic. Both are corrected here, and the owner's amendments
also remove the summed fare total and keep exposure journey-level.

**Decision.**

### 1. Classify by the pollutant's concentration row, never by the NAQI index

The bands are the CPCB **PM2.5 concentration** categories (source:
`https://airquality.cpcb.gov.in/ccr_docs/About_AQI.pdf`, PM2.5 row): 0–30 Good, 31–60 Satisfactory, 61–90
Moderate, 91–120 Poor, 121–250 Very Poor, above 250 Severe. `classifyConcentration(pollutant, value)` owns
this and nothing else may: the old `classifyBand(index)` and the `BANDS`/`BAND_THRESHOLDS` index table are
**removed**, not deprecated, because keeping them beside a concentration type is exactly the silent
reinterpretation this ADR forbids.

- The output label lives in **one shared contract constant**, `src/contracts/air-quality.ts` →
  `CONCENTRATION_BAND_BASIS = "CPCB PM2.5 concentration category"`. The fixture contract and the domain both
  import it (no duplicated string), and the API echoes it, so no surface can call the value an AQI or an index.
- The numeric category position is named **`ordinal`** (`band.ordinal` in the API, `bandOrdinal` in a journey
  exposure, `BandDefinition.ordinal` in the domain). It was previously `index`, which read like a NAQI sub-index
  value; a category position 1–6 is not an index on a 0–500 scale, and the field name now says so.
- `pm2_5` is the only pollutant with a cited row. Any other pollutant **throws** rather than borrowing the
  PM2.5 table.
- **Fractional rule:** the published ranges are inclusive integers; a value above a published upper bound
  belongs to the next band even by a fraction (30 Good, 30.5 Satisfactory, 250 Very Poor, 250.5 Severe). The
  scale stays monotone and a fraction is never rounded to the safer-looking side.
- The meter marker is positioned **inside the band it is labelled with** (`bandMeterPercent`). `METER_CEILING_UG_M3
= 500` is a **display-only** bound: the concentration itself is never clamped or rounded (800 µg/m³ is shown as
  800), and only the marker position is clipped at the end of the track. When a value exceeds it, the Today view
  carries `meterCapped: true` and the ledger renders an accessible note that the marker is capped at the display
  endpoint while the Severe category continues beyond the scale. 500 is never described as a maximum
  concentration or a maximum category.

### 1a. The band is indicative, because the averaging periods differ

CPCB's PM2.5 concentration breakpoints are **24-hour average** breakpoints. The regional forecast this product
holds publishes **three-hourly** points, and which averaging period each published point represents cannot be
established from the source. Applying a 24-hour table to a three-hourly value is legitimate only if the result is
labelled as such, so:

- Every band carries `indicative: true` (API `band.indicative`, journey `bandIndicative`).
- The typed limitation code **`cpcb_24h_reference_3h_forecast`** is carried by the fixture, by every API
  response, and by every journey exposure.
- `BAND_AVERAGING_DISCLOSURE` (contract layer) states, in both languages, that the band is a CPCB 24-hour
  breakpoint reference applied to a three-hourly regional forecast value and is **not an official CPCB AQI value
  or a 24-hour average**. The ledger shows it; the evidence panel lists the limitation code; the methodology page
  repeats it.
- The published thresholds are used **exactly as published** and are not re-derived. The source's own averaging
  period (`interval`) stays a separate field, so the reader sees the measurement period and the band basis apart.
- If a future source cannot establish _any_ temporal semantics for a value, classification becomes **unavailable**
  rather than assumed. With the current fixture the semantics are known well enough to state the mismatch
  explicitly, which is why the band is shown but qualified.

### 2. One anchor, chosen in absolute time, never interpolated

`nearestAnchor(points, departureAt)` takes an ISO 8601 departure instant and returns the single published
point with the smallest **absolute time difference**. There is no hour-of-day distance, no circular
arithmetic, no wrapping across dates, and no interpolation.

- **Input:** `departureAt` must carry an explicit offset (`Z` or `±HH:MM`); a date-only or local-time string is
  rejected, because the same wall clock is a different instant in a different zone.
- **Encoding the reader's choice:** `indiaDepartureIso(date, time)` turns an India-local date and wall-clock time
  into `YYYY-MM-DDTHH:mm:ss+05:30`. India has no daylight saving, so the fixed offset is exact and the future
  3.2-b picker can encode a local choice unambiguously. The engine then compares instants only, and display is
  always `Asia/Kolkata`, so the same instant typed as `Z`, `+05:30` or `-08:00` renders identically.
- **Coverage:** coverage is the inclusive span from the first to the last published point. A departure before
  the first or after the last point is a typed absence, `outside_forecast_coverage`, not a nearest-guess at the
  edge. Both edges are inclusive, and no value is extrapolated past them.
- **Distance limit:** `MAX_ANCHOR_DISTANCE_MINUTES = 90`. Within coverage, the nearest published point must be
  no more than 90 minutes away; **exactly 90 is valid**, 91 is not. A 3-hourly series always satisfies this, so
  the rule only bites on a **sparse** series (a provider gap), which becomes the typed absence
  **`forecast_gap`** instead of passing a distant point off as current. `minutesFromDeparture` is bounded
  0–90 in the contract.
- **Ties:** an exact tie goes to the earlier timestamp. This also resolves a repeated local clock hour
  deterministically, because two points with the same Asia/Kolkata hour are still two different instants.
- **Limitation:** 3-hourly resolution is stated as `three_hourly_forecast` on every result. A value between
  two points is an invented number and may not be produced.
- **Result:** the anchor's own timestamp is preserved exactly (`anchor.at`), together with its India-local
  `localDate`/`localTime` for display and `minutesFromDeparture`. Rendering happens in `Asia/Kolkata`
  (`DISPLAY_TIME_ZONE`), computed with `Intl`, so the engine still reads no clock.
- The rule is exported as `ANCHOR_SELECTION_RULE` and quoted by the UI, the tests and the docs.

### 3. Exposure is journey-level and appears once

Exposure is the CPCB PM2.5 category of that anchor plus the journey's minutes, with `scope: "journey"`. It is
emitted **once** in `output.exposure`; per-mode rows carry only emissions and cost. Repeating the same value in
three columns would imply three measurements. A pairwise exposure comparison is therefore `not-comparable` /
`regional_not_route` by construction.

The duration is the reader's single journey duration (`durationSource: "user-provided"`). Mode-specific
durations do not exist in this project, and `mode_duration_unavailable` says so on every response.

### 4. Emissions are unavailable for all seven modes

`emissionAvailability(mode)` returns the same `{ state: "unavailable", reason: "no_verified_factor" }` for
every mode: no number, no class, no comparative label, no inferred zero for walking or cycling. This supersedes
the Phase 3 plan's four cited classes; reopening it requires an approved India-specific factor set with a
citation, not a code change.

### 5. Cost is user-provided only, and alternative fares are never summed

A fare exists only where the reader typed one; absence is `state: "not-modelled"` (never `0`). Currency is INR,
the value is preserved exactly, and invalid input (negative, non-finite, above ₹10,000) is **rejected, not
clamped**. The ₹10,000 per-mode maximum is a typo guard, not a claim about typical fares. `totalEnteredCostInr`
and `sumUserCost()` are **removed**: adding the fares of mutually exclusive modes would produce a "total trip
cost" that no one pays. The only cost arithmetic left is a pairwise difference where both fares exist.

### 6. One canonical mode vocabulary (OD-3.4)

Seven modes: `walk`, `cycle`, `two-wheeler`, `bus`, `train`, `metro`, `car`. A household travel answer
preselects by an explicit 1:1 table and never redefines the list; `train` stays the suburban local train and is
never read as `metro`.

### 7. Nothing is combined

The output carries one exposure object, two per-mode dimensions and a pairwise record. There is no score,
rating, winner, recommendation or "greenest" field; both schemas are `.strict()`, so adding one is a contract
change and a test failure.

**Consequences.** The screen can state one **indicative** PM2.5 reference category for the journey, the mode the
reader travels by, a fare they typed, and the pairwise fare differences. It cannot rank modes, cannot call the
value an AQI or an official CPCB category, cannot hide the 24-hour-versus-3-hourly mismatch, cannot sum
alternative fares, and cannot place the departure at a point the forecast does not cover or more than 90 minutes
from one. A what-if control
is a recomputation with a different `departureAt`, which is why the engine takes the instant as an argument and
reads no clock.

**Explicitly rejected.** Classifying µg/m³ with NAQI index cut-offs; keeping `classifyBand`/`BANDS` as an
"index" API fed with concentrations; a duplicated basis string beside the shared contract constant; calling the
category position an `index`; rounding a fractional concentration to the friendlier band; clamping the displayed
concentration at the meter ceiling; describing 500 µg/m³ as a maximum concentration or a maximum category; an AQI
label; presenting the band as an official CPCB category or as a 24-hour average; interpolating or extrapolating
between forecast points; hour-of-day or circular anchor arithmetic; guessing an anchor outside coverage or more
than 90 minutes away; repeating one exposure value per mode; a summed or "total" fare; ranking modes; any
emissions number, class or CO₂ saving; a zero for active travel; deriving a fare from distance or from another
mode's fare.

---

## Decisions resolved by the owner (2026-11-24)

| #   | Question                    | Resolution                                                                               |
| --- | --------------------------- | ---------------------------------------------------------------------------------------- |
| O-1 | AI accent                   | **AI Mist (teal) approved** — ADR-005 accepted                                           |
| O-2 | Legacy app                  | **Unavailable at the checked path**; build independently, do not wait                    |
| O-3 | Hindi                       | **In the MVP** — ADR-020                                                                 |
| O-4 | One live Open-Meteo request | **Not approved** — fixtures + mocked providers only; "regional model grid", no km figure |
| O-5 | Git                         | **Local init approved** if absent; no commit, remote, push or deploy                     |

Remaining owner-gated items: the Open-Meteo commercial/promotional-licence question (blocks any live use
as of this 2026-11-24 record — see the 2026-11-27 superseding note below, which allows the implementation but
not commercial use), the dependency list for the AI phase (`@google/genai`), and the **24 h expiry**
introduced by ADR-025.

Phase 2.3 required no new owner gate; ADR-026 is a design record of decisions the documents already bounded.
Phase 2.4 required no new owner gate either; ADR-027 reconciles the 12 h retention with the Phase 0 draft and
records the plan-identity decision. Owner review of that reconciliation is requested, not assumed.

### Superseding note — O-4, dated 2026-11-27

**History is kept, not rewritten.** The O-4 row and the sentence above are the record of the 2026-11-24
position: at that point a live Open-Meteo request was declined and every phase read fixtures and mocked
providers only. That is what those decisions say and they remain the correct description of the earlier
builds.

**What changed.** The owner subsequently approved implementing the Open-Meteo Air Quality API for the
submission build. It is now the default provider (`src/services/air-quality/open-meteo/`,
`AIR_QUALITY_PROVIDER=open-meteo`), with a closed coordinate list, Zod validation of the real payload, an
8 s timeout, a 30-minute per-area cache and a labelled synthetic fallback.

**Two approvals, only one given.** Implementation approval is not licensing approval, and neither of them
is accuracy validation:

| Question                                                    | State as of 2026-11-27                                                                                                                                                   |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Implementing a live Open-Meteo request in this build        | **Approved** by the owner for the submission build                                                                                                                       |
| Commercial or promotional use of Open-Meteo                 | **Not approved — outstanding.** The free API is CC BY 4.0 for non-commercial use with attribution; commercial use needs a separate licensing review or a commercial plan |
| Validating provider values against CPCB monitoring stations | **Not done.** No accuracy claim is made; values are labelled model-based, never station measurements                                                                     |
| Enabling Gemini / model inference                           | **Not approved.** `AI_ENABLED=false`; no model is called at runtime                                                                                                      |

The Open-Meteo limitations that O-4 was protecting — coarse grid, "regional model grid", no kilometre
figure, no station attribution — still hold in the shipped provider and are asserted by tests.

**Owner acceptances confirmed during Phase 3.1-a (2026-11-24).** ADR-023 (hand-drawn SVG chart, Recharts not
installed) is **accepted**, and the three ADR-026 departures — `sensitiveMember` in place of
`hasYoungChildren`, no room dimensions in Phase 2.3, and the `bw.v1.profile` key — are **accepted as built**.
They were previously listed here as open owner decisions; they are not open any more. ADR-028 records the
indoor decisions the owner approved for Slice 3.1-a (pure client computation, session-only room size, additive
`formula` field).

---

## ADR-030 — Consent is two independent browser-local values, and household facts enter a prompt only when both are on (Phase 3.4)

**Context.** Phase 3.4 establishes the boundary that every later AI surface depends on. The owner decision
OD-3.5 asks for two separate consents — `aiNarration` and `shareHouseholdContext` — both defaulting to off. The
hard constraint is that household answers stay in the browser (ADR-007), while an explanation that mentions a
household necessarily has to reach a model. Both statements have to be true at once.

**Decision.**

1. The record is `bw.v1.consent`, shape `{ v: 1, savedAt, aiNarration, shareHouseholdContext }`, parsed strictly
   and **discarded** (not migrated) if it does not parse. It lives in the same `bw.v1.` namespace, so
   "Clear my data" removes it without a second code path.
2. The two values are independent. Turning narration off never rewrites the sharing answer, and turning sharing
   on never turns narration on. Both are shown as separate rows in `/settings`.
3. `aiNarration` is a **precondition**: with it off, no request is made and every surface renders the
   deterministic fallback. This build additionally has `AI_ENABLED=false`, so no request is possible at all.
4. `shareHouseholdContext` gates the household block, and it is only consulted when narration is on.
   `context.ts` attaches household facts only when **both** are true; otherwise the `household` key is **absent
   from the object**, not `{}` and not `null` — an empty object would still tell a model that a household exists.
5. When sharing is on, only five closed facts travel: `sensitiveMember`, `indoorCombustion`, `hasPurifier`,
   `kitchenExhaust`, `focus`. There is no name, address, age, diagnosis, account, ledger key, plan check state or
   room dimension in the schema, so none can be sent by mistake.
6. Household facts are never stored server-side, never logged and never cached in a per-user way. The cache key is
   a hash of the context bundle id; the household answer changes that id but is not recoverable from it.
7. Consent is device-local and does not follow a reader between browsers. That is a limitation, stated in the
   settings copy rather than hidden.

**Consequences.** Phase 3.5/3.7 ship the two switches; this phase ships the store, the provider and a read-only
status card. A reader can always withdraw by deleting the record. A future server-side deployment that wants
consent enforcement per request must send it explicitly — and since it is the reader's own data, the server
treats the flags as declarations, not as authorisation. The disabled narrator remains the floor: no consent
state can produce a model sentence in this build.

---

## ADR-031 — Synthetic recordings can prove structure, never quality, and the eval harness must say so (Phase 3.4)

**Context.** OD-3.6 requires a three-mode eval harness (`synthetic`, `recorded`, `live`) and forbids a live call in
this phase. A harness that runs 107 cases and prints "pass rate 100 %" would be a fabricated claim: nobody wrote
those candidate answers with a model, and the synthetic text is the build's own. The evaluation document's gates
(schema validity, numeric fidelity, refusal correctness, readability, fallback rate, latency, cost) are all
properties of _model_ output.

**Decision.**

1. `synthetic` is the only mode that runs. Every recording is labelled `mode: "synthetic"`, `synthetic: true`, and
   carries the `promptVersion` and the bundle hash it was written against.
2. Synthetic mode reports **structural conformance only**: how many cases parse and either pass the guards or are
   rejected for the expected reason, and how many adversarial cases were rejected. Those numbers are real and
   asserted in `tests/ai/harness.test.ts`.
3. Synthetic mode must print, as its final line, exactly `QUALITY GATES: NOT MEASURED (synthetic outputs)`. It must
   not print a percentage, a pass rate or any gate from §3 of `docs/AI_EVALUATION.md`.
4. `recorded` and `live` refuse to run until a capture is approved: they exit non-zero with
   "NOT AVAILABLE: this build has no provider call and no captured answers." A missing recording, a
   `promptVersion` drift or a bundle-hash mismatch fails the case loudly.
5. The first measured gate run therefore happens only after an owner-approved live capture, in Phase 4, and it
   must add its report to `docs/PROGRESS.md` before any "AI works" claim is made.

**Consequences.** `scripts/ai-eval.ts` is a structural gate now and a quality gate later. It cannot be quoted as
evidence that the narrator is good, and the docs say so in three places (this ADR, `AI_EVALUATION.md`,
`PHASE_3_4_REPORT.md`). The cost is that Phase 3.4 cannot claim a quality improvement; the benefit is that no
later phase inherits a measurement that was never made.

---

## ADR-032 — Deterministic presentation text lives in the domain, not in a service (Phase 3.5)

**Context.** Phase 3.4 put the deterministic fallback matrix in `src/services/ai/fallback.ts`, which was correct
while only the route used it. Phase 3.5 renders that text: `FallbackAnswer` and `AiPreview` must compose the same
sentences the server would send. `eslint` forbids UI code from importing `@/services/*` ("UI code must not import
services directly. Call a route handler or a server data function"), and that rule is worth keeping: it is the
reason the UI cannot reach a provider by accident.

**Decision.**

1. The composition moves to `src/domain/ai-fallback.ts` — pure functions over the dictionaries, no `server-only`,
   no I/O. Any surface may render it.
2. `src/services/ai/fallback.ts` becomes a `server-only` re-export, so the route, the answer pipeline and the tests
   keep one import path and nothing server-side loses its guard.
3. The rule generalises: **if UI code must render it, it belongs in `domain/` or `lib/`, never in `services/`.**
   `src/services` is for code that talks to a source, a provider or a clock.

**Consequences.** One copy of the fallback text, shared by server and client, so a fallback sentence cannot drift
between what the route returns and what the panel shows. The cost is one extra module and a re-export; the benefit
is that the lint boundary stays absolute instead of being relaxed for presentational convenience (the same reason
the route-inventory test was relaxed deliberately in 3.4, and only for one route).

---

## ADR-033 — One privacy fact, one place, one screen (Phase 3.5)

**Context.** Reviewing the first 3.5 build found the same sentence twice on `/settings` ("AI is not configured in
this build…", once as the amber status note and once inside the disclosure) and the free/paid data-use statement
twice on `/methodology` (once in the disclosure, once in the verified panel). Neither was false. Both were
emphasis, and emphasis on a privacy claim reads as anxiety, not clarity.

**Decision.**

1. A given fact appears at most once per screen; if two components own the same fact, one of them takes a prop to
   omit it (`AiDisclosure showDataUse={false}` on `/methodology`, where the page's own verified panel owns it).
2. The duplicate must be removed by **deleting the copy**, never by softening one of the two statements into
   something vaguer.
3. A regression is a copy review item, not a test: the E2E asserts presence and honesty, not absence of emphasis.

**Consequences.** Copy changes are now part of the visual review loop (three defects were fixed this way in 3.5:
the disabled switch affordance, the chip wrapping at 390 px, and the refusal icon alignment). The risk is a fact
that quietly disappears when its owner changes; mitigated by the tests that assert each load-bearing fact exists
somewhere on its screen.

---

## ADR-034 — A briefing answers `200` for handled failures, and its facts id is recomputed server-side (Phase 3.6)

**Context.** Two decisions had to be made while wiring AI-1, and both are about honesty rather than HTTP taste.

1. Copilot (Phase 3.4) maps a failure to its own status: a timeout is `504`, an invalid candidate answer is `502`,
   a spent budget or a spent minute is `429`. Briefing is different in kind: the reader did not type anything, and
   the screen they asked about is already complete without the narrator. A `502` there would tell a reader the
   _page_ failed, and browsers and proxies act on status codes (retries, error pages, monitoring).
2. `POST` bodies cannot be trusted to describe the screen. A facts id could be replayed from yesterday, from another
   area, or invented. Narrating it silently would produce a fluent answer about facts the reader is not looking at —
   the most convincing possible version of the "no invented values" failure.

**Decision.**

1. Briefing returns **`200` with the deterministic fallback and a precise reason code** for every handled failure
   (disabled, timeout, upstream 429, invalid output, unknown evidence, numeric or unit mismatch, empty answer, source
   unavailable). Only a rejected request (`400`) and the local rate guard (`429`) are transport errors. Copilot keeps
   the status-per-code mapping; the difference is documented in `docs/API.md` §4.0/§4.1 rather than left implicit.
2. `factsId` is a hash of the facts (`fixtureId`, area, effective time, pollutant, unit, value, band, peak, cleanest,
   plan rule ids). The Today page computes it server-side, the route **recomputes** it from its own `getTodayResult`
   view, and a mismatch is `400` with no fallback answer attached. The hash never contains a question, a consent
   value, a household answer or a ledger key, so it cannot be used to probe storage.
3. The client re-validates the returned answer against the contract and the bundle before rendering — not because
   the server is untrusted, but because a response rewritten in transit must not reach the DOM.

**Consequences.** A reader never sees an error page because a narrator was unavailable. The cost is that briefing's
status codes are less granular than Copilot's, which is a deliberate trade recorded here; the reason code in the
body carries the detail. The `factsId` makes stale or cross-area narration impossible without adding a session,
a cookie or server-side state.

---

## ADR-035 — Copilot answers with one JSON document, and says `200` for handled failures (Phase 3.7)

**Context.** The Phase 3 plan designed `/api/ai/copilot` as a Server-Sent Events stream. The preflight audit found
that design could not do what it promised: the provider call sets `responseMimeType: "application/json"`, so a stream
would deliver _JSON syntax_, not sentences — there is no moment at which a partial frame is safe to render. The guards
also need the complete document: evidence ids, numeric matches, unit matches and the refusal shape are all whole-body
checks. Two options were put to the owner: keep SSE and accept "types out a JSON string", or answer with one document.
`OD-3.12` chose Option A.

**Decision.**

1. Transport is **one `application/json` response per question**. No `text/event-stream`, no frames, no
   pseudo-streaming, no typing animation, no incremental rendering. The client reads the body once, validates it with
   `readCopilotEnvelope`, and only then renders an answer, a refusal or the deterministic fallback.
2. **Handled failures answer `200`**: AI disabled, timeout, provider unavailable, invalid output, a guard rejection
   and "no current observation" all return the deterministic fallback with `fallbackUsed:true`, a precise
   `failureCode` and `retryable`. `400` is reserved for a rejected request (including assistant-role history) and
   `429` for the local rate guard, which is the one failure a reader can act on and therefore gets the only status
   the browser surfaces with `Retry-After`.
3. Stop is an `AbortController` on the browser request. The copy says the request was stopped and nothing further
   was sent; it does not claim the upstream provider stopped, which this build cannot observe.

**Consequences.** Latency is the whole answer instead of its first sentence — acceptable for two to four sentences
and cheaper to reason about. Caching keys on the complete bundle (`cache.ts`), which a stream would have made
awkward. The cost is that a slow answer shows a pending state rather than progress; the pending state is one
`role="status"` line and never pretends to be text. ADR-034's status mapping now applies to both workflows, so the
API has one failure ladder instead of two.

---

## ADR-036 — The Copilot scope allowlist is `today` and `community`, and an unsupported scope is explained (Phase 3.7)

**Context.** A deep link can name any origin: the top-bar sparkles on `/indoors` and `/journeys` carry
`?scope=indoors` / `?scope=journeys`. The earlier design resolved that to a prompt hint and quietly answered from
Today's facts, so the screen said "Indoor plan" while the model saw outdoor readings. The alternative — letting the
client send the indoor plan or the journey it computed — would break the oldest rule in this project: a request may
never carry a fact.

**Decision.**

1. `COPILOT_SCOPES = ["today", "community"]` (OD-3.13). The server derives both bundles itself: `today` from
   `getTodayResult` via `evidenceFromTodayView`, `community` from `getCommunityBrief` over the same view via
   `evidenceFromCommunityBrief` (which adds the trend, coverage window and station count, and deliberately drops the
   peak, the cleanest window and the plan rules). Any other value is `400`.
2. A link naming `indoors` or `journeys` renders an **explicit panel**: what was requested, why this build cannot
   answer it (it would need browser-held facts), that nothing was sent, and two buttons — _Continue with today's air
   data_ / _Continue with the Community brief_. The composer stays disabled until one is chosen, and the scope chip
   afterwards describes the scope the server actually used.
3. Switching scope starts a new thread (`key={scope}`), so a conversation never mixes two evidence bundles.

**Consequences.** The gap between the top-bar sparkles and this screen is now visible to a reader instead of hidden,
and `R-65` (scope claims) is mitigated by copy plus tests rather than by wording alone. When Phase 3.8/3.9 add
indoor and journey narration, the panel's second button is the seam they replace — the allowlist gains an entry and
the bundle gains a builder, and nothing else in the screen changes.

---

## ADR-037 — The Indoor Coach recomputes the plan server-side, from original inputs only (Phase 3.8)

**Context.** The indoor plan (Phase 3.1) is a pure function of five household answers plus an optional HVAC answer, and
ADR-028 made `/indoors` deliberately client-only: the answers live in `bw.v1.household`, the HVAC answer in React state,
and room dimensions in a component's state for the visit. Narrating that plan needs the plan. `PHASE_3_PLAN.md` §13
assumed the _plan itself_ would travel ("plan ids and tiers only"), which would have put client-chosen action ids into
the evidence bundle — the one input every earlier AI phase refused. The owner approved a different transport
(OD-3.16–3.21, 2026-11-25).

**Decision.**

1. **Inputs travel, never results.** `POST /api/ai/indoor-coach` accepts `language`, `style` and `inputs`, where
   `inputs` is `indoorInputSchema` **verbatim** (the schema the screen already used). The route validates, then calls
   `buildIndoorPlan` — the same pure module the screen calls — and builds the evidence from _that_ plan. There is no
   second engine, no client-supplied id, tier, plan, CADR or size, and the body is `.strict()`, so a field for one is a
   `400`.
2. **Room dimensions, volume and CADR never leave the browser** (OD-3.16). The reader's ACH setting is theirs too: the
   coach explains the documented default (4.9 ACH) and the formula, and says explicitly that a changed rate belongs to
   the calculator, not to this explanation. `ai.disclosure.never.rooms` — the existing "never sent" line — stays true.
3. **Six actions, in plan order, and the cap is disclosed** (OD-3.18). The answer contract caps `priorityOrder`,
   `steps` and `evidenceIds` at six; the engine can produce nine. The bundle takes the first six in the order the reader
   sees, and the response carries a server-owned `planSummary`, so the screen can say "the first six of your nine steps"
   instead of quietly dropping three.
4. **Indoor guidance does not depend on outdoor freshness** (OD-3.19). `band.current` is supplied only when the Today
   view is current; an expired sample removes the cross-reference and the coach still answers. An outdoor outage must
   not mute an indoor plan.
5. **Both consents, and only on a click** (OD-3.20, OD-3.21). The plan's inputs _are_ household answers, so the card
   asks for `aiNarration` **and** `shareHouseholdContext`; with either off there is no button and no request. Even with
   both on, nothing happens until the reader presses _Explain my plan_ — the page visit itself never sends the answers
   that produced the plan (the R-63 pattern is not repeated here).

**Consequences.** The indoor engine, the guard, the answer contract, the fallback matrix and every Phase 3.5 surface are
unchanged; the phase adds one route, one service, one evidence builder, one domain module and one card. §13's transport
sentence is superseded by OD-3.17 and its criterion 3 is _stricter_ (no request at all rather than "omits the answers").
The residual risks are recorded as R-70…R-74: a fabricated profile gets that profile's guidance (no reading, no third
party), a nine-step plan is narrated six steps at a time (disclosed), and the sensitive-member flag is the most personal
value that can leave the browser (gated by two switches, named in the disclosure, never persisted, never logged).

---

## ADR-038 — Phase 3.9: What-if Planner (AI-4) reconciles on the server, gates on a click, and refuses to rank

Date: 2026-11-26 · Phase 3.9 · Owner decisions OD-3.22…OD-3.26 (approved 2026-11-26).

**Context.** `/journeys` already computes a comparison with `compareJourneys` and renders it. The reader can submit a
second comparison with a different start hour or mode set, and the product promise (Challenge 6, R3) is that the
difference is explained in three _separate_ dimensions and never as a single verdict. The Phase 3 plan assumed the
request would carry "the deterministic comparison" and that a single-"better" heuristic already existed. Neither was
true: the heuristic had never been written, and a client-supplied payload would put browser-chosen numbers into the
prompt — the exact failure mode Phases 3.7 and 3.8 closed.

**Decision.**

1. **Two original inputs travel; the server recomputes both** (OD-3.22). The body is `{ language, style, previous,
current }`, each a `journeyCompareInputSchema` **verbatim**. `services/ai/what-if.ts` resolves **one** provider and
   passes **one** `now` to both `getJourneyComparison` calls, then derives the states, the changed fields and the one
   journey-level delta before the model is reached. There is no field for a comparison, an output, a delta, an exposure
   or emissions value, a fare difference, a score, a ranking or a winner; every one of them is a `400`.
2. **A server-owned `comparisonSummary`.** Both states, `sameDistance`, the closed `changed` set
   (`departureAt | modes | fares | minutes`), each state's exposure presence or typed absence **with its reason**, the
   categorical emissions absence, the cost evidence the reader actually entered, and the one `forecast` block both
   states were read from. It is Zod-parsed before it leaves the route, and the card re-validates it — an answer whose
   summary fails is discarded rather than half-rendered. The same pure module (`src/domain/what-if-briefing.ts`) builds
   the card's pre-request block, so screen and response cannot drift.
3. **Explicit trigger** (OD-3.23). Nothing is requested on mount, on submit or on a pair change; only the
   _Explain what changed_ click calls `ask()`. An automatic narration-on-change would repeat the unresolved R-63
   pattern and would spend a rate-budget slot on every submit.
4. **A universal verdict is a rejection, with its own name** (OD-3.24). `src/domain/what-if-verdict.ts` inspects
   `headline`, every `tradeoffs[].sentence` and `caveat`, sentence by sentence: a superlative or verdict word always
   rejects; an English comparative rejects unless the same sentence names a dimension. The guard observation is
   `universal_verdict`, mapped to `AI_INVALID_OUTPUT` in `GUARD_TO_FAILURE` and in the answer path's context map. It runs
   **before** the cache write, so a rejected answer never enters the cache, the DOM or a retry with the same text, and
   only the observation name is logged. It is a keyword gate, not a semantic validator: R-37 stays open, and R-75/R-76
   record that a subtle ranking can pass and that a legitimate comparative without a dimension word will fall back.
5. **Same distance only** (OD-3.25). Two different trips are not a what-if: the route answers `400` with a named reason
   and the card shows the "not a like-for-like comparison" panel with no button and no request.
6. **The prompt stays `v2`** (OD-3.26). `v2/what-if.md` already forbids a winner, a ranking, a merged score and an
   invented saving, and already requires an unavailable dimension to be named with its reason. A bump would mean a
   re-copied prompt set and rewritten metadata for 107 synthetic recordings with no behavioural gain.
7. **Emissions are the primary path, represented as absence.** Both `journey.emissions.{a,b}` items are categorical with
   `no_verified_factor`; there is **no numeric emissions item anywhere**, so an emissions figure in the prose fails
   `numeric_not_in_bundle` structurally rather than by instruction, and "no change" cannot be expressed as a measured
   equality. The fallback body states the absence in English and Hindi.
8. **One bucket, one transport.** The rate guard is keyed by the workflow alone, so `what-if` cannot spend the Copilot,
   briefing or indoor budgets; every response is `no-store`; there is no `GET`.

**Consequences.** The journey engine, the answer contract, its JSON-Schema mirror and the parity fixture are unchanged;
the phase adds one route, one service, one evidence builder, two domain modules, one card, one guard observation and 31
dictionary keys per locale. The bundle-identity tests prove cache stability and invalidation (hour, fare, mode set,
language). Residual risks: R-75 (a subtle ranking passes the keyword gate), R-76 (a legitimate comparative without a
dimension word is rejected, costing the fallback), R-77 (a recomputed "previous" can differ from what the reader saw if
the fixture rolled between submits — both states are computed from one snapshot and the card says so), R-78 (the
reader's fares travel to a route; named in the disclosure, never logged, never stored). R-37 stays open.

---

## ADR-039 — AI activation for the judged run: `gemini-3.5-flash-lite` over the live Open-Meteo bundle (2026-11-27)

**Context.** Phases 3.4–3.9 built four AI workflows behind a server-only client that refuses to construct while
`AI_ENABLED` is false, and the submission build shipped with it false. The judged run needs genuine narration, and the
data provider is now the live Open-Meteo model, so the evidence bundle has to carry what that provider actually returned.

**Decision.**

1. **The model is `gemini-3.5-flash-lite`** (OD-3.1 continued). It is a stable id, it is the fastest and cheapest model in
   the 3.5 family, and its intended use — high-throughput JSON extraction over a small, already-computed bundle — is
   exactly this workload. The default moved from `gemini-3.8-flash` to it; the old ids stay on the allowlist. The id is
   passed to the SDK verbatim: nothing substitutes a model, and an unknown id fails `parseEnv` at boot.
2. **Parameter discipline follows the model's own breaking changes.** 3.5 Flash-Lite ignores custom `temperature`,
   `topP` and `topK` and _throws_ on `frequencyPenalty`/`presencePenalty`, and it rejects a trailing `role: "model"`
   turn. The client already sent only `systemInstruction` and `generationConfig.responseMimeType`, and the prompt is one
   `user` turn, so no configuration changes were needed — the constraints are now asserted on the wire instead
   (`tests/integration/gemini-transport.test.ts`).
3. **Activation is environment-only and fails closed, without failing the app.** `AI_ENABLED=true` without
   `GEMINI_API_KEY` is a _disabled_ state, not a boot failure: the app serves the deterministic fallback and readiness
   reports `ai.configured: false`, because taking every page down over an absent optional credential is the worse
   failure mode for a live demo (the first draft threw, and was corrected). A key that Google rejects
   (`API_KEY_INVALID`) is converted to `PROVIDER_UNAVAILABLE` and the deterministic fallback, never to a 500 and never
   to a partial answer. `/api/health/ready` reports `ai.configured`, the model id and `provider: "google"` only when a
   call is genuinely possible, and it carries no credential.
4. **Live pollutants reach the bundle as evidence, not as prompt text.** `evidenceFromObservation` maps the provider's
   PM10, CO, NO2, SO2 and O3 readings and its US and European indices into `aq`-scoped evidence items, using the
   provider's own unit and observation time. Nulls are dropped, never rendered as `0`. Each index keeps a
   `provider_index_not_cpcb` limitation code and a label naming its standard, so the numeric guard and the label both
   stop a US or European AQI being presented as a CPCB AQI. `isDemo` follows the snapshot's `dataMode`, so live model
   data is no longer mislabelled as a recording.
5. **No retries.** One bounded attempt (`AI_TIMEOUT_MS`, 8 s) per request, behind the answer cache and the per-workflow
   rate guard, then the fallback. A second attempt inside a serverless request would double the latency budget and the
   spend for a caller who is already going to see a complete answer. "Bounded retries" is therefore satisfied by a bound
   of one, and recorded here rather than left implicit.
6. **Readiness stops hardcoding.** The endpoint derives `provider.mode`, `liveCalls` and `dataSource.kind` from the same
   registry the request path uses, closing the drift where it reported `liveCalls: "disabled"` and `kind: "fixtures"`
   while serving model data. `getPublicConfig` no longer advertises a model when the flag is on but the key is absent.

**Consequences.** No new dependency, no schema change, no prompt-version bump. Two tests files were added for the
evidence bridge and readiness drift, one for the SDK wire format, and ten existing tests updated for the new default
model id. Numerical safety is unchanged and structural: the bundle carries only values deterministic code computed, and
`numeric_not_in_bundle` rejects any number the model invents. Residual risks: R-79 (the `minimal` thinking default is not
tuned per workflow), R-80 (a valid key has not been exercised in this repository, so "the model answers" is verified only
against Google's rejection path and an offline transport stub), R-81 (the evidence bundle grows by up to seven items,
which stays far inside the input budget but is now part of the cache key).
