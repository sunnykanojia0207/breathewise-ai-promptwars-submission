# Phase 2.4 — Twelve-Hour Plan Ledger

**Phase:** 2.4 · **Date:** 2026-11-24 · **Status:** complete, verified, **awaiting owner review** ·
**Decision record:** ADR-027 · **Environment:** `next dev` on `http://localhost:3201`

Phase 2.4 adds the one thing Today could not do: remember that the reader actually did the morning action.
It is a browser-local check state, one record per India-local day, expiring 12 hours after it was written.
Nothing about the air-quality data, the plan rules, the evidence or the confidence model changed.

---

## 1. What changed, and why now

Phase 2.1 produced a plan; Phase 2.2 made its freshness honest; Phase 2.3 made its order personal. None of
them let a reader say "I did that". Without it the plan is advice that is read once and forgotten, and the
product has no way to distinguish an action that was ignored from one that was done.

Four constraints shaped the design:

1. **A check-in is not data about air quality.** It must never become a second, staler copy of a number, so the
   record stores only an action identity, a two-value status and a timestamp.
2. **A check-in is a report, not an outcome.** "Done" means the reader says they did it. No progress bar,
   streak, exposure delta or savings figure may be derived from it.
3. **It must disappear on its own.** Advice about an 8 a.m. window is not useful at 9 p.m., so each answer
   expires 12 h after it was written, and days never merge.
4. **Nothing may reach the server.** No route, cookie, header or request field exists for it.

---

## 2. The record (ADR-027)

Key: `bw.v1.plan.<YYYY-MM-DD>` — the India-local calendar day of the moment the screen describes.

```ts
interface StoredPlanLedger {
  v: 1;
  date: string; // 'YYYY-MM-DD'; must equal the key suffix
  timeZone: "Asia/Kolkata";
  entries: Array<{
    itemId: string; // '<period>:<ruleId>', e.g. 'evening:close_windows_during_peak'
    status: "done" | "not-done"; // 'pending' is the absence of an entry
    updatedAt: string; // ISO 8601, the effective plan clock at the click
  }>;
}
```

Contract: `src/contracts/plan-ledger.ts`, Zod `.strict()`, `v: 1` literal, a real-calendar-date refinement, a
known-action refinement, an at-most-one-entry-per-action refinement, and a closed status enum. A rejected
header deletes the key; a rejected entry loses only that entry, so one bad row cannot wipe a day.

**Why `<period>:<ruleId>`.** It comes from the rule engine's own identity space (`PLAN_ITEM_IDS` — the five
pairs `derivePlan` can produce). It is not an array index, not a translated label, not UI copy. Reordering the
plan, editing a title or switching language cannot move an answer onto another action; a _changed_
recommendation is a different identity and therefore starts pending, which is the honest outcome.

**Why one clock.** `updatedAt` is `clock.effectiveAt`, the same instant that names the day and judges expiry. In
this build that is the fixture's scenario clock (2026-11-20, 14:30 IST); with a live provider it will be the
request time. Using `Date.now()` for the stamp while the screen describes another moment would let a demo
expire its own fresh click-in.

---

## 3. Dates, retention and pruning

| Rule                       | Implementation                                                                                                                                              | Test                                                                                                     |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| India-local day            | `Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata' })` → `formatToParts` (never a UTC ISO slice)                                                      | UTC 18:30 → next day; UTC 18:29 → same day; UTC 20:00 stays 2026-11-20 in UTC but is 2026-11-21 in India |
| No DST surprises           | India has no DST; asserted in January and July                                                                                                              | `plan-ledger.test.ts`                                                                                    |
| Retention                  | `0 ≤ now − updatedAt < 12 h`, plus a 5-minute backwards tolerance for clock skew                                                                            | retained at 11 h 59 m, expired exactly at 12 h, future stamp beyond tolerance rejected                   |
| Reads never extend         | expiry is computed per read; the raw record is untouched                                                                                                    | read at 11 h then at 12 h 01 → pending, stored `updatedAt` unchanged                                     |
| Updates do refresh         | mark / change / reset rewrites the entry with a new stamp                                                                                                   | change at `NOW` produces `updatedAt: NOW`                                                                |
| `pending` means "no entry" | reset removes the entry; an empty record is deleted                                                                                                         | reset → key gone                                                                                         |
| Other days never apply     | reads are scoped to one day, so a previous day's answers cannot reach today's plan                                                                          | seeded 2026-11-19 record ignored by the plan; the record itself is kept (see §10)                        |
| Load-time hygiene          | `pruneLedgers` in a `useEffect` over **every** `bw.v1.plan.*` key, applying the same 12 h rule (a read must not write)                                      | individually expired entries, records left empty, malformed/unsupported/mis-dated records                |
| Retention decision         | Phase 0 wrote "7 days" in two places; a check-in about an 8 a.m. window is not useful next week, and 12 h keeps the record inside the plan day it describes | ADR-027 supersedes those rows; `DATABASE.md` updated                                                     |

