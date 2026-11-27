# BreatheWise AI — Design System

**Direction:** *Atmospheric Intelligence* — Apple clarity, Google usefulness, CarbonTwin's environmental
identity, Gatherly's composition, PlainTerms' evidence discipline, StadiumPilot's shell.
**Status:** Phase 0 specification. No screen may be built before this file is approved.
**One design direction only.** The taste direction in use is `design-taste-frontend` (anti-slop,
app-screen chapter). A second taste skill is forbidden.

---

## 1. Feel

Three adjectives: **calm · precise · quietly confident.**

Reviewers should describe the product as "a clean-air instrument", not "an AI dashboard". The interface
is a *measuring instrument with a voice*: quiet surfaces, one focal number per view, colour applied to
data rather than chrome, and typography doing the work that cards usually do badly.

**What we are avoiding** (explicit, from the anti-slop app-screen rules):
waving-hand greetings · icons inside tinted circles on KPIs · sparklines inside cards · purple-to-blue
gradients · glass blur over nothing · cards inside cards inside cards · a coloured pill on every nav item ·
every card with the same heavy shadow and radius · emoji as icons · "supercharge/seamless/powerful" copy ·
fake social proof · animation on page load for its own sake.

**Deliberate deviations from the supplied concept boards** (each is one token away from reversal):

| Reference image | Our decision | Why |
|---|---|---|
| Lavender/periwinkle AI surfaces + purple sparkle | **AI Mist**: a cool teal-tinted surface (`--surface-ai`) with a bronze-teal sparkle and a hairline border | Purple is the universal "generic AI" signal; teal keeps AI inside the brand's atmospheric palette while staying recognisable |
| Amber badge for "Demo data" | **Stone, hatched `DemoBadge`**; amber reserved for air-quality caution only | Two meanings currently share one colour, so neither is legible |
| Mint rounded icon square next to every title | **Typographic eyebrow** + inline Lucide icon at 18 px, no container | Removes the most recognisable generated-UI tell; the eyebrow also carries section semantics |
| Photo hero cards per screen | **One** illustration moment (Today, Community). No per-card photography | Photography at card scale reads as decoration and hides the data |
| "Good morning, Mumbai 👋" | "Mumbai · Thursday, 20 November" + a one-line situational statement | A greeting spends the most valuable line on nothing |

---

## 2. Brand identity

**Mark — the breath-leaf.** A single leaf outline whose midrib is a breath curve: two arcs meeting at a
60° apex, stroke 2 px at 24 px, 2.5 px at 32 px; no fill in the app, one flat fill in the favicon.
Drawn as SVG, one path, 24×24 grid. Used at 20 px in the sidebar, 32 px on first run, 48 px on the
methodology page. Never used as a watermark.

**Wordmark.** `BreatheWise` (Geist Sans 600, −0.02em) + `AI` (Geist Sans 500, 0.72em size, `--text-muted`,
+0.02em). Horizontal lockup: mark, 10 px gap, wordmark.

**Illustration.** One style only: **single-weight line illustration** (1.5 px) in `--forest-700` on
`--surface`, with one flat accent fill at 12 % opacity. Subjects: South Mumbai shoreline, a home cross-
section, a metro carriage, a stairwell. Never 3D, never gradient mesh, never AI-generated imagery.

**Sound.** None. Sound in a health product is noise.

---

## 3. Colour

### 3.1 Layers

Three layers, and components may only use role tokens (layer 3).

1. **Raw scales** — `forest-50…950`, `ink-50…950`, `sage-*`, `teal-*`, `amber-*`, `clay-*`.
2. **Semantic band** — `--band-1…6-fg/bg/border`.
3. **Role tokens** — what components reference.

### 3.2 Brand scale (forest)

| Token | Hex | Use |
|---|---|---|
| `--forest-950` | `#081F19` | Deepest text on tinted surfaces |
| `--forest-900` | `#0C2A22` | Sidebar base |
| `--forest-800` | `#10382C` | Sidebar raised / pressed nav |
| `--forest-700` | `#154A3A` | Primary button pressed, strong borders on dark |
| `--forest-600` | `#1B5C48` | **Primary action** (light theme) |
| `--forest-500` | `#237057` | Primary hover |
| `--forest-400` | `#3E8C70` | Charts, links on tinted surfaces |
| `--forest-300` | `#6FAE93` | Focus ring companion, decorative stroke |
| `--forest-200` | `#A9CDBA` | Dividers on tinted surfaces |
| `--forest-100` | `#D6E7DE` | Soft brand fill |
| `--forest-50` | `#EDF4F0` | Brand tint |

### 3.3 Neutrals (tinted toward green, never pure grey)

| Token | Hex | Role |
|---|---|---|
| `--ivory-50` | `#FBFAF6` | `--bg-surface` detail, inverse text |
| `--ivory-100` | `#F4F3ED` | `--bg-canvas` (light), `--bg-sunken` |
| `--ivory-200` | `#E9E8E0` | Hover on sunken |
| `--ink-900` | `#121915` | `--text-primary` |
| `--ink-700` | `#2C3733` | Strong secondary text |
| `--ink-600` | `#45524C` | `--text-secondary` |
| `--ink-500` | `#62706A` | `--text-muted` (min size 14 px) |
| `--ink-300` | `#A8B3AE` | Disabled text |
| `--ink-200` | `#CBD3CF` | `--border-strong` |
| `--ink-100` | `#E4E8E5` | `--border-hairline` |
| `--white` | `#FFFFFF` | `--surface` (light) |

### 3.4 Accents

| Token | Hex | Role |
|---|---|---|
| `--teal-700` | `#0E5A5B` | AI text on `--surface-ai` |
| `--teal-600` | `#14706F` | AI accent, AI chart series |
| `--teal-100` | `#DAEBEA` | `--surface-ai` border |
| `--teal-50` | `#EFF6F5` | `--surface-ai` |
| `--emerald-600` | `#177E4E` | Success, positive delta |
| `--emerald-100` | `#DDF2E5` | Success surface |
| `--amber-700` | `#7E5210` | Caution text (AA on amber-50) |
| `--amber-600` | `#9A6412` | Caution icon/border |
| `--amber-100` | `#F8EBCE` | Caution surface |
| `--amber-50` | `#FCF6E8` | Caution surface subtle |
| `--clay-700` | `#7C3626` | Danger text |
| `--clay-600` | `#9A4230` | Danger icon/border |
| `--clay-100` | `#F7E4DD` | Danger surface |

### 3.5 Air-quality band tokens (CPCB PM2.5 concentration categories)

