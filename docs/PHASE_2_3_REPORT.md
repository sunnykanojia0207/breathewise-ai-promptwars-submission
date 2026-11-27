# Phase 2.3 — Household Profile and Rule-Based Personalisation

**Status:** complete and verified. **Scope:** make the plan personal without making it less honest.
**No commit, no push, no deployment.** No server, no account, no AI call, no new dependency.
**Prepared for owner review. This phase needs no new owner gate; ADR-026 records the decisions.**

---

## 1. What changed, and why now

Phase 2.1/2.2 shipped a plan that was identical for a family with a purifier and a family burning incense in a
closed room. The documents already asked for the opposite — `PRODUCT_VISION.md` ("name _their_ household"),
`INFORMATION_ARCHITECTURE.md` (`#household`, five questions maximum), `UX_FLOWS.md` F1 (Today must work before
any question), `SECURITY.md`/`DATABASE.md` (browser-only, versioned, closed values) — but no code existed.

Phase 2.3 closes that gap with four household answers and three preferences, all local, all closed enums, and a
rule engine that changes **which** action is shown and **why**, never a number.

What a user now sees:

- **Today** gains a household strip between the reading and the forecast: what the plan is ordered for, a
  "Personalised" badge, a "Change" link, and the line "Answers stay in this browser."
- **The plan** reorders per answer. A sensitive member gets `protect_sensitive_member_window` in the morning; a
  home where something burns gets `close_windows_during_peak` in the evening; each tile carries a small
  "Because…" line naming the reason in the user's own terms.
- **Indoors** lists only the levers that apply, under a standing notice that no indoor sensor is connected.
- **Settings → Your household** holds the same answers, editable, with one confirmed "Clear my data".
- **Onboarding** is six closed questions, three of which can be skipped.

---

## 2. The two storage records (ADR-026)

`src/contracts/household.ts` — Zod, `.strict()`, versioned, every field closed. Implemented exactly as
`docs/DATABASE.md` §2 now specifies.

```ts
bw.v1.household = {
  v: 1, savedAt: ISO,
  kitchenExhaust: 'yes' | 'sometimes' | 'no',
  hasPurifier: boolean,
  indoorSources: ['incense' | 'candles' | 'mosquito-coils' | 'wood-coal' | 'none'],  // "none" exclusive
  sensitiveMember?: 'yes' | 'no' | 'prefer-not-to-say',
}

bw.v1.profile = {
  v: 1, savedAt: ISO,
  area: 'mumbai' | 'navi-mumbai' | 'thane',
  focus: 'outdoor' | 'indoor' | 'cost',
  travel: 'walk' | 'two-wheeler' | 'car' | 'bus' | 'train',
}
```

Three deliberate departures from the Phase 0 draft, all recorded in ADR-026:

1. **`sensitiveMember` replaces `hasYoungChildren`.** A household-level answer (under 10, over 65, or a
   breathing condition) is broader and less identifying than a child-specific flag. `prefer-not-to-say` is
   stored as a real answer and never coerced to `no`.
2. **Room dimensions are not stored yet.** Nothing consumes them, so storing them would be collection without
   purpose; the `MeasureField` from the IA stays deferred.
3. **`bw.v1.profile` replaces the unversioned numeric-key object** the Phase 1 onboarding wrote
   (`{"0":"mumbai"}`). It fails validation, is discarded, and the user answers again — a silent migration would
   change data the user cannot see.

**Failure behaviour, all tested:** corrupt JSON → key removed; wrong version → key removed; unknown field
(a name, a note) → record rejected; quota → `{ ok: false, reason: 'quota' }` plus one honest notice; storage
blocked → everything works for the visit, nothing persists; "Clear my data" → every `bw.v1.*` key removed,
unrelated keys untouched.

---

## 3. Personalisation is a rule change, not a value change

`src/domain/plan.ts` gained `PlanHouseholdContext` and one `householdReason` code per item:

| Period    | Default (no answers)               | With answers                                                                        | Reason code                                                                      |
| --------- | ---------------------------------- | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Morning   | `shift_outdoor_to_cleanest_window` | `protect_sensitive_member_window` when a sensitive member exists                    | `sensitive_member`                                                               |
| Afternoon | `ventilate_before_peak`            | unchanged rule, explanation changes                                                 | `indoor_combustion` → else `kitchen_exhaust` when the fan is not used every time |
| Evening   | `hold_outdoor_time_during_peak`    | `close_windows_during_peak` when something burns indoors or the focus is indoor air | `indoor_combustion` → else `purifier`                                            |

Rules the code enforces, and the tests assert:

- **Evidence is identical with and without a household** — same forecast points, same unit, same confidence,
  same limitation codes (`tests/unit/household.test.ts`).
- **No answer invents an action.** The "neutral household" (fan every time, no purifier, nothing burning) and
  the empty household produce byte-identical plans.
