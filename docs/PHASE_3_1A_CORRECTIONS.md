# Slice 3.1-a — correction report (2026-11-24)

Owner review of Slice 3.1-a rejected six things. This report records what changed, why, and what was verified.
Scope discipline held: **no UI, no route, no dependency, no API, no AI or provider call, no storage key, no
commit / push / tag / deploy**, and the dev server stayed on `http://localhost:3201`.

Files touched: `data/reference/indoor-actions.json`, `src/contracts/indoor.ts`, `src/domain/indoor.ts`,
`messages/en.json`, `messages/hi.json`, `tests/unit/indoor-{plan,sizing,contract}.test.ts`,
`docs/{ARCHITECTURE_DECISIONS,DATA_SOURCES_AND_LICENSING,ARCHITECTURE,TESTING,PROGRESS,PHASE_3_PLAN}.md`.

---

## A. Action applicability

**What was wrong.** `free/exhaust-every-cook` was applicable to every household, so a home with no kitchen
exhaust was told to run one; `free/exhaust-every-cook` also carried a "you have no exhaust" explanation it could
never legitimately need. `low-cost/hvac-filter` was universal too — a purchase suggestion for a system many
readers do not have. Nothing prevented a promotion from moving a row that did not apply.

**What it is now.** Applicability is explicit, per action, and each branch encodes what the fact supports:

| Action                                                                                     | Applicable when                                           |
| ------------------------------------------------------------------------------------------ | --------------------------------------------------------- |
| `free/exhaust-every-cook`                                                                  | `kitchenExhaust !== "no"` (a hood exists to switch on)    |
| `low-cost/clean-exhaust-grille`                                                            | same — a grille exists to clean                           |
| `equipment/outdoor-vented-exhaust`                                                         | `kitchenExhaust === "no"` (fitting one is the step)       |
| `low-cost/hvac-filter`                                                                     | `hvac === "yes"` — a session-only, never-persisted answer |
| `low-cost/replace-cleaner-filter`                                                          | `hasPurifier`                                             |
| `equipment/portable-air-cleaner`                                                           | `!hasPurifier`                                            |
| `free/reduce-indoor-burning`, `free/keep-smoke-away-from-sleeper`                          | a real burning source is present                          |
| `free/smoke-outdoors`, `free/air-out-when-cleaner`, `free/close-windows-when-outdoor-poor` | always                                                    |

**New fact, deliberately session-only.** `hvac: "yes" | "no" | "not-sure"` (optional; missing behaves exactly
like `not-sure`). It is not written to `bw.v1.*`, not added to the household profile, not sent anywhere, and not
logged. `"not-sure"` is a real answer, not a coercion to `"no"` or `"yes"`.

**Preserved.** Tier order (free → low-cost → equipment), `priority` then id ordering, the sensitive-member
invariant (order + one explanation only, never the set — `sensitiveMember` stays out of `isApplicable`), and the
rule that a promotion only ever moves a row already in the plan, inside its own tier.

---

## B. Purifier sizing consistency

**What was wrong.** `purifierSizingInputSchema` rejected ACH outside 1–12, so `clampAch` was unreachable and an
ACH of 15 became a validation error instead of the documented clamp. `achClamped` compared against the raw
request rather than the clamp result.

**Policy now, in one place (`clampAch`).**

| ACH input                        | Result                                                   |
| -------------------------------- | -------------------------------------------------------- |
| finite, `< 1` (0, 0.5, negative) | `1`, `achClamped: true`                                  |
| finite, `1 … 12`                 | unchanged, `achClamped: false`                           |
| finite, `> 12` (15, 99)          | `12`, `achClamped: true`                                 |
| missing                          | `4.9` base, `achClamped: false` (no request was changed) |
| non-finite (`NaN`, `±Infinity`)  | `4.9` base, `achClamped: true`                           |
| non-number (`"6"`)               | `4.9` base, `achClamped: false`                          |

**Two absences, never merged.** `sizePurifier` validates the room first. A missing/zero/negative/<0.5 m/>20 m/
non-finite/partial room returns `unavailable` with `missing: "room-dimensions"`. An unusable ACH never produces
that absence — with a valid room, any ACH yields a finite sizing result. Output is still strict: 2 dp volume and
CADR, formula, units, citation, `basis`, four limitation codes, and no `NaN`/`Infinity` in either state.

---

## C. Reference-source corrections

