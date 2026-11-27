# Phase 2.1 — Visual Fidelity Pass

**Date:** 2026-11-24
**Scope:** presentation only. No domain rule, fixture value, threshold, API contract, env var or AI setting changed.
**Status:** complete and verified; **stopping for owner approval** before Phase 2.2.

---

## 1. Why this pass existed

Phase 2.1 shipped a correct dashboard that was visually plain: text on white cards, a lone hand-drawn chart,
icons where the approved boards show illustration, and a sidebar with no atmosphere. The product promise is
"premium, calm, trustworthy", and nothing in the previous build carried that except the typography.

This pass closes that gap with an original illustration system and a hierarchy pass, without touching a single
number the product reports.

---

## 2. The illustration library

**29 original SVG files** in `public/illustrations/` (189 KB total, largest 19.1 KB), six families, one React
wrapper (`src/components/art/illustration.tsx`, 39 lines) and one typed catalogue
(`src/components/art/catalog.ts`, 48 lines). Decision recorded as **ADR-024**.

| Family                    | Files                                                                                      | Used on                                                    |
| ------------------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| Botanical / environmental | `sidebar-botanical`, `leaf-cluster`, `airflow-waves`, `soft-nature-texture`                | sidebar foot, Settings empty state, future section headers |
| Mumbai                    | `mumbai-skyline`, `mumbai-cityscape`, `city-horizon`                                       | Today masthead                                             |
| People                    | `family-walking`, `person-walking`, `family-outdoors`, `community-people`                  | briefing, future onboarding                                |
| Indoor                    | `indoor-room`, `home-airflow`, `air-purifier`, `window-ventilation`, `indoor-plants`       | Indoors card + empty state                                 |
| Transport                 | `transport-walking`, `-bicycle`, `-scooter`, `-bus`, `-metro`, `-car`, `metro-train-scene` | Journeys card, future journey comparison                   |
| Community                 | `community-buildings`, `cleaner-school-run`, `community-clean-air`                         | Community card + empty state                               |
| AI identity               | `ai-mist`, `ai-copilot-mark`, `ai-explanation-visual`                                      | Copilot card and Copilot screen                            |

**Rules the library enforces (and the components cannot break):**

1. Artwork is decorative by contract — `alt=""` + `aria-hidden="true"` in the wrapper; each file also carries
   its own `<title>`/`<desc>`.
2. Local and static — no external host, no image API, no raster data, no filters, no `<text>` inside an SVG
   (nothing to translate, nothing to clip at 360 px).
3. Never data — no gauges, no value marks, no arrows that could be read as a measured airflow direction, no
   map, no ward or street shapes.
4. Palette from the existing ramps only. The AI family uses AI Mist teal; no purple, neon or glow.
5. Dimensions live in the catalogue, so every `<img>` reserves its box (CLS 0) and scales by container width.
6. Files are authored by local scripts kept in `.cache/art` (git-ignored). The repo carries the artwork, not
   the generator.

The two key Mumbai pieces were built from three depth layers, roof furniture (water tanks, parapets,
antennas), an irregular window rhythm (some floors dark, some columns skipped), forked-trunk trees with
five-blob canopies and the Bandra–Worli Sea Link with its cable fan — so the horizon reads as a city, not a
bar chart of buildings.

---

## 3. What changed on the Today screen

