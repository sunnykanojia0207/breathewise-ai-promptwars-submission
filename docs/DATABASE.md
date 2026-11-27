# Database & Persistence — BreatheWise AI 2.0

**Status:** Phase 0. **Decision: there is no server-side database in the MVP** (ADR-007, ADR-008).
This document specifies what persists, where, for how long, and what a future database would have to
satisfy. It is not a migration plan and no schema exists yet.

---

## 1. Persistence map

| Data                                                                                     | Where                                      | Lifetime                                                                                                     | Sensitive?                        | Server sees it                                                                                                             |
| ---------------------------------------------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------ | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Household profile (exhaust, purifier, combustion sources, one coarse sensitivity answer) | `localStorage` `bw.v1.household`           | Until cleared                                                                                                | Household-level, no identifiers   | **Never** — it never leaves the device (ADR-026)                                                                           |
| Onboarding preferences (coarse area, focus, usual travel)                                | `localStorage` `bw.v1.profile`             | Until cleared                                                                                                | Coarse area, not coordinates      | **Never** — read on the client only                                                                                        |
| Plan check state ("done" / "not done" per action)                                        | `localStorage` `bw.v1.plan.<YYYY-MM-DD>`   | Each entry expires 12 h after its own `updatedAt`; a record is removed when its last entry expires (ADR-027) | No                                | **Never** — no endpoint, cookie, header or request field exists                                                            |
| AI consent: two independent flags + timestamp                                            | `localStorage` `bw.v1.consent`             | Until withdrawn (or "Clear my data")                                                                         | No                                | Not sent at all in this build; a future AI route would receive the flags as declarations, never as authorisation (ADR-030) |
| Language, reduced-motion override, theme                                                 | `localStorage` `bw.v1.prefs`               | Until cleared                                                                                                | No                                | No                                                                                                                         |
| Copilot conversation                                                                     | React memory only                          | Tab lifetime                                                                                                 | Contains free text the user typed | Never stored; not logged                                                                                                   |
| Air-quality facts                                                                        | In-process LRU + HTTP cache                | 15 min                                                                                                       | No                                | —                                                                                                                          |
| AI answer cache                                                                          | In-process                                 | 10 min                                                                                                       | Derived, non-identifying          | —                                                                                                                          |
| Recorded fixtures                                                                        | Repo (`data/fixtures/*.json`)              | Permanent, versioned                                                                                         | No                                | —                                                                                                                          |
| AI evaluation results                                                                    | Repo (`tests/ai/results/*.json`) or dev DB | Committed per run (summary only)                                                                             | No                                | —                                                                                                                          |

**Explicitly never persisted anywhere:** name, child's name or age, exact address or coordinates,
diagnoses, symptoms, medication, phone, email, device identifiers, IP (except an in-memory rate-limit
bucket keyed by a salted hash that resets every 60 s).

---

## 2. Browser storage contract

Key format: `bw.v1.<domain>[.<scope>]`. Value: JSON with `v: 1` and `savedAt` ISO timestamp.

Implemented in `src/contracts/household.ts` (Zod, `.strict()` — an unknown key invalidates the record).

```ts
// bw.v1.household
interface StoredHousehold {
  v: 1;
  savedAt: string;
  kitchenExhaust: "yes" | "sometimes" | "no";
  hasPurifier: boolean;
  // "none" is exclusive: it is rejected alongside a real source.
  indoorSources: Array<"incense" | "candles" | "mosquito-coils" | "wood-coal" | "none">;
  // Optional; asked in Settings/Indoors with its purpose stated, never in onboarding.
  // Replaces the earlier `hasYoungChildren` flag so no child-specific field exists (ADR-026).
  sensitiveMember?: "yes" | "no" | "prefer-not-to-say";
}

// bw.v1.profile
interface StoredProfile {
  v: 1;
  savedAt: string;
  area: "mumbai" | "navi-mumbai" | "thane";
  focus: "outdoor" | "indoor" | "cost";
  travel: "walk" | "two-wheeler" | "car" | "bus" | "train";
}

// bw.v1.plan.<YYYY-MM-DD> — one record per India-local plan day (ADR-027)
interface StoredPlanLedger {
  v: 1;
  date: string; // 'YYYY-MM-DD', Asia/Kolkata, and equal to the key's suffix
  timeZone: "Asia/Kolkata";
  entries: Array<{
    itemId: string; // '<period>:<ruleId>' — a domain identity, never an index or a label
    status: "done" | "not-done"; // "pending" is the absence of an entry
    updatedAt: string; // ISO 8601, the effective plan clock at the moment of the click
  }>;
}
```

The ledger stores **restore information only**. No forecast point, AQI, band, evidence, confidence, plan copy,
household answer or free-text note is written next to a check-in, so a check-in can never become a second,
staler copy of a number. `updatedAt` is the moment the screen described (the scenario clock in the fixture
build, the real clock once a live provider is approved), which is also the clock that judges expiry — one
clock, so a demo cannot expire its own click-ins.

### 2.1 Plan check state computed from the record