---

## 4. Storage architecture reused, not duplicated

Phase 2.4 did not build a second storage layer. The primitives that Phase 2.3 had inlined in
`household-store.ts` moved to `src/lib/local-store.ts`:

```
bw.v1. prefix · readLocalRaw / readLocalJson · writeLocalJson → SaveResult
isLocalStorageAvailable · listLocalKeys · discardKey · clear-all
subscribeToLocalDataChange · notifyLocalDataChanged
```

`household-store.ts` was rewritten on top of it with **no behaviour change** (its 11 tests pass untouched apart
from the clear-result shape). `plan-ledger-store.ts` is the second record on the same bus:

- one cached immutable snapshot per effective instant, so `useSyncExternalStore` never loops;
- the cache invalidator is registered at **module load**, so a write before any component subscribes still
  invalidates (a bug found by test, see §8);
- a same-tab write notifies subscribers **once** (the custom DOM event that caused double notification was
  removed);
- another tab arrives through the browser's own `storage` event;
- quota → `{ ok: false, reason: 'quota' }`; blocked storage → `{ ok: false, reason: 'unavailable' }` and a UI
  state that still renders the plan; a broken key is deleted, never repaired.

---

## 5. Today, as built

Each plan tile gains one block below its evidence:

| State           | Control                              | Status line (role=status, aria-live=polite)                                           |
| --------------- | ------------------------------------ | ------------------------------------------------------------------------------------- |
| pending         | `Done` · `Not done`                  | "Your own note for today. Stored in this browser, cleared after 12 hours."            |
| done            | `Done` filled · `Not done` · `Reset` | "You reported this done today."                                                       |
| not-done        | `Done` · `Not done` filled · `Reset` | "You reported this as not done today."                                                |
| storage blocked | both disabled, `Reset` absent        | "Check-ins need browser storage, which is blocked here. The plan itself still works." |
| expired         | back to pending, silently            | inside the window text                                                                |