| Area           | Before                                      | After                                                                                                                                                                                                                             |
| -------------- | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header         | `PageHeader` — title "Today" + one sentence | **Masthead card**: date · area eyebrow, `t-display` greeting (time-of-day, server-resolved), subtitle, Mumbai skyline as a bottom-anchored band on phones and a right-hand band from `sm` up, faded into the card with a gradient |
| Sidebar        | flat dark panel, text disclaimer            | botanical foliage cropped at the foot behind a top gradient, disclaimer still last                                                                                                                                                |
| Hero           | white card                                  | same content, `--shadow-raised`, kept as the page's single focal card                                                                                                                                                             |
| Forecast       | line chart                                  | chart geometry padding widened so labels have air at both ends; **value labels sit below the point at a valley**, so no halo cuts the stroke                                                                                      |
| Plan           | three white cards                           | one sage tint family (`--forest-50`), so the trio reads as one block instead of three unrelated cards                                                                                                                             |
| Briefing       | text only                                   | `family-walking` beside the used-evidence line on `sm+`; unit kept on the same line as its sentence                                                                                                                               |
| Where to next  | icon + copy                                 | 3:2 illustration band per card (indoor room, metro station, neighbourhood, AI mist), badge over the art, subtle scale on hover under `motion-safe`                                                                                |
| Empty states   | leaf glyph                                  | one route-appropriate illustration (`Indoors`, `Journeys`, `Community`, `Settings`)                                                                                                                                               |
| Copilot screen | teal panel with copy                        | teal panel with `ai-explanation-visual` above the placeholder text                                                                                                                                                                |

**Token changes (proposed and applied, no new colours):**

- `--bg-canvas`: `ivory-50` → **`ivory-100`** (`#f4f3ed`). Cards stay white, so surfaces sit _on_ paper
  rather than merging with it. This is the one global change; it affects every route and was re-checked by the
  contrast unit test and axe.
- Plan cards now use `--forest-50` / `--forest-100` (existing tokens) instead of white.
- Hero and briefing carry `--shadow-raised`. No new radii, shadows or colours were introduced.

---

## 4. Defects found by looking, and fixed

Every item below was found in a rendered screenshot or a contact sheet, not in code review.

1. **Forecast stroke appeared broken** between 54 and 47 — the white `paint-order` halo of a value label was
   painted over the line. Valley labels now render below their dot; the stroke is continuous end to end.
2. **Last value label crowded the card edge** — chart padding raised to 24 px (phone) / 28 px (desktop).
3. **"· 62 µg/m³" orphaned on its own line** in the briefing footer — unit wrapped in a `nowrap` group inside a
   column→row flex.
4. **Sidebar foliage read as sensor noise** — the fine dotted eucalyptus was replaced with real stems, larger
   connected leaves and higher-contrast highlights.
5. **`airflow-waves` looked like a chart axis** (two strands) — now five strands with varied amplitude and
   opacity.
6. **`city-horizon` was the weakest tile** — rebuilt as three depth layers with varied widths, landmark towers
   and antennas.
7. **Skyline lacked roof detail** — water tanks, parapets, antennas, irregular window rhythm and a cable fan on
   the Sea Link.
8. **Leaves floated free of their stems** — stems and midribs added in `leaf-cluster` and the indoor plants.
9. **The bicycle was a schematic doodle** — rebuilt with a real frame triangle, fork, chainring, seat and bars.
10. **Stray strokes** — a floating line off the bus roof and a tick above the metro car removed or replaced.
11. **Window curtains read as a smudge** — replaced with pleated fabric.
12. **`home-airflow` read as a bare diagram** — sofa, plant and purifier added so it is a room with arrows, not
    an axis.
13. **`community-people` floated with no environment** — ground wash and leaf canopy added.
14. **`ai-mist` was a near-empty dark block** — gradient field, four waves, three sparkles; the Copilot
    destination thumbnail now reads.
15. **`ai-explanation-visual` had an ambiguous circle** — replaced with an evidence chip (dot + rule).
16. **Figure heads were dots with detached buns** (systemic, flagged in review) — larger head, hair cap
    attached to the skull, bun placed on the crown.
17. **Copilot card art looked empty on phones** — the mist art is now strong enough at a 3:2 crop.

---

## 5. Verification (all commands executed, exit code 0 unless stated)