| Question                              | Rule                                                                                                                                                                                                                                                             | Where                                                             |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Which day?                            | `Asia/Kolkata` calendar day of the effective plan time, built from `Intl.formatToParts`, never by slicing a UTC ISO string                                                                                                                                       | `indiaDateKey` in `src/domain/plan-ledger.ts`                     |
| Is an answer still current?           | `0 ≤ now − updatedAt < 12 h` (5 min backwards tolerance for clock skew); reading never extends it, only an explicit update refreshes it                                                                                                                          | `isEntryCurrent`                                                  |
| Which action does it belong to?       | `<period>:<ruleId>` from the rule engine's own identity space (5 possible pairs)                                                                                                                                                                                 | `PLAN_ITEM_IDS`, `planItemId` in `src/domain/plan.ts`             |
| What about other days?                | Reads are scoped to one day and never merge days, so a previous day's answers cannot appear in today's plan. Such a record is **not** deleted for being "not today": it is retained until each of its entries finishes its own 12 h window, then the record goes | `readStatuses` + `pruneLedgers` in `src/lib/plan-ledger-store.ts` |
| When does an entry die?               | Exactly 12 h after its own `updatedAt`, measured on the effective clock — never at midnight, never extended by a read                                                                                                                                            | `isEntryCurrent` in `src/domain/plan-ledger.ts`                   |
| When does a record die?               | When its last entry has expired; an empty record is never kept                                                                                                                                                                                                   | `pruneLedgers`                                                    |
| When may an action's identity change? | Only when the action's meaning or eligibility changes, which requires a new stable `ruleId`. Renaming the copy or changing a translation must not change an ID                                                                                                   | `PLAN_ITEM_IDS` + ADR-027 §3                                      |
| What happens to a bad record?         | Wrong version, wrong date, wrong zone or broken JSON → the key is removed; one malformed entry loses only that entry                                                                                                                                             | `readEnvelope`                                                    |
| Is anything sent to the server?       | No. There is no route, cookie, header or request field for a check-in; clearing storage is the only way it leaves                                                                                                                                                | ADR-027 §5                                                        |

Room dimensions are **still not stored as of Phase 3.1-a**, and that is now a decision rather than a deferral.
`sizePurifier` consumes length, width and height to compute a CADR estimate, but the values are held in
component state for the visit and never written to `bw.v1.*`, never sent in a request, and never logged
(ADR-028 §6). There is deliberately **no** `bw.v1.indoor` key and no schema for one: a room size is used for a
few seconds of arithmetic, so persisting it would create a data class with no purpose.

Indoor advice itself stores nothing either. `buildIndoorPlan()` is a pure function over
`data/reference/indoor-actions.json` plus the household answers already on the device; the plan is recomputed
on every render and no derived recommendation, count or score is persisted.

**Rules**

1. **Versioned reads.** A parser validates with Zod. Unknown shape or `v !== 1` → discard the key and start
   clean; never crash, never migrate silently in a way the user cannot see.
2. **Quota handling.** A `QuotaExceededError` disables persistence for the session and shows one honest
   inline notice ("We couldn't save your setup on this device").
3. **Private mode.** Storage unavailable → the product runs fully in memory; no feature is lost except
   persistence between visits.

### 3.1 AI consent record (Phase 3.4)

```ts
// bw.v1.consent
{
  v: 1;
  savedAt: string; // ISO 8601, when either value was last changed
  aiNarration: boolean; // default false
  shareHouseholdContext: boolean; // default false
}
```

| Question                             | Rule                                                                                                                                                                                                                                      | Where                         |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| What is stored                       | Two booleans and a timestamp. No model name, no model id, no question, no answer, no household fact, no identifier                                                                                                                        | `src/contracts/consent.ts`    |
| Are the values independent?          | Yes. `updateConsent({ aiNarration: true })` leaves the sharing answer exactly as it was, and vice versa                                                                                                                                   | `src/lib/consent-store.ts`    |
| What if the record cannot be parsed? | It is **discarded**, not migrated — the reader is asked again. A half-understood consent is not consent                                                                                                                                   | `readConsent`                 |
| What does it gate?                   | `aiNarration` is a precondition for any AI surface; `shareHouseholdContext` additionally gates the household block. `context.ts` attaches household facts only when **both** are true, and otherwise leaves the key **absent** (not `{}`) | `src/services/ai/context.ts`  |
| Does the server keep a copy?         | No. There is no server-side store, no session and no cookie. The flags never leave the browser in this build; the one AI route sends `consent: { false, false }`                                                                          | `app/api/ai/copilot/route.ts` |
| How is it withdrawn?                 | Either flag can be turned off independently; "Clear my data" removes the whole record with every other `bw.v1.*` key                                                                                                                      | `clearAllLocalData`           |
| Is it in the cache key?              | Indirectly and one-way: household facts change the bundle id, which is hashed into the answer-cache key. The record is not recoverable from it                                                                                            | `src/services/ai/cache.ts`    |

