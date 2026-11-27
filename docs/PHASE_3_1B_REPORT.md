# Phase 3 · Slice 3.1-b — Indoor Air Guardian UI (`/indoors`)

**Date:** 2026-11-24
**Status:** built and verified, **stopped for owner review before Slice 3.1-c**.
**Scope:** the `/indoors` screen only. No AI call, no provider call, no route, no dependency, no storage key,
no commit/push/tag/deploy.

---

## 1. What this slice is allowed to do

| Question                                           | Answer in this build                                                                                                                                                 |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Where do the actions come from?                    | `buildIndoorPlan()` in `src/domain/indoor.ts` — the same function 3.1-a tested (33 cases).                                                                           |
| Does React decide eligibility, order or promotion? | **No.** The screen maps over `plan.groups` and renders `plan.groups[i].actions[j]` in order.                                                                         |
| Where does the sizing number come from?            | `sizePurifier()` — `CADR = volume × ACH`, 2 dp, `clampAch` owns the assumption.                                                                                      |
| What is stored?                                    | Nothing new. Household answers stay in `bw.v1.household` / `bw.v1.profile`. The HVAC answer and room dimensions live in component state and disappear on navigation. |
| What is sent?                                      | Nothing. The screen performs zero network requests (asserted in `tests/e2e/indoors.spec.ts`).                                                                        |
| What is measured?                                  | Nothing. There is no indoor sensor, and the page states it before any recommendation.                                                                                |

---

## 2. Files

### New

| File                                            | Lines | Purpose                                                                                                                           |
| ----------------------------------------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------- |
| `app/(app)/indoors/page.tsx`                    | 19    | Server component: renders the dictionary-backed header, then the client screen (replaces the placeholder).                        |
| `src/features/indoors/indoors-screen.tsx`       | 94    | Composition: notice → household context → HVAC question → plan \| absent \| input error → sizing. Owns the session `hvac` answer. |
| `src/features/indoors/indoor-notice.tsx`        | 56    | The standing limitation notice. Not dismissible, no button, no close affordance.                                                  |
| `src/features/indoors/indoor-context.tsx`       | 146   | Chips derived from `deriveHouseholdSignals`, edit link, empty state, two-step "Clear my data" with a `role="status"` result.      |
| `src/features/indoors/indoor-hvac-question.tsx` | 69    | The session-only eligibility question (Yes / No / Not sure) using the existing `ChoiceGroup`.                                     |
| `src/features/indoors/indoor-plan.tsx`          | 133   | Three tier sections in domain order, per-tier counts, "personalised" badge, limitation footer.                                    |
| `src/features/indoors/indoor-action-card.tsx`   | 89    | One action: title, why, effort, optional minutes with its own caveat line, source link + retrieved date.                          |
| `src/features/indoors/purifier-sizing.tsx`      | 335   | Three session-only dimensions, ACH field + slider, error live region, unavailable/available states, formula + source footer.      |
| `src/features/indoors/indoor-input.ts`          | 78    | Pure helpers: `householdToIndoorInput`, `parseDimension`, `roomFromDraft`, `dimensionError`, `parseAch`.                          |
| `tests/unit/indoor-screen.test.tsx`             | 357   | 23 component tests: mapping, initial state, domain parity, HVAC session rules, sizing, languages, clearing.                       |
| `tests/e2e/indoors.spec.ts`                     | 409   | 26 browser tests × 5 viewports (130 runs): notice, parity, HVAC, sizing, privacy, Hindi, axe, overflow.                           |

### Changed