- **No copy lives in the domain.** The domain emits codes; `messages/en.json` + `messages/hi.json` own every
  sentence, including the new "Because…" lines.
- **Nothing is labelled safe.** The sensitive-member reason ends "This is comfort guidance, not medical advice."

The client derives this from **the server's own forecast points** using the same pure function
(`src/features/household/use-personalised-plan.ts`). The server sends no personalised payload, because it never
learns the household.

---

## 4. Reading local state without breaking hydration

`src/lib/household-store.ts` + `src/components/providers/household-provider.tsx`:

- storage is read through **`useSyncExternalStore`** with one cached immutable snapshot, so the first client
  render equals the server HTML and stored answers appear on the next frame;
- a hydrated flag uses the same hook (`false` on the server, `true` on the client) instead of `setState` inside
  an effect — the initial draft tripped `react-hooks/set-state-in-effect` twice, and rather than disable the
  rule the state model was changed;
- Settings cards are **keyed by `savedAt`**, so a save remounts the form with exactly what was persisted;
- `<html data-hydrated="true">` is set once after mount, giving end-to-end tests a real "interactive now"
  signal instead of a sleep.

---

## 5. Screens

| Surface    | State                  | Notes                                                                                                         |
| ---------- | ---------------------- | ------------------------------------------------------------------------------------------------------------- |
| Today      | empty                  | `Make this plan personal` + "Answer the questions" (+ "area and focus are saved" when only preferences exist) |
| Today      | ready                  | chips for the answers that apply, "Personalised" badge, privacy line, "Change" → `/settings#household`        |
| Today      | loading                | reserved height (`min-h-[86px]`), so nothing shifts when storage answers arrive                               |
| Plan       | default / personalised | `data-personalised`, "For your household" badge, per-tile "Because…" line                                     |
| Briefing   | personalised           | primary action and one reason line, still labelled a deterministic preview                                    |
| Indoors    | empty / ready          | applicable levers, "no indoor sensor" notice, limitation line ("no filter or CADR number is estimated")       |
| Settings   | always                 | answers card, preferences card, saved-at line, two-step clear-data, storage notice                            |
| Onboarding | six steps              | progress bars with a distinct current step; steps 4–6 skippable; sensitivity deliberately absent              |

Layout, tokens and controls: existing primitives only (`Button`, `Badge`, `ChoiceGroup`/`MultiChoiceGroup`),
existing ramps (`forest-*`, `amber-*`, `border-*`), no new dependency, no new colour, no illustration needed.

---

## 6. Files

**New (11):** `src/contracts/household.ts` · `src/domain/household.ts` · `src/lib/household-store.ts` ·
`src/components/providers/household-provider.tsx` · `src/features/household/{choice-group,household-summary,household-indoor-note,household-settings,use-personalised-plan}.tsx|ts` ·
`tests/unit/household.test.ts` · `tests/unit/household-store.test.ts` · `tests/e2e/household.spec.ts`.

**Changed (11):** `src/domain/plan.ts` · `src/features/today/{plan-timeline,briefing-preview,today-dashboard}.tsx` ·
`src/features/onboarding/onboarding-flow.tsx` (rewritten, six steps) · `app/layout.tsx` · `app/(app)/{settings,indoors}/page.tsx` ·
`messages/en.json` + `messages/hi.json` (310 keys each, parity kept, +77 this phase).

**Docs:** `docs/ARCHITECTURE_DECISIONS.md` (ADR-026) · `docs/DATABASE.md` §1–2 · `docs/SECURITY.md` A3/children ·
`docs/ARCHITECTURE.md` §4 · `docs/API.md` (household has no endpoint) · `docs/TESTING.md` · `docs/PROGRESS.md` ·
`docs/CHALLENGE_ALIGNMENT.md` · this report.

---

## 7. Verification (executed)

| Gate             | Command                                           | Result                                                                                                                                     |
| ---------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Formatting       | `npx prettier --check .`                          | clean                                                                                                                                      |
| Lint             | `npx eslint .`                                    | 0 problems                                                                                                                                 |
| Types            | `npx tsc --noEmit` (`exactOptionalPropertyTypes`) | clean                                                                                                                                      |
| Unit/integration | `npx vitest run`                                  | **165 passed / 14 files**                                                                                                                  |
| Coverage         | `npx vitest run --coverage`                       | **95.08 % stmts / 86.66 % branches / 96.29 % funcs / 96.7 % lines** (thresholds unchanged: 85/75/80/85)                                    |
| Production build | `npx next build`                                  | success, 12 routes                                                                                                                         |
| End-to-end       | `npx playwright test --workers=1` (dev server)    | **305 passed** at 360 / 390 / 768 / 1366 / 1440 — run in three groups (`household`+`freshness` 130, `shell`+`today` 150, `screenshots` 25) |
| Accessibility    | axe in `household.spec.ts` + existing specs       | 0 serious / 0 critical on `/settings#household`, `/indoors`, `/onboarding`                                                                 |
| Privacy probe    | `household.spec.ts`                               | no `bw.v1.*` key after "Clear my data"; 5 keys only in a saved household record; no household value in any response body                   |