Band thresholds and their cited basis live in `docs/DATA_SOURCES_AND_LICENSING.md`. The palette is a
six-step ramp; **colour is never the only signal** — every band also carries its **ordinal** (category
position 1–6, never an AQI index value), name and a filled-segment count in the `BandMeter`.

The Air Ledger always shows the band's caption **and** the averaging disclosure: CPCB's breakpoints are
24-hour averages applied to a three-hourly regional forecast value, so the band is indicative and is never
described as an official CPCB category. The marker's 500 µg/m³ ceiling is a display endpoint; above it the
numeric value is still shown exactly and a text note says the marker is capped while Severe continues.

| Band | Name (EN) | fg | bg | Notes |
|---|---|---|---|---|
| 1 | Good | `#0F6B45` | `#E3F2E8` | |
| 2 | Satisfactory | `#3F6B1F` | `#EDF3E1` | |
| 3 | Moderate | `#7E5210` | `#FBF0D6` | amber family begins |
| 4 | Poor | `#8A4420` | `#FAE7D9` | |
| 5 | Very Poor | `#8B3527` | `#F9E2DC` | clay family |
| 6 | Severe | `#6E1F16` | `#F5D7D0` | deepest contrast, no glow |

Never use band 5–6 reds for anything other than air quality. Errors use `--clay-600` in a *text/icon*
role only.

### 3.6 Role tokens (light theme, shipped default)

```css
--bg-canvas: var(--ivory-100);   /* paper; changed in the Phase 2.1 visual pass */
--bg-surface: var(--white);
--bg-raised: var(--white);
--bg-sunken: var(--ivory-100);
--bg-inverse: var(--forest-900);
--surface-ai: var(--teal-50);
--surface-caution: var(--amber-50);
--surface-danger: var(--clay-100);

--text-primary: var(--ink-900);
--text-secondary: var(--ink-600);
--text-muted: var(--ink-500);
--text-inverse: var(--ivory-50);
--text-inverse-muted: var(--forest-200);

--border-hairline: var(--ink-100);
--border-strong: var(--ink-200);
--border-ai: var(--teal-100);
--border-focus: var(--forest-600);

--action-primary-bg: var(--forest-600);
--action-primary-fg: var(--ivory-50);
--action-primary-hover: var(--forest-500);
--action-primary-pressed: var(--forest-700);
--action-secondary-bg: transparent;
--action-secondary-fg: var(--forest-700);
--action-ghost-hover: var(--forest-50);

--focus-ring: 0 0 0 2px var(--bg-surface), 0 0 0 4px var(--forest-600);
```

**Contrast evidence — measured in Phase 1 against the shipped token values** (WCAG 2.2 relative
luminance, computed by `tests/unit/contrast.test.ts`, which fails the build if a token regresses):
`--text-primary` on `--bg-canvas` 17.1:1 · `--text-secondary` on `--bg-surface` 8.2:1 ·
`--text-muted` on `--bg-surface` 5.2:1 · `--text-muted` on `--bg-sunken` 4.7:1 · primary button fg/bg 7.5:1 ·
`--teal-700` on `--surface-ai` 7.3:1 · sidebar inactive nav 8.9:1 · sidebar tagline 6.0:1 ·
sidebar active label 10.1:1 · amber-700 on amber-50 6.3:1 · clay-700 on clay-100 7.1:1 ·
band 1 5.7:1 · band 3 6.0:1 · band 6 8.3:1. Every pairing must clear 4.5:1 for body text and 3:1 for UI
borders before use; fix the token, never the instance. Any new pairing is added to that test, not eyeballed.

### 3.7 Dark theme (tokens defined, UI polish deferred to Phase 4)

```css
--bg-canvas: #0A1512; --bg-surface: #101F19; --bg-raised: #16281F;
--border-hairline: #21332C; --border-strong: #2C423A;
--text-primary: #E8EFEA; --text-secondary: #B3C4BC; --text-muted: #8FA39A;
--surface-ai: #122622; --border-ai: #1E3B35;
--action-primary-bg: #2A8465; --action-primary-fg: #06120E;
```
Dark mode is designed, not inverted: raised surfaces get lighter, shadows give way to borders, and band
fills drop to 12 % alpha over the dark surface. Dark ships behind a setting in Phase 4 — never as a
half-finished auto-switch.

---

## 4. Typography

Two families, both self-hosted, both OFL, both with `font-display: swap` and a metric-matched fallback:

| Role | Family | Why |
|---|---|---|
| UI, body, headings | **Geist Sans** (`geist` package, OFL 1.1) | Neutral grotesk with excellent tabular figures and a calm large-size texture |
| Data, units, metadata, IDs | **Geist Mono** (OFL 1.1) | Numbers never shift width; provenance reads as instrumentation |

No third family. No display serif in the MVP (available later for marketing surfaces only).

### 4.1 Scale

| Token | Size / line-height | Weight | Tracking | Use |
|---|---|---|---|---|
| `--text-display` | `clamp(2.25rem, 1.7rem + 2.2vw, 3rem)` / 1.05 | 600 | −0.024em | Page H1 on Today/Community |
| `--text-h1` | `clamp(1.75rem, 1.5rem + 1vw, 2.125rem)` / 1.15 | 600 | −0.02em | Page titles |
| `--text-h2` | `1.5rem` / 1.25 | 600 | −0.015em | Section titles |
| `--text-h3` | `1.1875rem` / 1.35 | 600 | −0.01em | Card titles |
| `--text-body-lg` | `1.0625rem` / 1.55 | 400 | 0 | Lead paragraphs |
| `--text-body` | `1rem` / 1.6 | 400 | 0 | Body (minimum on web) |
| `--text-sm` | `0.875rem` / 1.5 | 400 | 0 | Secondary copy |
| `--text-caption` | `0.8125rem` / 1.45 | 400 | 0.005em | Provenance, captions |
| `--text-micro` | `0.6875rem` / 1.2 | 600 | 0.09em, uppercase | Eyebrows, column labels |
| `--text-metric-xl` | `clamp(2.75rem, 2rem + 3vw, 3.5rem)` / 1 | 600, tabular | −0.03em | The one hero number |
| `--text-metric` | `1.75rem` / 1.1 | 600, tabular | −0.02em | Secondary metrics |

Rules: maximum two weights per screen region (400 + 600) · body never below 16 px · line length 45–75
characters (68 target for AI answers) · real typographic characters (’ “ ” — ·) · non-breaking space
before every unit (`86 µg/m³`, `₹10–20`, `4 km`).

---

## 5. Spacing, grid, layout

**Spacing scale** (4 px base, used for padding, gaps and margins — no arbitrary values):
`0, 2, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96` → `--space-0 … --space-24`.