| File                                                       | Change                                                                                                                                                                                         |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/domain/indoor.ts`                                     | Exports `INDOOR_SOURCE_LIBRARY` (source id → publisher, title, url, retrieved date) built from the reference file, so the UI cites what the domain cites instead of a copy.                    |
| `src/lib/i18n.ts`                                          | `formatWithUnit(value, unit, locale, maximumFractionDigits = 1)` — sizing needs 2 dp (`164.64`). Default unchanged, so every existing call site is untouched.                                  |
| `messages/en.json`, `messages/hi.json`                     | +73 `indoors.*` keys each (notice, context, HVAC, plan, sizing), −6 obsolete placeholder keys. **416 keys each, parity exact.**                                                                |
| `tests/e2e/household.spec.ts`                              | Two tests pointed at the removed placeholder note; they now assert the real screen: chips reuse the saved answers, `prefer-not-to-say` is not "yes", ownership swaps purchase for maintenance. |
| `tests/e2e/today.spec.ts`                                  | `?state=` assertions scoped to `:visible` — a dev-mode re-render can leave the previous node in the tree for a frame (pre-existing flake, unrelated to this slice).                            |
| Deleted `src/features/household/household-indoor-note.tsx` | The placeholder this slice replaced. Its four caveats now live in the notice, the action cards and the sizing panel, next to the thing they qualify.                                           |

---

## 3. What the screen says, and why each sentence exists

**Notice (above everything, non-dismissible).** No indoor sensor is connected; the app cannot measure indoor
PM2.5 or tell the pollutant level of any room; the steps are general guidance from published sources; household
answers change order and explanation, never a measured exposure result. Hindi: `indoors.notice.*`.

**Household context.** Chips are derived from stored answers (`deriveHouseholdSignals`), never re-asked here.
`prefer-not-to-say` produces no sensitivity chip and is therefore identical to "no" in the plan — the same
behaviour 3.1-a pinned.

**HVAC question.** Asked as "Is there a ducted system that takes a filter?", with an explicit line that a split or
window air conditioner does not count. Yes answers the session fact `hvac: "yes"`; No and Not sure both fail the
`hasCompatibleHvac` gate. The answer is never written to storage and never sent (two e2e tests pin this).

**Plan.** Tier headers appear only when that tier has rows. Each card shows the domain's `titleKey` and `whyKey`,
the effort label, `minutes` only when the action defines one, and the citation from `INDOOR_SOURCE_LIBRARY` with
its `retrievedAt` date. When an action carries minutes, the caveat "An app instruction, not a particle-clearance
time." is a separate line, not a suffix that can wrap into a dangling dash.

**Sizing.** Unavailable until three valid dimensions exist (0.5–20 m). ACH defaults to 4.9, adjustable 1–12 by
field or slider; out-of-range input is clamped by `clampAch` and the card says "Sized at N" instead of pretending
the request was accepted. The result shows CADR, room volume, the ACH actually used, the formula, the citation,
four limitations and "check the device's rated CADR … not a product recommendation". The dimension fields are
session-only; a reload empties them (asserted).

---

## 4. Verification (actual output, this session)

| Command                                            | Result                                                                                                                                                       |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npx prettier --check .`                           | `All matched files use Prettier code style!`                                                                                                                 |
| `npx eslint .`                                     | 0 errors, 0 warnings                                                                                                                                         |
| `npx tsc --noEmit`                                 | clean                                                                                                                                                        |
| `npx vitest run tests/unit/indoor-screen.test.tsx` | **23 passed**                                                                                                                                                |
| `npx vitest run`                                   | **355 passed / 23 files** (was 332 / 22)                                                                                                                     |
| `npx vitest run --coverage`                        | **95.87 % stmts / 91.29 % branches / 97.18 % funcs / 97.14 % lines** — thresholds unchanged (85/75/80/85); `domain/indoor.ts` 100 % lines / 96.66 % branches |
| `npx next build`                                   | success, **12 routes**, `/indoors` present as a dynamic route                                                                                                |
| `npx playwright test tests/e2e/indoors.spec.ts`    | **130 passed** (26 × 5 projects)                                                                                                                             |
| `npx playwright test` (full suite)                 | **510 passed** across five viewports (§7)                                                                                                                    |
| Dependencies                                       | 11 runtime / 19 dev, unchanged; `@google/genai` **not installed**                                                                                            |
| Git                                                | **0 commits**, working tree untracked as before; no push, tag or deploy                                                                                      |