**Why the dev server, and not `next start`.** A first attempt against the production build failed every state test
(122 of 130 in one group) because `?state=` and `?scenario=` are compiled out under `NODE_ENV=production` by
design (R-9) — the tests, not the product, were wrong for that server. The suite therefore runs against
`next dev`, which is also the only environment where the five freshness states can be produced without moving
the fixture. Recorded in `docs/TESTING.md` §7 so the next phase does not rediscover it.

New behaviour covered by tests:

- 23 contract/rule cases: strict rejection (name, note, children flag, `none` + real source, duplicates, bad
  timestamp, `v: 2`), legacy numeric-key discard, `prefer-not-to-say` handling, every rule branch, evidence
  invariance, determinism, short forecast.
- 11 storage cases: round-trip, versioning, corrupt JSON, unknown field, quota, private mode, snapshot caching,
  subscriber notification, clear-all scope.
- 55 end-to-end runs (11 scenarios × 5 viewports): Today empty/ready, persistence across reload, clear→empty,
  storage-off, six-step onboarding (with the storage record asserted field by field), skip path, settings save
  and reuse on Indoors, partial-save refusal, axe, 390 px overflow.

Coverage of the new pure domain: `domain/household.ts` 100 %, `domain/plan.ts` 100 % lines / 94 % branches,
`lib/household-store.ts` 94.87 % lines.

---

## 8. Defects found by looking and fixed

1. **Schema bug that made every real household invalid** — the `none`-is-exclusive refine was written as
   `values.includes("none") === (values.length === 1)`, which rejects `["incense"]`. Caught by the first
   storage test, not by review. Fixed to `!values.includes("none") || values.length === 1`.
2. **Two `react-hooks/set-state-in-effect` errors** in the provider and in the settings form. Fixed by moving
   reads to `useSyncExternalStore` and by keying the forms on `savedAt`, not by disabling the rule.
3. **Cached snapshot never invalidated** when a write happened before any subscriber existed. The store now
   invalidates on every write and notifies its own listeners; other tabs still sync via `storage`.
4. **A blank 86 px band on Today** in the first screenshots: the summary was still in its reserved loading
   state because the capture ran 400 ms after load. Real cause was the capture, not the component — the
   skeleton is the intended pre-hydration state — but it is now exercised explicitly in tests.
5. **Two identical "Save changes" buttons** in Settings (poor screen-reader differentiation). Split into
   "Save household answers" and "Save preferences".
6. **Indoors bullet lines ran ~850 px** on desktop. Constrained to `62ch`.
7. **Onboarding progress bar** did not distinguish the current step from completed ones. Current step is now
   `forest-700`, completed `forest-400`, remaining `border-strong`.
8. **One end-to-end test re-seeded storage through `addInitScript`**, so "clear my data" appeared not to work
   (the seed ran again after the clear). Test fixed to write once; the product behaviour was correct.

---

## 9. Risks

- **R-16 (new) — personalisation could read as a health claim.** Mitigated: the sensitive-member reason ends
  with "comfort guidance, not medical advice"; no answer produces a "safe" label; no health metric is shown.
- **R-17 (new) — a stale `savedAt` is visible data about the user's last visit.** Mitigated: it is shown only
  inside Settings, formatted from the stored ISO string, and removed with the record.
- **R-18 (new) — the hydrated flag and stored answers are a client-only contract.** Mitigated: the server
  render is the household-default plan, so a JavaScript failure degrades to the unpersonalised product rather
  than an empty screen; tested with storage disabled.
- **R-7 carried** — synthetic data still labelled "Sample data" everywhere, including the personalised plan.
- **R-9 carried** — the `?state=` dev hook is unchanged; household has no query hook at all.
- **R-19 (new) — two storage keys must stay coherent.** The household can exist without the profile (focus
  falls back to `outdoor`); the profile can exist without the household (Today shows "area and focus are
  saved"). Both combinations are tested.

**Documentation debt closed:** `hasYoungChildren` no longer appears as a stored field anywhere; `API.md`
states plainly that household data has no endpoint.

---

## 10. Verdict

**PHASE 2.3 COMPLETE AND VERIFIED — READY WITH CONDITIONS.**

Conditions (not blockers):

1. The three ADR-026 departures from the Phase 0 draft (`sensitiveMember`, no room dims, profile key
   replacement) should be confirmed by the owner; they are recorded, not assumed.
2. Plan check-state (the 12-hour ledger) is still unbuilt, so "done" is not yet available on plan tiles.
3. `Choose-what-you-share` consent UI is still Phase 4; nothing AI-related reads the household yet.

Stopping here for review. No commit, tag, push or deployment has been made.