| Context | Desktop ≥1280 | Tablet 1024–1279 | Mobile <1024 |
|---|---|---|---|
| Sidebar | 248 px fixed | 76 px icon rail | none |
| Content max width | 1200 px | 100 % | 100 % |
| Grid | 12 col / 24 px gutter | 8 col / 20 px | 4 col / 16 px |
| Page padding | 32 px | 24 px | 16 px (+ safe area) |
| Card padding | 24 px | 20 px | 20 px |
| Section rhythm | 32 px between sections | 24 px | 24 px |
| Reading measure | 680 px | 680 px | 100 % |

**Vertical rhythm rule:** space between groups > space inside groups, by at least one step of the scale.
Alignment is to the grid; left edges line up down the entire page. No horizontal scrolling at any width.

**Responsive strategy.** Four compositions, not one shrunk: mobile (<640), large mobile/small tablet
(640–1023), tablet/rail (1024–1279), desktop (≥1280). Charts re-render at each breakpoint with fewer
labels; tables become stacked key-value rows below 768.

**Viewport targets:** 360×800, 390×844, 768×1024, 1366×768, 1440×900. Additionally 320 px must not
horizontally scroll (defensive, not a design target).

**Safe areas:** `padding-bottom: calc(var(--space-4) + env(safe-area-inset-bottom))` on the mobile tab bar
and any sticky action.

---

## 6. Shape and elevation

**Radii:** `--radius-xs 6px` (chips, inputs) · `--radius-sm 10px` (icon tiles, small cards) ·
`--radius-md 14px` (cards) · `--radius-lg 18px` (hero cards, sheets) · `--radius-xl 24px` (mobile sheets
top) · `--radius-pill 999px`. Nested corners use `outer − inset` (a 14 px card with 16 px inset gets a 10 px
inner element). One radius family only.

**Elevation** — three levels, low opacity, one light source (top):
```css
--elev-0: 0 0 0 1px var(--border-hairline);                          /* resting: border only */
--elev-1: 0 1px 2px rgb(9 31 25 / .05), 0 0 0 1px var(--border-hairline);
--elev-2: 0 8px 24px -12px rgb(9 31 25 / .18), 0 1px 2px rgb(9 31 25 / .06);
--elev-3: 0 24px 48px -24px rgb(9 31 25 / .28);
```
Cards at rest use `--elev-0` (a hairline, no shadow). Shadow means *floating*: popovers, menus, sheets,
dialogs. Never both a heavy shadow and a coloured border.

---

## 7. Surfaces and cards

| Surface | Treatment | Use |
|---|---|---|
| **Canvas** | `--bg-canvas`, no border | Page background |
| **Card** | `--bg-surface`, 1 px `--border-hairline`, `--radius-md`, `--elev-0`, 24 px padding | Default grouping |
| **Hero card** | Same, but 32 px padding, 1 px border in `--forest-100`, no shadow | Today's metric, primary answer |
| **Tinted card** | `--forest-50` / `--teal-50` / `--amber-50`, no border | Plan tiles, AI surfaces, cautions |
| **Instrument strip** | `--bg-sunken`, 1 px hairline, split by 1 px dividers | Provenance bar, coverage facts |
| **Sheet** | `--bg-raised`, `--radius-xl` top, `--elev-3`, drag handle 36×4 | Mobile forms, evidence |
| **Inline notice** | Tinted surface + 1 px border in the matching 100-step + 20 px padding | Limitations, cautions |

**Forbidden:** cards inside cards inside cards (max depth 2) · more than two surfaces of the same tint on a
screen · a full-width card used only to hold one sentence.

---

## 8. Buttons and interactive states

| Variant | Height | Padding | Look |
|---|---|---|---|
| Primary | 44 (36 compact) | 0 20 | `--action-primary-bg`, radius 10, 600 weight, 15 px |
| Secondary | 44 | 0 18 | transparent, 1 px `--border-strong`, text `--forest-700` |
| Ghost | 40 | 0 12 | text only, hover `--forest-50` |
| Destructive | 44 | 0 18 | `--clay-600` text on `--clay-100`, 1 px `--clay-100` |
| Icon | 44×44 | — | radius 10, hover sunken |
| Pill toggle | 36 min | 0 14 | `aria-pressed` → forest fill + ivory text |

**States (every control):** default · hover (one tone step) · focus-visible (`--focus-ring`, offset 2) ·
active/pressed (one step darker + 1 px inward) · disabled (`--ink-300` text, `--bg-sunken`, `cursor: not-allowed`, `aria-disabled`) · loading (label swapped for a 16 px spinner + `aria-busy`, width locked).

Feedback within 100 ms of every action. One primary button per view. Secondary actions never sit in a
filled button of equal weight — that is how screens lose their focal point.

---

## 9. Forms

- Label above the field (`--text-sm`, 600), helper text below (`--text-caption`, `--text-muted`), error
  below in `--clay-700` with an icon and words ("Distance must be between 0.5 and 100 km").
- Inputs: 44 px height, 1 px `--border-strong`, radius 8, 16 px text (never smaller — iOS zooms below 16).
- Choice chips are real `input[type=radio|checkbox]` visually hidden behind a label; selected = forest
  fill, ivory text, plus a check glyph (not colour alone).
- Numeric fields: `inputmode="decimal"`, tabular figures, unit affix inside the field, min/max shown.
- Errors appear on blur and on submit, never while the user is still typing a first digit.
- Values persist on validation failure. Never clear a field on error.
- Grouped questions use `<fieldset>` + `<legend>`; long forms collapse into accordions on mobile with the
  current step open.

---

## 10. Badges, provenance and honesty components

| Component | Anatomy | Rules |
|---|---|---|
| `BandPill` | `BandMeter` (N filled segments of 6) + band name + optional value | Always includes the number or name; never colour alone |
| `DemoBadge` | 16 px hatch pattern + "Demo data" in `--ink-700` on `--ivory-200` | Stone, never amber; appears in the sidebar footer, hero caption, chart caption, copied text |
| `SourceChip` | 14 px Lucide `database` + source name, `--text-secondary` on `--bg-sunken` | Links to the source record in the evidence panel |
| `FreshnessDot` | 6 px dot + relative time ("Updated 12 min ago") | Fresh = emerald, ageing = ink-400, stale = amber-600; always with text |
| `ConfidenceChip` | 600-weight word + 3/4-segment meter | Words: Lower / Medium / Higher — never percentages we cannot compute |
| `KindBadge` | Mono 11 px: `Modelled` · `Observed` · `Your input` · `Not available` · `Not modelled` | One per value, right-aligned in `ValueCell` |
| `EvidenceBar` | One line: source · updated · interval · resolution · confidence · "How this is measured →" | Exactly once per screen |
| `AiBadge` | Sparkle glyph + "AI-generated" + model name | Every AI block, no exceptions, including copied text |
| `LimitationNotice` | Amber/teal tinted inline notice, 1 px border, icon + 2 lines max | Never dismissible when it changes the meaning of the number |