Constraints honoured: chips are 33 px rendered (the design system's small control height) and stay on one row at
360 px in English and Hindi; state is carried by fill **and** an icon **and** an `aria-pressed` value, never by
colour alone; `Enter`/`Space` work; identical repeated clicks within 250 ms coalesce into one write; the section
footer says "Check-ins are your own reports. Marking one does not measure or guarantee any change in the air you
breathe."

---

## 6. Files

**New**

```
src/lib/local-store.ts                       # shared browser-storage primitives + change event
src/contracts/plan-ledger.ts                 # strict v1 record contract
src/domain/plan-ledger.ts                    # pure: India date, 12 h window, entry transitions
src/lib/plan-ledger-store.ts                 # per-day read/write/prune, snapshot, subscribers
src/features/plan/use-plan-ledger.ts         # useSyncExternalStore + effect pruning + coalescing
src/features/plan/plan-check-in.tsx          # Done / Not done / Reset + live status
tests/unit/plan-ledger-contract.test.ts      # 14 tests
tests/unit/plan-ledger.test.ts               # 15 tests
tests/unit/plan-ledger-store.test.ts         # 20 tests
tests/unit/plan-ledger-plan.test.ts          # 8 tests
tests/unit/plan-ledger-retention.test.ts     # 9 tests (retention correction, §10)
tests/e2e/plan-ledger.spec.ts                # 15 scenarios × 5 viewports
docs/PHASE_2_4_REPORT.md                     # this file
```

**Changed**

```
src/domain/plan.ts                    # PLAN_ITEM_IDS, PlanItemId, planItemId(), isPlanItemId()
src/lib/household-store.ts            # rewritten on local-store; clearAllLocalData → { removed, ok }
src/components/providers/household-provider.tsx  # clearAll returns ClearResult
src/features/today/plan-timeline.tsx  # check-in block, bottom-anchored evidence group, footer note
src/features/household/household-settings.tsx    # truthful clear notice (count / failure)
messages/{en,hi}.json                 # +11 keys each → 320 keys, EN/HI parity
tests/unit/household-store.test.ts    # clear-result shape + plan key in the sweep
tests/e2e/household.spec.ts           # clear-notice assertion matches the count copy
docs/{DATABASE,ARCHITECTURE,ARCHITECTURE_DECISIONS,SECURITY,TESTING,API,UX_FLOWS,PROGRESS,IMPLEMENTATION_ROADMAP}.md
```

No dependency was added. No route, cookie, header or schema changed. The household contract is untouched.

---

## 7. Verification (executed, actual output)

| Gate               | Command                                                                                                         | Result                                                                                                                                                                                                                                     |
| ------------------ | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Formatting         | `npx prettier --check .`                                                                                        | `All matched files use Prettier code style!`                                                                                                                                                                                               |
| Lint               | `npx eslint .`                                                                                                  | 0 errors, 0 warnings                                                                                                                                                                                                                       |
| Types              | `npx tsc --noEmit`                                                                                              | clean under `exactOptionalPropertyTypes`                                                                                                                                                                                                   |
| Unit + integration | `npx vitest run`                                                                                                | **223 passed / 18 files** at first submission; **232 / 19** after the §10 correction (Phase 2.3: 165 / 14)                                                                                                                                 |
| Coverage           | `npx vitest run --coverage`                                                                                     | **95.14 % statements · 89.18 % branches · 95.76 % functions · 96.63 % lines**; thresholds unchanged (85 / 75 / 80 / 85). `domain/plan-ledger.ts` 100 % lines, `lib/plan-ledger-store.ts` 96.29 % lines, `lib/local-store.ts` 92.45 % lines |
| Production build   | `npx next build`                                                                                                | success, 12 routes (`/`, `/indoors`, `/journeys`, `/community`, `/copilot`, `/methodology`, `/settings`, `/onboarding`, 2 health routes, `/api/air-quality`, `_not-found`)                                                                 |
| E2E                | `PLAYWRIGHT_PORT=3201 … npx playwright test --workers=1 --timeout=120000`                                       | **380 passed** at 360 / 390 / 768 / 1366 / 1440 (Phase 2.3: 305); 223-test state at first submission was 375, the §10 correction adds one scenario                                                                                         |
| Accessibility      | axe `wcag2a, wcag2aa, wcag21a, wcag21aa` on Today (EN 390, EN 1440, HI 1440), `/settings#household`, `/indoors` | **0 violations**, 0 serious, 0 critical                                                                                                                                                                                                    |
| Privacy probe      | E2E records every request while marking done, changing, resetting and reloading                                 | no request contains `bw.v1`, `plan.` or an action ID; `/api/air-quality` calls carry no `itemId`/`status`/`ledger`                                                                                                                         |
| Clear-data probe   | E2E + unit                                                                                                      | every `bw.v1.plan.*` key removed, unrelated keys preserved, tiles return to pending, notice shows the real count                                                                                                                           |

**Required-test matrix coverage**

| Group               | Where                              | Covered                                                                                                                                                                                                                                                 |
| ------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A. Contract         | `plan-ledger-contract.test.ts`     | valid v1 · bad version · unknown fields (top level + entry) · bad/impossible date · foreign/missing zone · bad timestamp · unknown action ID · duplicate IDs · invalid status · over-long list · minimum stored fields                                  |
| B. Dates/retention  | `plan-ledger.test.ts`              | retained < 12 h · expires at 12 h · read does not extend · update refreshes · individual removal · empty key · clock skew · India midnight · UTC ≠ India date · injected-clock determinism · duplicate collapse · `pending` default                     |
| C. Storage          | `plan-ledger-store.test.ts`        | save/restore · done · not-done · change · reset · invalid record removal · unavailable · quota · same-tab notify · cross-tab event · foreign event ignored · clear removes plan records · clear preserves unrelated keys                                |
| D. Plan integration | `plan-ledger-plan.test.ts`         | restore by ID · reorder preserves · new recommendation pending · removed recommendation not shown completed · day isolation · evidence/confidence/plan identical · no aggregate field                                                                   |
| E. E2E              | `plan-ledger.spec.ts` ×5 viewports | empty · done · not-done · reset · reload persistence · date isolation · 12 h expiry + 11 h retention · personalisation · clear data · storage disabled · EN/HI · keyboard + focus ring + live region · no network leak · no overflow · no outcome claim |

---

## 8. Defects found by looking and by testing

1. **Double notification.** Dispatching the change as both a `window` event and a direct emit made every
   subscriber fire twice (unit test: "expected 1 call, got 2"). Removed the DOM event; same-tab notifications are
   direct, cross-tab rely on `storage`.
2. **Stale cache before first subscriber.** Cache invalidation was registered inside `subscribe()`, so a write
   before a component subscribed left an old snapshot (caught by the snapshot-cache test). Both stores now
   register their invalidator at module load.
3. **Corrupt ledger never deleted.** `readLocalJson` collapses "absent" and "unparseable" into `null`, and the
   ledger treats absent as valid. Added `readLocalRaw` plus an explicit parse-error discard.
4. **Hindi E2E failed at every viewport.** Test bug: cookie set for `localhost`, Playwright's `baseURL` is
   `127.0.0.1`.
5. **A test fixture of mine crossed the India date boundary.** A "13 h old" stamp written from a 09:30 IST
   scenario instant falls on the previous day, so it was written to a different key. Rewritten inside one day.
6. **The selected "Not done" chip was weaker than "Done"** (pale `ink-100` fill) — found in the 1440 capture.
   Both selected answers are now filled at equal weight (`forest-700` / `ink-700`).
7. **The three check-in rows did not align at 1440** — the conditional `Reset` and the two-line pending hint
   shifted the row. Evidence + check-in is now one `mt-auto` block and the status line reserves two lines: rows
   align at 1440 and 768, and the tiles are equal height.
8. **Chips were 29 px tall.** Raised to 33 px (the `h-8` small control in the design system), still one row at
   360 px in both languages.
9. **Settings claimed success when storage was blocked.** It now reports `{ removed, ok }`: the count on success,
   an explicit failure line otherwise. This was a Phase 2.3 honesty gap that §6 of the Phase 2.4 brief surfaced.

---

## 9. Limitations and risks

| #   | Limitation                                                         | Consequence                                                                             | Mitigation                                                                                                             |
| --- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| L-1 | No server copy                                                     | A cleared browser loses check-ins; another device never sees them                       | Stated in copy; the product has no accounts by design (ADR-007)                                                        |
| L-2 | "Done" is unverified self-report                                   | It cannot be used as an outcome metric                                                  | Copy says so; no derived metric exists anywhere                                                                        |
| L-3 | 12 h is a product judgement, not a measurement                     | A reader who checks at 20:00 loses a 09:00 answer it may still describe                 | ADR-027 records the reasoning; the record survives until the window closes, not until midnight                         |
| L-4 | Scenario clock in this build                                       | The ledger day is the fixture's day, not the wall-clock day                             | One clock for key, stamp and expiry; labelled by the existing scenario note; a live provider switches it automatically |
| L-5 | R-19 (two records can disagree) extends to a third                 | A household change can make yesterday's action disappear; its entry then expires unused | Entries are keyed to identity, never force-shown; pruning removes them at the next load                                |
| L-6 | Playwright `fullPage` captures show the fixed tab bar over content | Looks like overlap in screenshots                                                       | Documented Phase 2.3 artifact; viewport tests and reserved padding prove no overlap                                    |
| L-7 | Chip text is short by design                                       | "Done" alone could be misread as a system status                                        | Every tile shows "You reported this…" beneath, and the section footer repeats it                                       |

**New risks registered:** R-20 the ledger under-reports because it is per-browser (accepted, documented);
R-21 a future provider returning a different `clockMode` would change the day key for existing readers (no
migration exists; the strict record is discarded rather than reinterpreted).

---

## 10. Correction — retention was longer than the day key (owner review)

**Defect.** The first Phase 2.4 build pruned on load with _two_ rules: expire entries older than 12 h **and**
delete every record whose date was not today. Those contradict each other. A check-in made at 20:00 IST was
deleted at midnight IST — four hours in — while §2 above, ADR-027 and the UI copy ("cleared after 12 hours")
all promised twelve. The same reader's 09:00 check-in survived to 20:59. Retention was a function of the clock
on the wall, not of `updatedAt`.

**Cause.** The date key was doing two jobs: deciding which plan an answer may be applied to (correct) and
deciding how long it may live (wrong). The second job belongs to the 12 h window alone.

**Fix.** `pruneLedgers` no longer compares a record's date with today. It walks every `bw.v1.plan.*` key and
applies one rule: drop each entry whose own 12 h window has closed, keep a record while any entry is still live,
delete a record when its last entry expires. Malformed, unsupported and badly dated records are still removed at
once, because a record that fails the contract has no valid entry to keep. Reading is untouched: the UI still
asks only for the current India-local date, so a retained previous-day record is read by nobody and cannot leak
into today's plan. Same storage, same schema, same clear-data sweep, same UI.

**Tests added** (`tests/unit/plan-ledger-retention.test.ts`, 9 tests, plus one rewritten unit test and one
rewritten E2E scenario):

| Required case                                        | Result                                                                                              |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Marked done at 20:00 IST, read next day at 07:00 IST | record remains at `bw.v1.plan.2026-11-20`, today's plan is pending                                  |
| Read at 08:00 IST (12 h boundary)                    | entry removed, record deleted                                                                       |
| New day's action                                     | begins pending; a second record is written for the new day                                          |
| Previous-day record and today's plan                 | never applied; today's snapshot is `{}` on `2026-11-21`                                             |
| Multiple entries in one record                       | expire independently (20:00 pair expire at 08:00; the 21:30 entry survives until 09:30)             |
| Clear data                                           | every `bw.v1.plan.*` key removed, foreign keys untouched                                            |
| Unrelated keys                                       | `someone-else.key` and `bw.v1.household` behaviour unchanged                                        |
| Scenario-clock determinism                           | two prunes at the same effective time are identical; pruning at the marking instant removes nothing |
| Malformed/unsupported/mis-dated records              | still removed                                                                                       |

**Documentation changed for the same fix.** ADR-027 §2 now states that the 12 h window is the only deletion
rule and that the date key is not; §3 and `src/domain/plan.ts` record that **a change to an action's meaning or
eligibility requires a new `ruleId`, while a copy or translation change must not reset a check-in**;
`DATABASE.md` §2.1/§6 and `ARCHITECTURE.md` §4 say the same in their own words; `TESTING.md` lists the new file.

**Verification after the fix** (all re-run, nothing inferred):

| Gate                                                           | Result                                                                                                                                                                                                                                                                                                                                             |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npx prettier --check .` · `npx eslint .` · `npx tsc --noEmit` | clean · 0 problems · clean                                                                                                                                                                                                                                                                                                                         |
| `npx vitest run`                                               | **232 passed / 19 files** (was 223 / 18)                                                                                                                                                                                                                                                                                                           |
| `npx vitest run --coverage`                                    | **95.37 % statements · 89.83 % branches · 96.66 % functions · 96.63 % lines**; thresholds unchanged                                                                                                                                                                                                                                                |
| `npx next build`                                               | success, 12 routes                                                                                                                                                                                                                                                                                                                                 |
| Playwright `plan-ledger.spec.ts` (5 viewports)                 | 75 passed (15 scenarios; the date-isolation scenario was split into retained/expired)                                                                                                                                                                                                                                                              |
| Playwright full suite                                          | **380 passed** (9.2 min)                                                                                                                                                                                                                                                                                                                           |
| Flake recorded, not hidden                                     | one combined `household + freshness` run failed `freshness.spec.ts` "shows each state as a chip" on `mobile-390`; it passed standalone immediately and the full suite then passed 380/380. Cause is dev-server compile timing under load (the pattern recorded in `TESTING.md` §7), not the retention change, which touches no freshness code path |
| axe on Today EN 390 + EN 1440 + HI 1440                        | 0 violations                                                                                                                                                                                                                                                                                                                                       |
| Privacy probe (every request while marking and reloading)      | no request carries a ledger key or action ID                                                                                                                                                                                                                                                                                                       |
| Visual inspection 390 / 1440                                   | unchanged: chips one row, rows aligned, no overflow (the fix is storage-only)                                                                                                                                                                                                                                                                      |

**Remaining limitation, stated plainly.** A retained previous-day record is dead weight in `localStorage` for at
most 12 h after its last write. It is never read, never rendered and never sent; it disappears on the next load
after its final entry expires. Keeping it is what makes the promise in the UI copy true, so the trade is
deliberate rather than an oversight.

---

## 11. Verdict

**Phase 2.4 is complete and verified — ready with conditions.**

Conditions:

1. Owner review of **ADR-027**, specifically the 12 h retention superseding the Phase 0 draft's "7 days", the
   `<period>:<ruleId>` identity, the single-clock rule, and the correction in §10 (retention is per entry, and
   the date key is not a deletion rule).
2. ADR-023 (hand-drawn chart) and the three ADR-026 departures are still open from earlier phases.
3. Nothing was committed, pushed or deployed; the working tree holds all work from Phases 1.1–2.4 with zero
   commits on `master`.

What was proven by execution: 232 unit tests, **380 browser tests** across five viewports, 0 axe violations, a
clean type/lint/format pass, a successful production build, no network transmission of any check-in, and a
clear-data path that removes every plan record while leaving foreign keys alone. The retention correction was
proven at the exact boundary the brief named — 20:00 IST retained at 07:00 IST, gone at 08:00 IST — in unit
tests, in E2E, and in a real browser probe at 390 and 1440 px where a live previous-day key survived a page load
while its expired sibling was removed, today's plan showed only today's states, and an unrelated key was
untouched.