| Check                         | Command                                                             | Result                                                                                                                         |
| ----------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Format                        | `npx prettier --check .`                                            | **clean** (all matched files)                                                                                                  |
| Lint                          | `npx eslint .`                                                      | **0 problems**                                                                                                                 |
| Types                         | `npx tsc --noEmit`                                                  | **clean** (`exactOptionalPropertyTypes` on)                                                                                    |
| Unit                          | `npx vitest run`                                                    | **90 passed**, 10 files                                                                                                        |
| Coverage                      | `npx vitest run --coverage`                                         | **96.0 % lines · 84.15 % branches · 96.22 % functions · 94.4 % statements** — thresholds unchanged (85/75/80/85)               |
| Build                         | `npx next build`                                                    | **success**, 12 routes                                                                                                         |
| E2E                           | `npx playwright test --workers=1 --timeout=120000`                  | **175 passed** at 360×800, 390×844, 768×1024, 1366×768, 1440×900                                                               |
| E2E re-check after formatting | `--project=mobile-360 --project=desktop-1440 today.spec shell.spec` | **60 passed**                                                                                                                  |
| Accessibility                 | axe, inside `shell.spec` + `today.spec`                             | **0 serious / 0 critical** at all five viewports                                                                               |
| Assets                        | `node .cache/assetcheck.cjs`                                        | **29/29 HTTP 200**, every in-page illustration decodes after scroll                                                            |
| Geometry audit                | `node .cache/vischeck.cjs` (EN + HI × 5 viewports)                  | **0 px document overflow** everywhere; no tap target under 24 px; masthead 232 px (phone) / 177 px (tablet) / 163 px (desktop) |
| Reduced motion                | `today.spec`                                                        | chart draw animation absent under `prefers-reduced-motion`                                                                     |
| Hindi                         | `vis-today-hi-*.png` + E2E Hindi test                               | Devanagari copy renders, numbers identical to EN, all 7 illustrations present                                                  |

**Flakes observed and explained, not hidden:**

- A first full parallel run failed 4 mobile tests and one screenshot test with `Test timeout of 30000ms
exceeded` while Turbopack was cold-compiling five routes on this machine's slow filesystem. Re-running the
  same tests passed; the final full run used `--workers=1 --timeout=120000` and passed 175/175.
- `playwright.config.ts` now reads `PLAYWRIGHT_PORT` (default still 3100) so the suite can reuse an already
  running dev server instead of fighting the "another next dev server is running" guard, and sets
  `expect: { timeout: 15_000 }` — a compile budget for cold dev routes on this filesystem, not a relaxed
  product check (no assertion was weakened or removed).

---

## 6. What deliberately did **not** change

- `data/fixtures/*`, `src/contracts/fixture.ts`, `src/domain/*`, `src/services/*`, `app/api/air-quality/route.ts`.
- The six fixture forecast points, 62 µg/m³, the six-band ledger, CPCB ranges and every limitation code.
- No live Open-Meteo call, no Gemini call, no key, no new dependency (no Recharts, no motion library, no icon
  pack). Chart remains hand-drawn SVG (ADR-023); artwork remains local files (ADR-024).
- No account, no database, no analytics, no external image host.
- Git: still no commit, no remote, nothing deployed.

---

## 7. Risks / follow-ups

| #    | Item                                                                                                                                         |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| R-10 | Still one hand-drawn chart. A second real chart (Phase 3 Journeys) reopens ADR-023 — install Recharts or generalise the geometry.            |
| R-11 | The illustration library is now a product surface: a new scene must follow the six rules in §2, not be pasted from a stock set.              |
| R-12 | `--bg-canvas` is now `ivory-100` globally. Verified by contrast test + axe, but it is the one visual change every route inherits.            |
| —    | The art is authored by scripts in `.cache/art` (git-ignored). Re-drawing a file means re-running the generator, not editing the SVG by hand. |

---

## 8. Approval checklist

- [ ] Illustration direction accepted (flat editorial, forest/sage/clay, Mumbai horizon, AI Mist teal only).
- [ ] ADR-024 (original SVG library + one wrapper) accepted.
- [ ] The global canvas change (`--bg-canvas` → `ivory-100`) accepted.
- [ ] Masthead greeting (time-of-day, server-resolved) accepted as the page's `h1`.
- [ ] ADR-023 decision still open from Phase 2.1: keep the hand-drawn chart permanently, or move to Recharts
      when a second chart appears.

**Next phase after approval:** Phase 2.2 — air-quality service port with a second fixture adapter selected by
`AIR_QUALITY_PROVIDER` (fixtures only, no network) and freshness/ageing states on the hero.