**`ValueCell`** is the workhorse of data honesty and is specified exactly:
```
┌----------------------------------------┐
│ EXPOSURE OPPORTUNITY        [Modelled] │  ← micro label + KindBadge
│ ~15 min outdoors                       │  ← value (tabular)
│ At the current band, walking is        │  ← one-line meaning
│ 20 min of exposure opportunity         │
└----------------------------------------┘
```
`Not available` renders in `--text-muted` with a reason line and a "Why we don't estimate this →" link.
Never a dash alone, never a zero standing in for missing data.

**Two distinct absence states** (taken from the boards, and worth keeping because they blame different
things):

| Badge | Meaning | Example |
|---|---|---|
| `Not available` | We could know this but have no defensible source | Emissions — no verified India-specific per-km factor |
| `Not modelled` | We deliberately do not compute this from your input | Cost — the user did not enter a fare |

Reason codes are typed (`not_provided` · `no_verified_factor` · `insufficient_input` · `source_unavailable`)
so the copy is generated, never improvised.

---

## 11. Charts and data visualisation

**Library:** Recharts 3 (general dashboard charts, per `pick-ui-library`). No chart is decorative.

**Rules**
1. One series per chart. No legend. No gridlines except a single hairline baseline.
2. The series colour comes from the data's meaning: `--forest-400` for concentration, `--teal-600` for
   forecast, `--band-N` for a band-coloured area. At least one hue lands on the main data element
   (never a grey-only chart).
3. Max 4–6 labelled points. Labels are values above dots (`--text-caption`, tabular); the x-axis shows
   times only, 3–4 of them.
4. Area fill at 8 % opacity of the line colour; 1.5 px line; 4 px dots with a 2 px ivory ring.
5. A **band rail** may sit behind the chart as six horizontal tints, at 6 % opacity — this is the only
   permitted background effect, and it is data, not decoration.
6. Hover/focus shows a single tooltip with value + unit + timestamp + kind badge. Touch: tap a point.
7. Every chart is accompanied by a disclosure, "View as table", rendering an accessible `<table>`.
8. Animation: the path draws once over 400 ms on mount (`prefers-reduced-motion` → instant). Never on
   re-render or on prop change.
9. Numbers on charts are formatted with `Intl.NumberFormat('en-IN')` and tabular figures.

**The Air Ledger (signature element).** A horizontal rail, 8 px tall, split into six band segments. A
2 px marker shows today's position; a dotted continuation shows the next 12 h trajectory. Height doubles
in severe mode. It replaces the "sparkline inside a KPI card" pattern and is the one element only this
product has.

---

## 12. Navigation