| Item                                | Before                                                      | Now                                                                                                                                                                                                                  |
| ----------------------------------- | ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sizingSource`                      | Title pointed at a _Technical Guide_ the URL does not serve | _Guide to Air Cleaners in the Home_ (2nd edition), `…/guide-air-cleaners-home`                                                                                                                                       |
| ACH 4.9                             | Described as an EPA/AHAM target                             | The app's own rounded derivation of EPA's minimum-CADR-by-room-area table at an 8-ft ceiling: 0.65 cfm/ft² × 60 ÷ 8 = **4.875 → 4.9**; stated as an adjustable assumption, applied to one room, never an IAQ reading |
| `low-cost/clean-exhaust-grille`     | Cited general IAQ guidance                                  | Cites EPA _Strategies for Improving Indoor Air Quality While Cooking_ (clean surfaces, appliances, grease filter), with the interval left to the manufacturer                                                        |
| `equipment/outdoor-vented-exhaust`  | No installation or backdrafting caveat                      | Adds, marked as the app's caveat not EPA's: professional installation, and exhaust depressurisation pulling combustion gases down an open flue from a gas water heater / fireplace / wood stove                      |
| `free/reduce-indoor-burning`        | "Burn outside"                                              | Reduce or avoid indoor burning; EPA's source-control principle applied to incense/dhoop/coils is stated as a generalisation, and smoking advice stays a separate action                                              |
| `free/keep-smoke-away-from-sleeper` | Sounded like a health conclusion                            | General exposure precaution drawn from WHO's exposure pattern; explicitly not a medical conclusion about a person or condition                                                                                       |
| `free/air-out-when-cleaner`         | Promised the "cleanest window/hour"                         | Conditional on outdoor air quality and weather and on it being safe; when today's forecast is synthetic, expired or unavailable the app names no hour and says so                                                    |

Fifth source id added to the closed vocabulary: `epa-cooking-strategies`. `epa-technical-air-cleaners` removed
(it had been used for a claim the cited page does not make).

---

## D. Contract integrity

Added to `src/contracts/indoor.ts` without weakening anything that was already strict:

- an action id must be prefixed with its own tier (`free/...` cannot be `equipment`);
- a plan may not repeat a tier group, must order groups free → low-cost → equipment, must keep each action in a
  group of its own tier, may not repeat an action id, and `actionCount` must equal the rows returned;
- reference data may not repeat an action id and must keep id prefix and tier consistent;
- every `source.url` must be `https`;
- focused tests for each of the above, plus a reference date test (no `retrievedAt`/`verifiedAt` after
  `updatedAt`, none in the future).

The engine satisfied these by construction before the change; the schema now makes a hand-built or refactored
plan unable to break them.

---

## E. Date metadata

All `updatedAt`, `retrievedAt` and `verifiedAt` values were moved from the future-dated `2026-11-25` to
**2026-11-24**, the day the citations were actually re-read. No date was invented or backdated, and no
`verifiedAt` claims a check that did not happen. Doc references that carried the wrong date were corrected.

---

## F. Verification (actual output)

| Command                                      | Result                                                                                                                                                            |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npx prettier --check .`                     | `All matched files use Prettier code style!`                                                                                                                      |
| `npx eslint .`                               | 0 errors, 0 warnings                                                                                                                                              |
| `npx tsc --noEmit`                           | no output (clean)                                                                                                                                                 |
| `npx vitest run tests/unit/indoor-*.test.ts` | **100 passed** — 33 plan, 25 sizing, 42 contract                                                                                                                  |
| `npx vitest run`                             | **332 passed / 22 files**                                                                                                                                         |
| `npx vitest run --coverage`                  | **95.85 % stmts / 90.98 % branches / 97.16 % funcs / 97.13 % lines**; `domain/indoor.ts` 100 % lines / 96.66 % branches; thresholds unchanged (85 / 75 / 80 / 85) |
| `npx next build`                             | success — 12 routes, no indoor route, no new dependency                                                                                                           |

**Scenarios inspected** (`npx tsx .cache/indoor-scenarios.ts`):

| Household                                      | Result                                                                                                                |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| No exhaust, no HVAC, no purifier               | 7 rows; no cook or grille action; fitted-exhaust suggestion first in _equipment_ with the missing-exhaust explanation |
| Has exhaust + ducted system                    | 9 rows; cook + grille + filter present; no fitted-exhaust suggestion                                                  |
| Has exhaust + purifier + ducted system         | 9 rows; purifier maintenance replaces the purchase row                                                                |
| No exhaust + wood + incense + sensitive member | 7 rows; sleeper row promoted to the top of _free_; solid-fuel explanation on the burning row; set unchanged           |
| Burns nothing indoors                          | 6 rows; both burning rows gone; smoking advice stays                                                                  |

Environment unchanged: runtime deps 11, dev deps 19, no `@google/genai`, no `POST /api/indoor/*`, no
`bw.v1.indoor`, zero commits.

---

## Still not done (by instruction)

Slice 3.1-b — the `/indoors` screen — is not built. It must render `buildIndoorPlan` + `sizePurifier`, ask the
HVAC eligibility question in component state only, show "no indoor sensor is connected" as a standing notice,
and add no dependency, route or storage key.
