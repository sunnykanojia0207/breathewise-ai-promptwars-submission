# Phase 3.5 — AI Trust Surfaces, Consent UI and Methodology v2

**Slice:** 3.5 · **Status:** **built, verified and documented — awaiting owner review** · **Date:** 2026-11-25
**Gate:** owner review before Slice 3.6. Nothing is committed, pushed, tagged or deployed (git: zero commits).
**The one line that matters:** this phase adds the surface that makes AI honest and still **cannot call a model** —
`AI_ENABLED=false`, no key exists, the only AI request the product can make is the disabled route, and its body is
exactly `question`, `language`, `style`.

Read against `AGENTS.md` §5–6, `docs/PHASE_3_PLAN.md` §10, `docs/DESIGN.md` §14.4, `docs/AI_ARCHITECTURE.md` §7,
`docs/SECURITY.md` §5.2, `docs/UX_FLOWS.md` F10, `docs/TESTING.md` §3, and ADR-030/031/032/033.

---

## 1. What the slice had to prove

1. No generated text can render anywhere without a visible label — and with no model configured, the label says
   so instead of making the claim.
2. A deterministic fallback is distinguishable from generated text by structure (heading, surface, `data-ai`), not
   by an error colour, and never looks like a broken feature.
3. Consent is two independent preferences, both off, saved in this browser only, and **not** an activation control.
4. The disclosure lists exactly what a request would carry and exactly what would never be sent.
5. A refusal renders as a calm answer with two real links, not as an error.
6. `/methodology` states which model is configured, what code decides, what a model may explain, what it cannot do,
   and what Google's free tier may do with a prompt — with a source and a verification date.
7. Hindi is complete, and nothing leaves this origin.

## 2. Files written or changed

| File                                          | New/changed | Role                                                                      |
| --------------------------------------------- | ----------- | ------------------------------------------------------------------------- |
| `src/features/ai/ai-status.ts`                | new         | Module-cached `GET /api/health/ready` probe; `resetAiStatusForTests()`    |
| `src/features/ai/ai-badge.tsx`                | new         | "AI-generated" + model id, or "not configured", or "Not AI"               |
| `src/features/ai/ai-surface.tsx`              | new         | Tinted vs sunken panel, `data-ai`, `aria-live="polite"`                   |
| `src/features/ai/ai-disclosure.tsx`           | new         | Would-be-sent / never-sent lists, household row gated, data-use statement |
| `src/features/ai/evidence-chips.tsx`          | new         | `usableEvidenceIds`: pattern **and** bundle membership                    |
| `src/features/ai/scope-chip.tsx`              | new         | Scopes supplied, household in/out                                         |
| `src/features/ai/fallback-answer.tsx`         | new         | Renders the deterministic fallback                                        |
| `src/features/ai/refusal-card.tsx`            | new         | Ten reasons × two real links, `role="note"`                               |
| `src/features/ai/ai-unavailable.tsx`          | new         | Failure code, retry only when retryable                                   |
| `src/features/ai/ai-preview.tsx`              | new         | The one caller of the disabled route                                      |
| `src/features/settings/ai-consent.tsx`        | new         | Two `role="switch"` preferences, cascade, withdraw, no-AI path            |
| `src/features/methodology/ai-methodology.tsx` | new         | Eight answers + verified data-use panel                                   |
| `src/domain/ai-fallback.ts`                   | new (moved) | Fallback composition, now reachable by UI (ADR-032)                       |
| `src/services/ai/fallback.ts`                 | rewritten   | `server-only` re-export of the domain module                              |
| `src/features/settings/ai-settings-card.tsx`  | **deleted** | Read-only Phase 3.4 card, replaced by the consent card                    |
| `app/(app)/settings/page.tsx`                 | changed     | Renders `AiConsent`; no longer reads `AI_ENABLED`                         |
| `app/(app)/methodology/page.tsx`              | changed     | Renders `AiMethodology`                                                   |
| `messages/{en,hi}.json`                       | changed     | 741 keys each, identical sets, +99 added / 8 obsolete removed             |
| `tests/unit/ai-surfaces.test.tsx`             | new         | 36 component cases                                                        |
| `tests/e2e/ai-consent.spec.ts`                | new         | 12 cases × 5 viewports, axe at 390/1440 × EN/HI                           |
| `tests/unit/ai-boundaries.test.ts`            | changed     | Asserts no UI file reads `AI_ENABLED`; no client file reads `process.env` |

No dependency was added. `package.json` is unchanged from Phase 3.4 (`@google/genai@3.6.1`, server-only).

## 3. The five AI shapes (what a reader sees)