**Sidebar (desktop).** 248 px, `--forest-900`, square right edge (a rounded rail reads as a widget).
Brand block 24 px from the top: mark, wordmark, tagline in `--forest-200` at 11 px. Nav items: 44 px
height, 10 px radius, icon 20 px, label 15 px 500. **Active = `--forest-800` fill + ivory text + a 1 px
`--forest-300` hairline outline** (the boards' treatment, and quieter than a coloured bar). Inactive =
`--forest-200` at 88 % opacity. Hover = `--forest-800` at 60 %. No counts, no badges except a `Beta`
micro-tag on Copilot. Footer: `map-pin` + area, the `DemoBadge`, language control.

**Icon rail (1024–1279).** 76 px, icons centred, tooltips on hover and focus, active indicator as a 1 px
outline on a 40 px rounded square.

**Mobile tab bar (<1024).** **4 items** — Today · Indoors · Journeys · Community — 56 px + safe area,
`--bg-surface`, 1 px top hairline, no shadow, 1 px `--forest-100` active underline, icon 22 px + label
10.5 px 500, active `--forest-700`. Copilot is **not** a tab: it opens from the top-bar `sparkles`
control (visible on every tab), from Today's AI card, or from a context action, as a full-height
**pushed route** (`/copilot`) with a back chevron and an entry transition — the boards' mobile pattern. No
sheet library is installed in Phase 1 (ADR-019); a route gives the same behaviour, is deep-linkable, works
with browser back, and needs no dependency.

**Top context bar.** Coarse area (with `map-pin`), date chip (`Thu, 20 Nov`), language control
(`English` filled / `हिंदी` outlined), then `sparkles` on mobile. **No notification bell:** the MVP has no
notifications, and a bell that never rings is exactly the fake affordance this design system forbids.

**Breadcrumbs.** None. Depth is 1. The shell tells you where you are; a breadcrumb would be furniture.

**Buttons and labels.** 1–2 words on mobile (`Continue`, `Compare`, `Copy brief`), never more; a longer
label moves to the accessible name or helper text.

---

## 13. AI conversation components

| Component | Specification |
|---|---|
| `AiAnswer` | `--surface-ai` card, 20 px padding, `--border-ai` hairline, `AiBadge` in the header row. Body: direct answer (body-lg), then **Why** bullets (max 4, 8 px gap, `check` glyph in `--teal-600`), then a limitation line (`--text-sm`, `--text-muted`), then `EvidenceChips` |
| `UserMessage` | Right-aligned, `--forest-50` fill, `--radius-lg` with a 4 px tail corner, max-width 85 %, no avatar |
| `EvidenceChips` | Row of chips: source name, timestamp, kind. `aria-expanded` opens `EvidencePanel` |
| `EvidencePanel` | Desktop: sticky 320 px rail. Mobile: inline expanding section or a full-height route. Content: source table, timestamps, interval, resolution, demo flag + demo provenance, licence attribution, "what this does not tell you" |
| `RefusalCard` | No AI card styling: neutral surface, a `info` icon, calm 2-sentence refusal, 2 redirect buttons |
| `FallbackAnswer` | `--bg-sunken`, 1 px hairline, header "BreatheWise explanation (not AI)" — visually distinct by *structure*, not by an error colour |
| `SuggestedPrompts` | Max 3, derived from the current facts, 2 lines each max, full-width rows on mobile |
| `Composer` | 44 px+ textarea (auto-grow to 5 rows), `--border-strong`, radius 14, molecule: textarea + send icon button (44 px) inside one container. Disabled state explains why |
| `ScopeChip` | Shows what context is loaded ("Today's plan") so the user knows what the AI can see |

**Streaming rule:** text appears in sentence blocks (not per character). Evidence chips render only after
the final validation pass. If validation fails, the answer is replaced by `FallbackAnswer` — the user never
sees unvalidated citations.

---

## 14. Empty, unavailable, stale, error, loading

| State | Visual | Copy pattern | Action |
|---|---|---|---|
| Empty | Tinted surface, 12 % opacity line icon at 32 px, `--text-secondary` | "Nothing here yet" + what will appear | One primary action |
| Unavailable | Instrument strip in `--bg-sunken` + `--amber-600` icon | The fact + the reason ("No provider configured") | Retry / methodology |
| Stale | Freshness dot + relative time in `--text-secondary`, values stay visible | "Updated 7 h ago" | Refresh |
| Error | Inline card, `--clay-600` icon, no red flood | Plain cause + error id | Retry + back |
| Loading | Skeleton blocks matching the final layout exactly, `--ivory-100`, **no shimmer** (only a 1.2 s opacity pulse, disabled under reduced motion) | — | — |
| Success | — | No confetti, no checkmarks unless an action was completed | Next step |

Skeletons must match final dimensions within 4 px to keep CLS < 0.05.

### 14.1 Journey comparison (`/journeys`, Phase 3.2-b)

The screen compares three things that must never look like one:

| Element | Treatment | Why |
|---|---|---|
| Notice | `--bg-sunken` card, three icon bullets, above the form | A comparison invites the assumption of a route measurement or a recommendation; the limits are stated before the ask, not after the result |
| Published window | `--radius-lg` card with `DemoBadge` + `FreshnessBadge` top-right, window as real text | Provenance is visible before any request; the window is what the form's default comes from |
| Exposure | One full-width panel: metric-xl value, band meter + name, anchor line, two grey disclosure lines | Journey-level by construction; a per-mode exposure would be false precision. The category is never alone — the indicative pill and the 24-hour/three-hourly sentence sit in the same card |
| Mode rows | Three columns at ≥ sm (`mode | emissions | cost`), stacked below; divider lines, no card per mode, no colour coding per mode | Equal weight: nothing is highlighted, ordered by the canonical mode list, never by a value |
| "Not modelled" | `--text-muted` text with a `Ban` icon, identical in every row | Emissions being unavailable is a fact about the data, not a poor score for one mode |
| Fare difference | One text line per comparable pair, signed, `tabular-nums` | A difference between alternatives, never a total and never a "cheaper" badge |
| Absence | Dashed border, `--bg-sunken`, reason-specific title and body | An empty state that says which fact is missing, with no placeholder number |
| Limitations | `--bg-sunken` list of the returned codes, verbatim | The API list is the page list; no summarising that could drop one |

No chart, no sparkline, no colour scale and no numeric rank appears on this screen. The only motion is the
shared 120 ms interactive transition; `aria-live="polite"` announces the result region, and the mode group is a
labelled `group` of `aria-pressed` buttons whose remaining options disable at four.

### 14.2 Community clean-air brief (`/community`, Phase 3.3)

The screen is a brief, not a feed. It has one card per job and no place to put a post, a comment or a reaction.

| Element | Treatment | Why |
|---|---|---|
| Limitation notice | `--bg-sunken` card with a clay shield icon, primary-weight sentence, directly under the header | The reader must meet "regional model, not a ward-level or building-level measurement" before any number |
| Coverage card | Two-column fact grid with hairline icons, `DemoBadge`, `EvidenceBar` block beneath | Coverage facts (`periods`, model run, zero stations) are stated, not implied; no kilometre figure |
| Trend | The shared `ForecastChart`, `variant="community"` — hand-drawn SVG, demo badge, table fallback, both disclosure lines | One chart in the product (ADR-023); the community window is a subset of published points, never a resampled curve |
| Action cards | Two per row from `sm`, hairline border, title / reason / source / season chip, one Add–Remove button at the bottom | Equal weight, no ranking, no effectiveness percentage, no colour coding by tier |
| Selection tray | 320 px column, sticky from `lg`, count chip `n/3`, one `aria-live` line, removable rows, one primary action | Predictable library order; the count is the only live region; nothing persists |
| Share dialog | Native `<dialog>` (focus trap and Esc for free), read-only textarea, Copy / Select all on failure / Share / Close. The dialog is viewport-bounded (`max-h-[calc(100dvh-1rem)]`, `overflow-hidden`, `open:flex`); the title is pinned, everything below it is one scroll region, and the textarea has its own `clamp(7rem,36dvh,22rem)` budget with `resize-y` | The reader inspects the exact string before it leaves the browser; a blocked clipboard degrades to selectable text; and at any height — including 200 % zoom — no control is pushed off-screen and the final line is reachable |
| Absent trend | Dashed card with the reason sentence; the library stays, labelled general and seasonal guidance | A brief with no forecast is still useful, and no placeholder number is drawn |

The only decorative artwork is `community-clean-air` (ADR-024, `alt=""`). The only motion is the shared 120 ms
transition; the dialog uses the 320 ms large-motion duration and respects `prefers-reduced-motion`.

### 14.3 Settings — AI narration card (`/settings`, Phase 3.4)

The only visible surface of Phase 3.4, and it has to be honest rather than inviting. No switch, no model picker,
no key field: this build cannot make a model call, so there is nothing here to turn on (AGENTS.md §6, no dead
controls).

| Element | Treatment | Why |
|---|---|---|
| Card | `--surface-ai` tint, hairline border, `Badge tone="ai"` status chip ("Not configured in this build") | The AI Mist surface (ADR-005) marks "AI-related", and the chip states the state in words, never by colour alone |
| Body | One sentence: every number is computed by this app's own code; AI is only an optional narrator | The product's central promise, on the settings page, before any feature exists |
| Consent rows | `dl` with two rows — "AI narration consent" and "Household context consent" — each "Not given" / "Given", read-only | Two values are shown as two values (OD-3.5); nothing pretends to be a control that is not wired yet |
| Consent note | One sentence: both consents arrive with the Copilot screen; nothing is shared today | Explains the absence of switches instead of hiding it |
| Fallback note | One sentence: a draft that fails a check is replaced by plain-language text, labelled as such | The fallback is a promise, not an error state |
| Model note | Small muted line: "No model request is made from this build." | The reader does not have to trust a claim they cannot verify |

No artwork, no motion beyond the shared 120 ms transition, and no new primitive: the card uses `Badge`, the
existing type scale and `--surface-ai`.

### 14.4 Trust surfaces — the AI paragraph and its label (`/settings`, `/methodology`, Phase 3.5)

Every AI block in this product is one of five shapes, and the shape is the message. A reader should be able to
tell them apart at arm's length, before reading a word.

| Shape | Treatment | Marker | Never |
|---|---|---|---|
| **Generated** | `--surface-ai` panel, teal hairline, `Badge tone="ai"` with the model id | `data-ai="generated"` | Never appears without the badge; never claims a model when none is configured |
| **Fallback** | `--bg-sunken` panel, neutral hairline, heading "BreatheWise explanation (not AI)" | `data-ai="fallback"` | Never tinted like generated text; never in a caution colour — it is complete, not broken |
| **Refusal** | Plain surface, `role="note"`, `Info` icon, two real links under "Where to go instead" | `data-ai="refusal"` | Never red, never an error page, never a dead end |
| **Unavailable** | Plain surface, failure code in mono, retry only when retryable | `data-ai="unavailable"` | Never a spinner that implies it will resolve |
| **Consent** | Two `role="switch"` rows, label left, control right, description under the label | `aria-checked`, disabled second switch | Never a modal; never a dark pattern that makes the fallback look degraded |

Type and spacing: the answer region is `t-sm` at 1.6 leading inside a `--radius-lg` panel; evidence chips are
two-line blocks (scope label over a `break-all` mono id) because a rule id is longer than a pill holds at 360 px;
the disabled switch is `border-dashed opacity-45 saturate-0` so "off" and "cannot be turned on" are different
pictures, not one grey pill.

**One fact, one place.** A fact repeated on the same screen reads as emphasis, and emphasis on a privacy claim is
a warning sign. The free/paid data-use statement appears once per surface: on `/methodology` it lives in its own
verified panel and the shared disclosure omits its copy (`showDataUse={false}`); on `/settings` the disclosure
owns it. The "not configured" sentence likewise appears once per screen.

### 14.5 Today — the four-part Daily Briefing (`/`, Phase 3.6)

The briefing slot is the product's first AI-shaped card, so its layout is a contract: four labelled parts, in this
order, every time, whether a model wrote them or the rule engine did.

| Element | Treatment | Why |
|---|---|---|
| Frame | Existing surface + hairline + `--shadow-raised`; the AI block sits inside it, not instead of it | The briefing is part of Today, not a modal or a second screen |
| Parts | `<ol>` of four `<li>`, each a `t-micro` label above `t-sm` body: *What today looks like* · *What it means* · *One next action* · *The limitation* | The order answers the reader's questions in the order they ask them; an `<ol>` states that the order is meaningful |
| Action | The plan's own title, the plan's own "why" line (with the plan's own numbers interpolated), and — only when a model wrote it — one sentence | Exactly one action is visible; the model cannot add, rename or reprioritise one |
| Label | `AiSurface` heading: "BreatheWise explanation (not AI)" or "AI-written briefing" + `AiBadge` with the model id | A reader can tell at arm's length which of the two they are looking at |
| Evidence | Two-line chips under the parts, ids only, then one provenance line | The chip list is the citation; prose never doubles as evidence |
| Loading | One `role="status"` caption under the parts; the deterministic text stays put | First paint never waits, and nothing half-written ever appears |
| Failure | `AiUnavailable` inside the card with the reason code and, only when retryable, one retry | The card stays complete; an error never replaces an answer |

Type and spacing: the four labels are the same `t-micro` caps used by the evidence chips, so the card has one
"small label" voice rather than three; part bodies are `t-sm` at 1.5 leading; the action title is the only
`font-medium` line inside the body, which is what makes "there is exactly one" visible rather than merely true.

---

## 15. Motion

| Token | Duration | Use |
|---|---|---|
| `--motion-fast` | 90 ms | Hover, press, checkbox |
| `--motion-base` | 140 ms | Toggles, chips, tooltips |
| `--motion-enter` | 200 ms | Cards entering after an action, tab content |
| `--motion-large` | 320 ms | Sheets, dialogs, route-level transitions |
| `--ease-out` | `cubic-bezier(.16,1,.3,1)` | Entering |
| `--ease-in-out` | `cubic-bezier(.2,0,0,1)` | Moving between states |

Principles: motion explains a change of state or spatial relationship; it never decorates a page load.
Maximum one staggered reveal per view (40 ms apart, ≤ 3 items). Numbers change instantly with a 90 ms
opacity cross-fade — **no rolling-digit animation** while NumberFlow is unapproved (ADR-019), and never for
AQI even if it is later added. Charts draw once. `prefers-reduced-motion: reduce` disables transforms,
staggered reveals and chart drawing; nothing becomes unreadable or unreachable.

**Phase 1 motion implementation: CSS transitions and keyframes only.** No motion library is installed. If a
gesture-driven overlay is later built and CSS genuinely cannot express it, a single motion library is added
with approval (ADR-019).

---

## 16. Icons and imagery

**Icons:** Lucide only, one stroke weight (1.75), sizes 16 / 18 / 20 / 22. Icons inherit
`currentColor`, never a second colour, never inside a tinted circle on a KPI. Decorative icons are
`aria-hidden`; icon-only buttons always have an `aria-label` and a tooltip.

Semantic map: `wind` (air), `leaf` (brand/action), `map-pin` (area), `activity` (forecast), `home`
(indoors), `route` (journeys), `users` (community), `sparkles` (AI), `shield-check` (evidence),
`triangle-alert` (limitation), `circle-help` (methodology), `check` (completed action).

**Imagery:** no stock photography, no AI-generated images, no external image host. Artwork is an original SVG
library in `public/illustrations/`, entered through one wrapper (`src/components/art/illustration.tsx`) and a
typed catalogue that declares each file's dimensions. Rules (ADR-024):

- **Decorative, not informative** — `alt=""` + `aria-hidden="true"`; each file still carries its own
  `<title>`/`<desc>`. Nothing a reader needs may exist only as a picture.
- **Never data** — no gauges, value marks, measured-looking arrows, maps or ward/street shapes.
- **Palette from the ramps** — forest, sage, ivory, clay; the AI family uses AI Mist teal only.
- **No `<text>` inside an SVG**, so nothing needs translating and nothing clips at 360 px.
- **One scene per surface** — a masthead band, a briefing figure, or a card thumbnail; never as a background
  behind body text.
- Families: botanical/environmental, Mumbai, people, indoor, transport, community, AI identity. Total weight
  is 189 KB across 29 files; each file stays under 20 KB.

---

## 17. Voice and copy

**Rules**
- Second person, present tense, short sentences. Average 14 words.
- Say what a thing *is* before what it does: "Regional air-quality model", not "hyperlocal intelligence".
- Never a claim without its limitation in the same block.
- No exclamation marks. No emoji. No "Breathe easy". No superlatives ("best", "cleanest") — comparisons
  are always dimensional ("lower exposure opportunity, higher cost").
- Buttons are verbs: "Compare modes", "Copy brief", "Explain this advice".
- Numbers always with units and a non-breaking space; dates as `Thu 20 Nov`, times as `7:20 AM`.
- Hindi: full copy parity in `messages/hi.json`; values stay in Latin numerals; units stay SI.

**Examples**
- ✅ "PM2.5 is 86 µg/m³ — the Moderate band. Outdoors is the main source today; a shorter school route
  between 7 and 9 AM keeps the walk inside the lowest part of the forecast."
- ❌ "Air quality is bad today! Protect your family with these 5 amazing tips."
- ✅ "We can't estimate emissions for this trip: there is no verified India-specific per-kilometre factor
  in this app. Walking adds no tailpipe emissions at the kerb — that is a class, not a number."
- ❌ "Metro saves 1.2 kg CO₂."

---

## 18. Component inventory (build order)

**Primitives (Phase 1):** `Button`, `IconButton`, `Link`, `Chip`, `Badge`, `Pill`, `Input`, `Textarea`,
`NumberField`, `Select`, `RadioGroup`, `Checkbox`, `Switch`, `SegmentedControl`, `Tabs`, `Tooltip`,
`Dialog`, `Sheet`, `Popover`, `Menu`, `Toast` (Sonner), `Skeleton`, `Divider`, `ScrollArea`.

**Data & honesty (Phase 2):** `MetricValue`, `ValueCell`, `KindBadge`, `BandMeter`, `BandPill`,
`AirLedger`, `EvidenceBar`, `EvidencePanel`, `SourceChip`, `FreshnessDot`, `ConfidenceChip`, `DemoBadge`,
`LimitationNotice`, `FormulaBlock`, `ViewAsTable`, `SmartChart`.

**AI (Phase 3):** `AiSurface`, `AiBadge`, `AiAnswer`, `UserMessage`, `EvidenceChips`, `SuggestedPrompts`,
`Composer`, `RefusalCard`, `FallbackAnswer`, `ScopeChip`, `AiDisclosure`, `ExplainSheet`.

**Product (Phase 3):** `AirQualityHero`, `PlanTimeline`, `PlanActionCard`, `ChecklistItem`, `EffortTag`,
`HouseholdForm`, `ChoiceChips`, `PurifierSizing`, `ModeCard`, `ImpactLedger`, `ImpactColumn`,
`JourneyForm`, `WhatIfControl`, `CoverageCard`, `CommunityActionCard`, `SelectionTray`,
`ShareSummaryDialog`, `AppShell`, `SidebarNav`, `MobileTabBar`, `PageHeader`, `ProvenanceBar`,
`EmptyState`, `ErrorState`.

**Library split (installed in Phase 1, versions verified and pinned):** shadcn/ui components copied into the
repo on **Base UI** primitives (default since July 2026) · **Lucide** icons · **Sonner** for interaction
feedback · **Recharts** only where a real chart exists. **Deferred, not installed:** `cmdk` (no searchable
picker yet), `Vaul` (route-based screens instead), `NumberFlow` (numbers change with a cross-fade), `motion`
(CSS transitions). Each deferred library returns only when an implemented interaction demonstrates the need,
with the dependency justified in an ADR. Every addition requires approval (`docs/ARCHITECTURE_DECISIONS.md`
ADR-004, ADR-019).

---

## 19. Review checklist (run before calling any screen done)

1. One focal point; one primary action; hierarchy readable at arm's length and at 40 % zoom.
2. Colour on data, not chrome: count the coloured pixels — if the chrome out-colours the data, fix it.
3. Every number shows unit + kind + source affordance; every demo value shows `DemoBadge`.
4. Every state exists: loading, empty, unavailable, stale, error, success, long-content, disabled.
5. 360 / 390 / 768 / 1366 / 1440 screenshots looked at, light theme, plus one dark spot check.
6. Keyboard-only pass; focus visible; dialogs trap and restore; no `div` buttons.
7. axe: zero serious or critical; landmarks and one `h1` per route.
8. Reduced-motion pass; no information only in motion or colour.
9. Contrast verified on the actual tokens in use.
10. Copy read aloud: no claim without its limitation; no exclamation marks; no invented numbers.
11. Performance: LCP < 2.0 s, CLS < 0.05, `/` JS < 200 KB gzip.
12. Nothing looks like a template: no icon-in-tinted-circle KPI, no gradient hero, no identical card grid.

---

## 20. Re-read of the supplied boards (2026-11-24)

The three reference boards in `ref/` were re-read at higher detail after the first draft. What changed:

| Board detail | Effect on this system |
|---|---|
| Active nav item is a darker fill with a thin light-green outline, not a left bar | §12 updated; a coloured left bar is now used nowhere |
| Provenance row carries **five** fields: source · updated · resolution · **interval** · confidence | `interval` added to `EvidenceBar` and to `EvidenceValue` (`API.md`, `ARCHITECTURE.md` §5) |
| Journeys table shows duration per mode **and** labels emissions "No tailpipe / No local tailpipe / Not quantified (No verified factor)" | Confirms ADR-014; `ImpactColumn` may carry a qualitative string, never a number |
| Cost cells read "Not modelled" when the user gave nothing | The two-state absence model above was introduced |
| Purifier card credits "EPA (US) guide for residential air cleaners" | Exact attribution wording adopted in `FormulaBlock` |
| Action tiers are labelled with counts — `Free (3)` · `Low cost (2)` · `Equipment (1)` | Tier filter shows counts; counts are computed, never hardcoded |
| Community footer states why no 7-day observed trend is shown, in full sentences | Adopted as the house pattern for explanation-of-absence: name the missing thing, then why inventing it would be a fabrication |
| Copilot "Why this advice?" is a three-tile grid: forecast trend · data source · limitation | Used for the Copilot inline block; the `WhyThisAdvice` sheet keeps used / not used / limitation |
| Mobile has **4** tabs and Copilot is a pushed screen with a back chevron | §12 updated: 4 tabs + top-bar `sparkles` entry, Copilot as a full-height sheet |
| Mobile onboarding has progress dots and 3 questions | Onboarding trimmed to 3 questions + progress; the children flag moved to Indoors as an optional question |
| Header carries a notification bell and a date chip | Date chip kept; the bell is dropped (no notifications exist) |
| Buttons are 1–2 words on mobile (`Continue →`, `Get started →`, `View details →`) | Copy rule added to §12 |

Unchanged after the re-read: palette roles, the 6-band ramp, type scale, spacing, `DemoBadge` semantics,
AI surface treatment (ADR-005), and the decision to drop per-card photography and tinted icon squares.

### 14.6 Copilot — the conversation screen (`/copilot`, Phase 3.7)

The last screen in the product's AI story, and the only one a reader types into. It is a pushed, full-height route
(not a tab, not a sheet) so browser-back and a shareable `?scope=` URL come for free.

| Element | Treatment | Why |
|---|---|---|
| Header | Sticky 56 px bar: back chevron, sparkles, "Air-quality Copilot" — the same bar as before the phase | A conversation is a place you enter and leave, not a mode you toggle |
| Title block | `t-h1` + one `t-body measure` sentence: what it can and cannot do | The limits are read before the first question, not after a bad answer |
| Scope switcher | `t-micro` label, the current scope as an AI-tinted pill, one outline button naming the *other* scope | The scope is a visible choice, and switching it starts a clean thread |
| Scope chip | Existing `ScopeChip`: the scopes actually supplied, plus the household sentence in both directions | The reader can check what the answer could see |
| Empty state | One AI-tinted card: illustration at 220 px, `t-label` heading, `t-sm` body; then three suggestion pills | A blank chat box is a dead end; three anchored questions are a way in |
| Suggestions | Outline pills, one per line at 390 px, each a fixed sentence with at most one fact (band name, peak time, window) | Deterministic, not model output, and exactly as expensive as typing |
| User turn | Right-aligned card, `t-micro` "You", `t-sm` body, `break-words` | Conversation reads as a conversation; the label survives a long paste |
| Answer turn | `AiSurface` (generated) with `AiBadge` + model, or `FallbackAnswer` (sunken), or `RefusalCard`, or `AiUnavailable` | Four shapes, four different looks — a fallback can never pass for model output |
| Live region | Exactly one `aria-live="polite"` region, on the **newest** answer (`AiSurface live`) | Streaming does not exist (OD-3.12); a re-render of an old turn must not speak again |
| Pending | Separate `role="status"` line with a pulse dot that stops under `prefers-reduced-motion` | "Working" is not "writing"; no fake tokens |
| Composer | Labelled `textarea` (3 rows), counter `n of 500`, Shift+Enter newline, `Ask` and `Stop` in one row | Keyboard-first, and Stop is a control rather than a suggestion |
| Rate limit | Sunken notice with the server's own seconds; composer disabled with the same sentence as its reason | A limit is actionable information, not a red error |
| Unsupported scope | Note card: what was asked, why it cannot be answered here, "Nothing was sent"; then two buttons | Honesty first, and the composer stays disabled until a scope is chosen |

Type and spacing: the conversation column is `max-w-2xl`; turns are separated by 16 px and the answer card keeps the
5-unit padding of every other AI surface. Nothing in the thread uses a larger type than `t-h1` used once at the top,
so an answer can be long without the page becoming a wall: the reader's eye has one heading, many small labels, and
capsules of prose.

### 14.7 Indoor Coach — the explanation card (`/indoors`, Phase 3.8)

One card, between the plan and the purifier calculator. It explains what is already above it, so its weight stays below
the plan's: same hairline surface as the other indoor cards, no illustration, no metric, no chart.

| Element | Treatment | Why |
|---|---|---|
| Heading | `Sparkles` + `indoors.coach.title` at `t-h3`, one `t-caption` lead | It is an explanation layer, not a second plan |
| Scope chip | The existing `ScopeChip` with `indoor`/`band`/`rule` and the household sentence in both directions | The reader can check what an answer could see |
| Floor | `<ol>` of four `t-sm` lines: what the plan is built from · its order · the sizing method (default 4.9 ACH, *not* your setting) · the limitation | Complete and useful with no model; the order is meaningful |
| Cap | One `t-caption` sentence when the plan is longer than six actions | A silent omission would read as a rejection |
| Gated state | Reason sentence (consent off, or narrator not configured) + a Settings link when the reader can act | No button at all — a disabled button would imply the click is the thing missing |
| Ask state | AI-tinted disclosure box (what travels, what never does) + one primary button, `Stop` in its place while asking | One explicit action, with the privacy facts before the click |
| Answer | `AiSurface kind="generated"` + `AiBadge` with the model id; opening paragraph, then the plan's own action titles in the coach's order, each with one sentence; limitation last; chips under it | The titles come from the plan, so a reader sees the same words in both places |
| Failure | Deterministic floor stays; `AiUnavailable` with the reason code and a retry only when retryable | Nothing half-written ever appears |
| Footer | The limitation line repeated at the card's foot | The one sentence that must survive scrolling |

Type and spacing: the card uses the plan card's padding (`p-5 sm:p-6`) and the same 12 px rhythm between blocks; its
sentences are `t-sm` with a `70ch` measure so the deterministic floor reads as prose rather than as form labels.

### 14.8 What-if card (`/journeys`, Phase 3.9)

One card in the results area, after the comparison panels and before the provenance block. It explains a change
between two searches the reader made, so its weight stays below the numbers it describes: hairline surface, no
illustration, no chart, no metric tile.

| Element | Treatment | Why |
|---|---|---|
| Heading | `Sparkles` + `journeys.whatIf.title` at `t-h3`, one `t-caption` lead that says the three impacts are separate | It is an explanation layer, not a ranking of the two searches |
| What differs | A `t-label` heading plus a wrapping list of `t-caption` chips (start time · modes · fares · duration) and one muted "Same distance — 4.2 km" | The reason the card exists, readable before any analysis |
| Two states | A `<dl>` of two sunken panels (Previous / Current): the departure time and the category — or the absence with its reason | A definition pair, not two rival cards: nothing in the layout hints at a preferred one |
| Scope chip | The existing `ScopeChip` with `journey` only and the household line **excluded** | The reader can check that no household answer is involved |
| Floor | `<ol>` of four `t-sm` lines: the two departures · exposure is journey-level · emissions are unavailable and why · cost is only what was typed | Complete with no model, and the emissions sentence is unconditional |
| Gated state | Reason sentence (consent off, or narrator not configured) + a Settings link only when the reader can act | No button at all — a disabled button would imply the click is the missing thing |
| Blocked state | "Not a like-for-like comparison" title + one sentence, and never a button | Two different trips are a different question, not a what-if |
| Ask state | AI-tinted disclosure box naming the five things that travel (distance, start times, modes, duration, fares) + one primary button, `Stop` in its place while asking | One explicit action, privacy facts before the click |
| Answer | `AiSurface kind="generated"` + `AiBadge`; headline, then **three equal rows** labelled Exposure opportunity · Environmental emissions · Household cost, each with one sentence; caveat last; chips under it | Equal weight is the visual form of "no winner": no accent colour, no icon, no ordering cue |
| Failure | Floor stays; `AiUnavailable` with the reason code and a retry only when retryable | Nothing half-written ever appears |
| After an answer | The ask box is removed until the pair changes | A second click on the same pair cannot look like a fresh comparison |

Colour: no green/red coding anywhere in the card — a tint on a row would itself imply a verdict. Type and spacing: the
card uses the journey panel padding (`p-5 sm:p-6`) and a 12 px rhythm; sentences are `t-sm` with a `70ch` measure.