**Axe:** zero serious or critical violations at 390 px and 1440 px, in English and Hindi, with the plan populated,
the HVAC answer given and a sizing result on screen.

**Privacy probe** (`tests/e2e/indoors.spec.ts › sends nothing while the plan and the sizing are used`): after
answering HVAC, typing dimensions, changing ACH and clearing, the request log is **empty** apart from assets that
were already loaded, and no request body contains household, HVAC or room values.

---

## 5. Visual QA

Captured with `.cache/indoorsshot.cjs` (Playwright, real Chromium) into `.cache/indoors/`:

| Shot                                             | Viewport   | State                |
| ------------------------------------------------ | ---------- | -------------------- |
| `desktop-initial`                                | 1440×900   | no household answers |
| `desktop-plan`                                   | 1440×900   | answers + HVAC "Yes" |
| `desktop-sizing`                                 | 1440×900   | answers + valid room |
| `mobile-initial`, `mobile-plan`, `mobile-sizing` | 390×844    | same three states    |
| `desktop-hindi`, `mobile-hindi`                  | 1440 / 390 | Hindi, with sizing   |
| `tablet-plan`                                    | 768×1024   | no kitchen exhaust   |
| `mobile360-plan`                                 | 360×800    | no kitchen exhaust   |
| `laptop-plan`                                    | 1366×768   | standard household   |

Every shot reported `overflow=0` and no console errors. Reviewed with the vision model: hierarchy, tier
differentiation, Hindi shaping and the sizing card all read correctly.

### Defects found and fixed in this pass

1. **"1 steps"** in the Equipment tier — a plural bug. Added `indoors.plan.countOne` and branch on `length === 1`.
2. **A dangling em dash** under the 15-minute airing step ("… 15 min" / "— an app instruction…") when the line
   wrapped on a phone. Minutes and caveat are now two stacked lines.
3. **The sizing source was printed twice** (inside the result panel and again in the footer). The inline copy was
   removed; formula and citation live in one full-width footer, which also closes the vertical gap the vision
   model flagged between the form column and the result column.
4. **Native number spinners** on the dimension fields made one input look heavier than its siblings. Removed with
   `appearance-none` plus the WebKit spin-button variants; the slider and the field remain the only controls.
5. **Duplicate accessible name** for the ACH value field and its slider (both "Air changes per hour"). The slider
   now announces "Adjust air changes per hour" (`indoors.sizing.achSlider`), which is also more accurate.

---

## 6. Honesty checks specific to this slice

- No `µg/m³`, `%`, `ppm`, "efficiency", "removes N" or AQI anywhere on the screen — asserted in a unit test and an
  e2e test against the rendered text, and in the domain tests against the serialised plan.
- "Minutes" appears on exactly one action (airing) and always with the "app instruction, not a particle-clearance
  time" line beneath it.
- The airing copy is conditional on outdoor air and weather; there is no promised "cleanest hour".
- The vented-exhaust card keeps the professional-installation and combustion-backdraught caveats, and the copy is
  attributed to the app rather than to the EPA source.
- Sizing never presents 4.9 ACH as an EPA or AHAM value, never recommends a product, and cannot render `NaN` or
  `Infinity` (domain returns a typed unavailable state for any invalid room).
- The notice cannot be dismissed, collapsed or covered by the plan.

---

## 7. Verification log for the full browser suite

The full suite was re-run after the two legacy tests above were repointed:

```
PLAYWRIGHT_PORT=3201 npx playwright test --workers=1 --timeout=120000
510 passed (9.1m)
```

Zero failures across the five projects (`mobile-360`, `mobile-390`, `tablet-768`, `laptop-1366`, `desktop-1440`).
The two legacy `household.spec.ts` tests that pointed at the removed placeholder were rewritten to assert the real
screen; `today.spec.ts`'s `?state=` assertions are now scoped to `:visible` because a dev-mode fast refresh can
leave the previous state's node in the tree for a frame (pre-existing, unrelated to this slice).