| Shape       | Marker                          | Visible treatment                                                        | Guarantee                                                                            |
| ----------- | ------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| Generated   | `data-ai="generated"`           | AI-tinted panel, badge with model id                                     | Cannot render without the badge; with no configured model it prints "not configured" |
| Fallback    | `data-ai="fallback"`            | Sunken panel, heading "BreatheWise explanation (not AI)", badge "Not AI" | Different classes **and** different marker than generated (asserted)                 |
| Refusal     | `data-ai="refusal"`             | Plain surface, `Info` icon, two links under "Where to go instead"        | Two distinct internal links for all ten reasons (asserted)                           |
| Unavailable | `data-ai="unavailable"`         | Plain surface, code in mono, retry only if retryable                     | `AI_DISABLED` offers no retry, because retrying cannot help                          |
| Consent     | `role="switch"`, `aria-checked` | Label left, switch right, description under the label                    | Disabled state is a different picture (`border-dashed opacity-45 saturate-0`)        |

## 4. Consent (OD-3.5, ADR-030) as built

- Record: `bw.v1.consent` = `{ v: 1, savedAt, aiNarration, shareHouseholdContext }`, both booleans default `false`.
- The household switch is disabled while narration is off, and turning narration off writes
  `{ aiNarration: false, shareHouseholdContext: false }` — no dormant permission survives a withdrawal.
- An invalid record is discarded (and the key removed), never migrated.
- Withdraw reports the number removed from the actual record count; "Clear my data" removes the same key and
  reports its own count. `tests/e2e/ai-consent.spec.ts` asserts both.
- The card states, in both languages and in three places (subtitle, amber note, disclosure), that these are
  preferences and that AI is not configured in this build.

## 5. The request boundary (what one click can send)

The preview control sends `POST /api/ai/copilot` with `{ question, language, style }`.

| Check                                            | Evidence                                                                                                 |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| Key set is exactly those three                   | E2E asserts a sorted key list, in every viewport                                                         |
| No `bw.v1` key, household value, or consent flag | E2E seeds a real household record first, then asserts the serialised body contains none of those strings |
| Nothing is posted while the preference is off    | The button is disabled and a request listener records zero POSTs                                         |
| No third-party request                           | Every URL during the flow is on this origin; `googleapis`/`generativelanguage` never appear              |
| The route answers with the labelled fallback     | The response is passed through to the real disabled route; the UI shows the sunken panel                 |

## 6. Methodology v2 as built

Eight answers plus a verified data-use panel:

1. what deterministic code decides (concentration, band, forecast, plan rules and order, indoor advice, exposure,
   fares, evidence);
2. what a model may explain (plain-language explanation, summary of a validated plan, restatement in the chosen
   style/language);
3. what it cannot do (compute a number, add an unsupplied source or action, give medical advice or a "safe" verdict,
   claim street/ward/building precision);
4. which model is configured — from the readiness probe, or "No model is configured in this build";
5. the guards (schema, evidence ids, numbers already in the bundle, refusal, deterministic fallback);
6. using the app without AI;
7. reporting an incorrect answer (model name, prompt version, evidence ids);
8. **Google's free tier and data use** — free-tier content is used to improve their products, paid-tier content is
   not, this build has AI disabled, and "free usage does not mean private usage". Source
   `ai.google.dev/gemini-api/docs/pricing`, verification date **25 November 2026**.

No accuracy, certification, guarantee or measured-quality claim appears on the page (asserted by a forbidden-string
scan in both the unit and E2E suites).

## 7. No model call — the evidence, not the promise

- `AI_ENABLED` is read by exactly two server modules: `src/lib/env.ts` and `src/services/ai/client.ts`
  (boundary test).
- No UI file reads the flag; no client component reads `process.env` at all (boundary test).
- Exactly one file imports `@google/genai`; no route constructs a client or calls `generateContent` (unchanged
  Phase 3.4 assertions, still green).
- The one runtime AI request made this session is the disabled route, returning `200` + `AI_DISABLED` fallback.
- No key exists in the environment, nothing was spent, and the client bundle contains no SDK code.

## 8. Verification (commands and results, this session)