4. **Clear my data** (Settings) removes every `bw.v1.*` key and confirms exactly what was removed.
5. **No cross-tab identity.** `storage` events sync the household profile, the plan check state and consent;
   the Copilot thread is per-tab.
6. **Nothing sensitive in keys or values.** No free-text notes are stored; both records are closed enums plus
   booleans. An unknown field (a name, a note, an address) makes the record invalid and it is discarded.
7. **No numeric-key legacy.** The Phase 1 onboarding wrote an unversioned `{"0":"mumbai", …}` object to
   `bw.v1.profile`. It fails validation, is removed, and the user answers again — a silent migration would hide
   a change the user cannot see.

---

## 3. Server-side state

Only two things are stateful in the process:

| State                 | Size                    | Reset            | Notes                                                                          |
| --------------------- | ----------------------- | ---------------- | ------------------------------------------------------------------------------ |
| Provider response LRU | ≤ 16 entries            | Process restart  | Keyed `provider:area:window`; values are normalised `EvidenceValue` bundles    |
| Rate-limit buckets    | ≤ a few hundred entries | 60 s expiry      | Key = HMAC(salt, ip) truncated; salt is per-process and random                 |
| Upstream call counter | integer                 | Midnight (local) | Reported by `/api/health/ready`; protects the Open-Meteo 10k/day licence limit |

No process state is required for correctness: a cold start behaves identically, only slower.

---

## 4. Fixtures as a database substitute

`data/fixtures/manifest.json`:

```json
{
  "schemaVersion": 1,
  "fixtures": [
    {
      "id": "mumbai-2026-11-20T09-00Z",
      "provider": "open-meteo-cams",
      "endpoint": "https://air-quality-api.open-meteo.com/v1/air-quality?latitude=19.076&longitude=72.877",
      "capturedAt": "2026-11-20T09:00:12Z",
      "httpStatus": 200,
      "licence": "CC BY 4.0 — Open-Meteo, generated using CAMS information",
      "attributionUrl": "https://open-meteo.com/",
      "file": "mumbai-2026-11-20T09-00Z.json",
      "sha256": "…"
    }
  ]
}
```

Rules: fixtures are captured by `scripts/record-fixtures.ts` (Phase 1) and never edited by hand; the hash is
verified on load; a fixture with a missing manifest entry is a test failure. This is what makes the demo
deterministic _and_ honest.

---

## 5. Optional development database (not in the MVP path)

If AI evaluation history needs to live in a database, this is the only permitted schema — Drizzle,
Postgres, development/staging only:

```sql
create table ai_eval_run (
  id            uuid primary key default gen_random_uuid(),
  started_at    timestamptz not null,
  prompt_version text not null,
  model_id      text not null,
  dataset_id    text not null,
  case_count    int not null check (case_count > 0),
  schema_valid  numeric(5,2) not null check (schema_valid between 0 and 100),
  evidence_valid numeric(5,2) not null check (evidence_valid between 0 and 100),
  numeric_fidelity numeric(5,2) not null check (numeric_fidelity between 0 and 100),
  refusal_correct numeric(5,2) not null check (refusal_correct between 0 and 100),
  p95_latency_ms int not null check (p95_latency_ms > 0),
  notes         text
);

create table ai_eval_case (
  id            uuid primary key default gen_random_uuid(),
  run_id        uuid not null references ai_eval_run(id) on delete cascade,
  case_key      text not null,
  workflow      text not null check (workflow in ('briefing','copilot','indoor-coach','what-if')),
  passed        boolean not null,
  failure_code  text,
  latency_ms    int not null,
  unique (run_id, case_key)
);
```

There is deliberately no table for households, users, questions or answers. If a future phase proposes
one, it must be justified against ADR-007 first.

---

## 6. Retention and deletion

| Data             | Retention                                                                                          | Deletion path                                               |
| ---------------- | -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Local storage    | Until the user clears it                                                                           | Settings → Clear my data; also cleared by "Clear site data" |
| Plan check state | 12 h per entry, measured from its own `updatedAt`; a record is deleted when its last entry expires | Automatic prune on load + Settings → Clear my data          |
| Server caches    | ≤ 15 min                                                                                           | Process restart                                             |
| Logs             | Provider/route metadata only, no question text; host-defined retention                             | N/A (no PII)                                                |
| Fixtures         | Permanent (public data)                                                                            | Repo change                                                 |
| Eval results     | Per run, summary committed                                                                         | Repo change                                                 |

---

## 7. What a real database would require (if ever added)

Non-negotiables, written now to prevent a future shortcut:

1. No household identity without an explicit, revocable user decision.
2. Coarse area only; never precise coordinates.
3. Column-level encryption for any free text, and no free text by default.
4. `created_at`, `updated_at`, soft delete, and a documented erasure path (DPDP Act 2023 alignment to be
   reviewed by a qualified person — we do not claim compliance).
5. Versioned migrations with rollback; constraints for every invariant expressed above (e.g.
   `check (value is null or unit is not null)`).
6. Backups with a tested restore, and a retention policy shorter than the product's usefulness.