| Command                                            | Result                                                                                                                                |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `npx tsc --noEmit`                                 | **exit 0**                                                                                                                            |
| `npx eslint src tests app scripts`                 | **exit 0**, 0 errors, 0 warnings                                                                                                      |
| `npx prettier --check .`                           | clean, including `docs/` and the JSON message files                                                                                   |
| `npx vitest run`                                   | **713 passed / 49 files**, exit 0 (was 674/48)                                                                                        |
| `npx vitest run --coverage`                        | **95.41 lines / 89.80 branches / 95.95 functions / 97.08 statements** (thresholds 85/75/80/85 unchanged; was 94.83/89.35/94.89/96.58) |
| `npx playwright test tests/e2e/ai-consent.spec.ts` | **63 passed** (12 cases × 5 viewports)                                                                                                |
| `npx playwright test` (full suite, five viewports) | **809 passed, 21 skipped, 0 failed**, exit 0 (14.4 min)                                                                               |
| `npx next build`                                   | **exit 0**, TypeScript finished in 38.5 s, **14 app routes** + `/_not-found`, no new route this phase                                 |
| i18n parity                                        | en **741** / hi **741**, identical key sets                                                                                           |
| Visual QA                                          | 16 screenshots in `.cache/ai35/` at 390 and 1440, EN and HI                                                                           |
| Overflow measurement                               | `/settings` and `/methodology`: `scrollWidth == clientWidth` at 360/390/768/1440; no element crosses the right edge                   |

## 9. Full-suite results and build

| Gate                                              | Result                                                                                                                                                                                                        |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Full Playwright suite (all specs, five viewports) | **809 passed, 21 skipped, 0 failed** (14.4 min). The 21 skips are the axe cases outside 390/1440, by design                                                                                                   |
| `npx next build`                                  | **exit 0**; route table unchanged from 3.4 — 14 app routes plus `/_not-found`, one `ƒ /api/ai/copilot`. No route was added in this phase, which is the point: trust surfaces are presentation, not capability |
| Server/client SDK split                           | unchanged: the SDK stays in server output only and the client bundle contains no `GEMINI`, `AIza` or `google/genai` string                                                                                    |

## 10. Defects found by looking, and fixed

| #   | Defect                                                                                                                        | Fix                                                         |
| --- | ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| 1   | The disabled household switch looked identical to the enabled one at 390 px                                                   | `border-dashed opacity-45 saturate-0` on the disabled track |
| 2   | Evidence chips wrapped their scope label to three lines and the longest rule id ran to the card edge                          | Two-line chip: scope label above a `break-all` mono id      |
| 3   | The refusal card's `Info` icon was vertically centred against a two-line heading                                              | `items-start` + `mt-0.5` on the icon                        |
| 4   | "AI is not configured in this build…" appeared twice on `/settings`; the free/paid statement appeared twice on `/methodology` | Deleted the duplicate copy (ADR-033), never softened it     |

Three of the four were invisible to the DOM tests and only appeared in a screenshot review. That is the argument
for keeping the visual pass in the gate.

## 11. Risks added or changed in this phase

| Id       | Risk                                                                                                         | Mitigation                                                                                                                                                                                                                         |
| -------- | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **R-58** | A saved preference can be read as activation ("I turned AI on") even when the copy says otherwise            | The status badge, the amber note and the disclosure all state "not configured"; a component test asserts the note exists in both locales; the preview button is the only thing the preference unlocks, and it returns the fallback |
| **R-59** | The E2E shell shares one in-process rate bucket, so a run can end in `RATE_LIMITED` rather than the fallback | The body assertion is strict (that is the claim); the render assertion accepts either honest terminal state and names `RATE_LIMITED` when it occurs                                                                                |
| **R-60** | A trust surface can be visually convincing and still be wrong (a label proves labelling, not quality)        | Unchanged: ADR-031 keeps every quality gate "not measured" until a capture is approved; `CHALLENGE_ALIGNMENT.md` R5 stays short of `Built`                                                                                         |

## 12. What is deliberately not built

- No Copilot surface (3.7), no daily briefing (3.6), no indoor coach (3.8), no what-if (3.9).
- No model activation, no live capture, no quality measurement.
- No new route, no new dependency, no server-side storage of preferences.
- `scripts/verify-honesty.ts` remains unbuilt (roadmap 2.7 / Phase 3.10).

## 13. Owner decisions still open

| Decision                                             | Blocks                       | Why it cannot be assumed here                                              |
| ---------------------------------------------------- | ---------------------------- | -------------------------------------------------------------------------- |
| **OD-3.7** (JSON vs SSE)                             | 3.6, 3.7                     | Copilot streaming changes the envelope, the client and the tests           |
| **OD-3.8** (how the language is stated on the label) | 3.6–3.9                      | The badge currently names the model only; the language rule is still unset |
| **OD-3.11** (no fifth workflow)                      | 3.6–3.9                      | Community stays a projection of the same snapshot path                     |
| Any live-provider or capture approval                | every measured quality claim | ADR-031 refuses to run `recorded`/`live` without it                        |

## 14. Stop point

Phase 3.5 is complete and stops here. The next slice (3.6 briefing, 3.7 Copilot, or the consent-driven surfaces)
will not start until the owner reviews this report and names it. No commit, push, tag, deployment, model call or
spend has occurred.
