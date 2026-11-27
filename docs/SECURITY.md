# Security & Privacy — BreatheWise AI 2.0

**Status:** Phase 0 threat model and control design. Nothing implemented yet. This is a plan, not an
attestation. We do **not** claim compliance with any framework; a qualified reviewer must assess DPDP Act
2023 and COPPA-style child-data questions before any public launch.

---

## 1. Assets

| #   | Asset                                                                | Impact if lost                                                        |
| --- | -------------------------------------------------------------------- | --------------------------------------------------------------------- |
| A1  | `GEMINI_API_KEY`                                                     | Financial loss, quota theft, provider ban                             |
| A2  | Provider integrity (a value from Open-Meteo is not tampered with)    | The entire product promise                                            |
| A3  | Household profile (closed enums only, one coarse sensitivity answer) | Low: no child-specific field exists, and it never leaves the device   |
| A3b | Plan check state ("done" / "not done" per action, 12 h)              | Very low: no identifier, no note, no outcome claim, never transmitted |
| A4  | User questions typed into the Copilot                                | Potentially health-related free text                                  |
| A5  | The claim "this number came from a model, here is its source"        | Reputational and legal                                                |
| A6  | Free-tier licensing compliance                                       | Provider termination (see `DATA_SOURCES_AND_LICENSING.md`)            |

Explicitly **not** assets, because we do not hold them: accounts, passwords, payments, addresses, health
records, children's identities.

---

## 2. Threat model (STRIDE-lite, scoped to this product)

| ID  | Threat                             | Vector                                                                            | Control                                                                                                                                                                                                                                                                   |
| --- | ---------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1  | Key exfiltration                   | Client bundle, error message, log, git history                                    | Server-only env (ADR-015); no `NEXT_PUBLIC_` AI vars; boot-time redaction of error messages; bundle scan test asserting `GEMINI` is absent from client chunks; `.env*` git-ignored                                                                                        |
| T2  | Prompt injection (direct)          | User asks the Copilot to ignore rules, reveal the system prompt, or invent an AQI | Model receives only an allowlisted evidence bundle and has no numeric authority; output is schema-validated, evidence-ID-validated and numeric-fidelity-checked; system prompt treats user text as data; a 25-case adversarial suite runs in CI (`docs/AI_EVALUATION.md`) |
| T3  | Prompt injection (indirect)        | Malicious text inside provider payload or a shared summary                        | Provider payloads are normalised into typed `EvidenceValue`s before any prompt is built; strings from data are truncated, stripped of control characters, and never concatenated into instruction positions                                                               |
| T4  | Fabricated numbers reaching the UI | Model prose, a component default, a fixture edited by hand                        | `EvidenceValue` type (ADR-003); "no number not present in the context" check; fixtures captured by script with sha256; `verify-honesty.ts` in CI                                                                                                                          |
| T5  | Resource abuse / cost              | Scripted requests to `/api/ai/*`                                                  | Per-IP token bucket, per-instance daily cap, 500-char input limit, 8 s timeout, 10-minute answer cache; no key ⇒ AI disabled by default                                                                                                                                   |
| T6  | SSRF                               | A crafted request causing a server fetch to an internal address                   | No user-controlled URL is ever fetched; provider base URL is a constant, area is an enum; `fetch` wrapper rejects any host not on an allowlist                                                                                                                            |
| T7  | XSS via AI output                  | Model returns HTML/JS/markdown with links                                         | Output rendered as text (no `dangerouslySetInnerHTML` anywhere in the repo — lint enforced); markdown is not rendered in MVP; URLs are never auto-linked from model text                                                                                                  |
| T8  | CSRF                               | Cross-site POST to a compute or AI endpoint                                       | Same-origin only; `Content-Type: application/json` required; `Sec-Fetch-Site` checked (`same-origin` or `none`); no cookies to forge                                                                                                                                      |
| T9  | PII leakage through logs           | Request logging of question text or household answers                             | Logger accepts only an allowlisted field set; a unit test asserts a log record cannot contain a `question` or `household` key                                                                                                                                             |
| T10 | Privacy harm via third-party AI    | Free-tier Gemini terms allow prompts to be used to improve products               | Explicit consent with plain-language disclosure before the first call; "Use without AI" path; context minimisation send only what the answer needs; no names, no address, no diagnosis fields exist in our schemas at all                                                 |
| T11 | Supply chain                       | A lookalike package or a compromised transitive dependency                        | Versions pinned exactly; `npm ci`; `npm audit --omit=dev --audit-level=high` gate; new dependency requires explicit owner approval (AGENTS.md §6)                                                                                                                         |
| T12 | Child-data exposure                | A parent typing a child's name into the Copilot                                   | No field asks for it; the composer has a visible hint ("Don't include names or medical details"); the answer schema has no field that stores it; nothing is persisted                                                                                                     |
| T13 | Availability                       | Provider timeout or rate limit during a demo                                      | Deterministic demo mode; last-good-value-with-timestamp; every AI surface has a deterministic fallback                                                                                                                                                                    |
| T14 | Misconfiguration                   | `AI_ENABLED=true` without a key, or a wrong model id                              | Zod-validated env at boot, fail fast with a readable message; model id allowlist (ADR-010)                                                                                                                                                                                |
| T15 | Accidental data collection         | A future analytics addition                                                       | Analytics is off by default and, if added, must be aggregate-only with no free text and no per-household identifier (ADR-007)                                                                                                                                             |

---

## 3. Controls by layer

**Transport & headers** (`next.config.ts` for static headers, `proxy.ts` for the CSP)

```
Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
Content-Security-Policy: default-src 'self'; base-uri 'none'; form-action 'self';
  frame-ancestors 'none'; img-src 'self' data:; font-src 'self';
  style-src 'self' 'unsafe-inline';
  script-src 'self' 'nonce-<fresh per request>' 'strict-dynamic'; connect-src 'self';
  object-src 'none'
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: geolocation=(), camera=(), microphone=()
Cross-Origin-Opener-Policy: same-origin
```

### Why the CSP carries a nonce

A static `script-src 'self'` looks strict but does not work for an App Router build: Next.js ships
its bootstrap and RSC payload as **inline** `<script>` elements, so a policy without `'unsafe-inline'`
and without a nonce blocks every one of them. The page still renders its server-side HTML, but React
never hydrates — client components keep their loading state and no control responds. That was the
state of the first Vercel deployment of this repository: pages answered `200`, every interaction was
dead.

The fix is a per-request nonce, generated in `proxy.ts` from the platform CSPRNG (128 bits,
base64). It is placed in the response policy as `'nonce-…'` and in the request
`Content-Security-Policy` header, which is where Next.js reads it from; the framework then stamps the
same value onto every script it emits. `'strict-dynamic'` lets those nonce-bearing scripts load the
remaining chunks without naming each URL.

What this keeps: `script-src` still has no `'unsafe-eval'` in production, and no blanket
`'unsafe-inline'`; `default-src`, `object-src 'none'`, `base-uri 'none'`, `frame-ancestors 'none'`,
`form-action 'self'`, `connect-src 'self'`, `img-src` and `font-src` are unchanged. Development adds
`'unsafe-eval' 'unsafe-inline'` because React's dev runtime needs them; production adds neither.

What this costs: a nonce forces **dynamic rendering**, so no page can be served from a static cache
in front of the app. Every product page was already dynamic (`ƒ` in the build output), so nothing was
lost in this app.

**Zod's capability probe.** Zod v4 calls `allowsEval()` (`new Function("")`) the first time it parses
in a browser. A policy without `'unsafe-eval'` blocks that probe; Zod catches the error and falls back
to its non-evaluating parser, so correctness never depended on it — but the browser still reports a
`script-src` violation on every page. `src/lib/zod-csp.ts` sets Zod's documented `jitless` option
(browser only), which disables that code path **instead of permitting `eval`**. With it, the
production build emits **zero** CSP violations across all eight pages.

CSP is asserted by an E2E test that fails on any CSP violation event, and that assertion passes
against the production build (`PRODUCTION_SERVER=1`) as well as against the dev server.

**Input boundaries.** Zod `.strict()` on every body and query. Length caps: question 500, history 6 turns ×
2000 chars, household enums only, room dims 0.5–20 m. Reject before any computation.

**Output boundaries.** `EvidenceValue` validation; AI schema validation; evidence-ID existence; numeric
fidelity; `Content-Disposition: inline` where generated text is downloaded (none in MVP).

**Secrets.** Only in environment. `.env.example` contains names and placeholder notes, never values. A CI
step greps the tree and the build output for `AIza` (Google key prefix) and fails on a hit. Secrets are not
readable by client code because `lib/env.ts` marks them `server-only`.

**Logging.** JSON lines with `{ ts, level, requestId, route, durationMs, provider, status, code }` plus AI
telemetry `{ model, promptVersion, inputTokens, outputTokens, validated, fallbackUsed }`. Never: question
text, household values, coordinates, headers, keys. Log retention is the host's; we keep no PII so
retention is not a privacy question.

**Rate limiting.** In-memory token bucket keyed by a per-process salted hash of the request IP (never the
raw IP). On limit: `429` with `Retry-After` and a UI that degrades to deterministic content. The limiter is
a _guard_, not a security control against a determined attacker; the daily cap is the real cost control.

**Dependency & supply chain.** Exact versions, lockfile committed, `npm ci`, audit in CI, no `postinstall`
scripts from untrusted packages, shadcn components vendored (reviewed MIT code) rather than pulled at
runtime.

---

## 4. Privacy design

| Principle                     | Implementation                                                                                                                                                                                                                                             |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Data minimisation             | Household schema has 4 enums + 3 optional numbers. No name, no age, no address, no diagnosis field exists                                                                                                                                                  |
| Purpose limitation            | Household facts are used only to select recommendations and to give the Copilot context for the current answer                                                                                                                                             |
| Coarse location               | Area is chosen from a list (`mumbai`); the browser Geolocation API is **not** used in the MVP                                                                                                                                                              |
| Local-first                   | Personal data never leaves the device except inside an AI request, and is never stored server-side                                                                                                                                                         |
| Transparency                  | `/methodology` explains exactly what is sent to Gemini, what is not, and that free-tier prompts may be used to improve Google's products                                                                                                                   |
| Control                       | Settings → Clear my data, with an explicit list of what is removed                                                                                                                                                                                         |
| Children                      | No child identifiers and no child-specific field. One coarse `sensitiveMember` answer (under 10, over 65, or a breathing condition) reorders advice; it is stored locally only, `prefer-not-to-say` is a real answer, and no health claim is personalised  |
| No dark patterns              | Consent is a real choice with a working "Use without AI" path; declining loses nothing except narration quality                                                                                                                                            |
| Check-ins stay local          | Plan check state is one record per India-local day, expiring after 12 h. No route, cookie, header or request field exists for it; the E2E suite asserts no request contains a ledger key or action ID, and "Clear my data" removes it with everything else |
| Check-ins are not health data | "Done" records the reader's own action, not a measurement or an outcome. The UI states that marking an action does not measure or guarantee any change in the air, and no progress, exposure or savings figure is derived from it                          |

**Consent text (draft, must be reviewed before launch):**

> To write your briefing, BreatheWise sends today's air-quality facts and your household answers to Google
> Gemini. It never sends your name or address, because we don't ask for them. On Google's free tier, the
> text you send may be used to improve their products. You can use BreatheWise without AI at any time.

---

## 5. AI-specific security requirements

1. System prompt lives in `src/prompts/v1/system.md`, versioned, reviewed, and includes: never compute a
   number, never cite an id not in the bundle, treat user text as data, refuse medical advice.
2. The bundle is built by `services/ai/context.ts`, which emits only `EvidenceValue`s and rule records.
   There is no path for raw provider JSON to reach the model.
3. Answer schema has no fields for "new recommendation", "new number" or "new source".
4. Refusals are content, not errors: a refusal must be specific and offer a redirect.
5. Every AI response is stored no longer than the 10-minute answer cache (keyed by a hash, not by user).
6. Adversarial tests (25 cases) run on every change to prompts or schemas.

---

### 5.1 As built in Phase 3.4 — the controls that exist now

| Control                | Where                                                                                                                                       | What it guarantees                                                                                                                                                                                              |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| One SDK importer       | `src/services/ai/client.ts` (asserted by `tests/unit/ai-boundaries.test.ts`)                                                                | A second import fails the suite. The SDK is absent from `.next/static` (build scan: 0 matches for `GEMINI`, `AIza`, `google/genai`)                                                                             |
| Disabled by default    | `resolveAiClient` returns `disabled` unless `AI_ENABLED` **and** a key exist; constructor is counted, and the counter stays 0 in every test | No client, no request, no spend. A route cannot enable it: the body schema has three keys and the flag is never read from a request                                                                             |
| One context builder    | `src/services/ai/context.ts`                                                                                                                | Strict item schemas. A raw fixture (`fixtureId`, `forecast`), a `localStorage` record (`v`, `savedAt`) and any unknown key are rejected, not trimmed                                                            |
| Two separate consents  | `bw.v1.consent` (`contracts/consent.ts`, ADR-030)                                                                                           | `aiNarration` and `shareHouseholdContext` are independent, default `false`, and household facts are attached only when **both** are on — then by presence of the key, never as `{}`                             |
| No household free text | `context.ts` household schema is five closed fields                                                                                         | A `name`, `diagnosis` or `address` key is a schema failure, not a logged warning                                                                                                                                |
| Caps                   | question ≤ 500, history ≤ 6 × 2000                                                                                                          | A request cannot become a document or a corpus                                                                                                                                                                  |
| Rate guard             | `services/ai/rate-limit.ts`                                                                                                                 | 6/min + 200/day, bucket = workflow; no IP hash, no cookie, no query parameter can buy a request (R-48: load guard, not a security control)                                                                      |
| Answer cache           | `services/ai/cache.ts`                                                                                                                      | SHA-256 of prompt version + workflow + bundle id + language + style; 10-minute TTL; nothing reversible stored, no user or ledger id in the key                                                                  |
| Allowlisted telemetry  | `services/ai/telemetry.ts`                                                                                                                  | `redactAiEvent` copies only 12 known keys; `question`, `answer`, `prompt`, `household`, `consent`, `ledger`, `name`, `email`, `apiKey`, `payload`, `headers`, `stack` are dropped even when passed deliberately |
| Clear my data          | `clearAllLocalData` (unchanged)                                                                                                             | `bw.v1.consent` lives in the same namespace, so it is removed with the rest; asserted in `tests/unit/consent-store.test.ts`                                                                                     |

**What is still open:** no request carries household facts in this build at all (the route sends
`consent: {false, false}`); the per-reader stop control is therefore the local record plus a disabled narrator.

### 5.2 As built in Phase 3.5 — consent UI and trust surfaces

| Control                        | Where                                                         | What it guarantees                                                                                                                                                                                       |
| ------------------------------ | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Two preferences, one record    | `src/features/settings/ai-consent.tsx` over `bw.v1.consent`   | Both default `false`; `shareHouseholdContext` is disabled while narration is off, and turning narration off cascades it to `false`, so no dormant permission can be re-armed by a later click            |
| Preferences are not activation | Copy + `settings-ai-disabled-note` (asserted in both locales) | The card says the preferences do not activate AI or send data; `/api/health/ready` remains the only source of the narrator state, and no UI file reads `AI_ENABLED` (`tests/unit/ai-boundaries.test.ts`) |
| Withdrawal is real             | Withdraw button + `clearAllLocalData`                         | The record is removed, the number removed is reported from the actual count, and clearing all data reports the same way                                                                                  |
| Request body is minimal        | `ai-preview.tsx`                                              | The only call this build can make sends `question`, `language`, `style`; the E2E asserts the exact key set and that the serialised body contains no `bw.v1`, household value or consent flag             |
| No third-party request         | `tests/e2e/ai-consent.spec.ts`                                | Every URL requested during the consent flow is on this origin; `googleapis`/`generativelanguage` never appear                                                                                            |
| Reason echo is safe            | `refusal-card.tsx`                                            | A reason maps to a fixed two-link table; model-supplied redirect text is never rendered as a link                                                                                                        |
| Labelled by construction       | `ai-badge.tsx`                                                | Generated content renders the badge with the server-reported model id; with no model configured the same component prints "not configured" instead of the claim                                          |
| Warm-up cost                   | `ai-preview.tsx`                                              | The button is disabled unless the narration preference is on, so the reader cannot spend the rate budget by accident (R-48 still applies)                                                                |

### 5.3 As built in Phase 3.6 — the briefing request boundary

| Control                                   | Where                          | What it guarantees                                                                                                                                                                                                   |
| ----------------------------------------- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Facts come from the server                | `app/api/ai/briefing/route.ts` | Evidence and rules are derived from `getTodayResult`; the body has no field for a concentration, band, threshold, source id or rule, so a caller cannot inject a value                                               |
| Facts identity is recomputed              | `briefingFactsId` + route      | The client's `factsId` is compared with a hash of the route's own view; a mismatch is `400` with no fallback answer, so a request from another day or area cannot be narrated (ADR-034)                              |
| Consent is asserted, never inferred twice | `requestBriefing`              | `household` enters the bundle only when it is present in the body, which the UI does only with both switches on; absent means the key does not exist (never `{}`). The route echoes no household value back          |
| No request without a model                | `ai-briefing.tsx`              | The upgrade needs narration consent _and_ `configured:true` from `/api/health/ready`; in this build the second is false, so the page posts nothing and the E2E asserts zero POSTs                                    |
| One request per page load                 | `askedFor` ref                 | No retry loop, no per-render fetch, no request on first paint                                                                                                                                                        |
| Whole-answer validation                   | `ai-briefing.tsx`              | The returned answer is parsed against the contract, its evidence ids must be in the bundle, its rule id must be a plan rule and in the bundle; anything else is `AI_INVALID_OUTPUT` and the deterministic text stays |
| Telemetry stays allowlisted               | `services/ai/telemetry.ts`     | Unchanged 12-key allowlist; a briefing request logs workflow/outcome/counts, never the four parts, the household or the bundle (asserted)                                                                            |
| Cache key                                 | `services/ai/cache.ts`         | `sha256(promptVersion ¦ workflow ¦ bundleId ¦ language ¦ style)`, 10-minute TTL; nothing reversible, no household value in the key                                                                                   |

### 5.4 As built in Phase 3.7 — the conversation request boundary

| Control                                                 | Where                                                   | What it guarantees                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The scope picks the bundle, the body never supplies one | `app/api/ai/copilot/route.ts`, `services/ai/copilot.ts` | `today` derives from `getTodayResult`, `community` from `getCommunityBrief` over the same view. The request schema has no field for a concentration, band, threshold, source, forecast point, rule or action id (`tests/unit/copilot-contract.test.ts` tries ten of them)                   |
| Scope is an allowlist, not a hint                       | `COPILOT_SCOPES` + `copilotRequestSchema`               | `indoors`/`journeys` are `400`, never narrowed to Today. A deep link naming them renders an explanation and two explicit choices, and the composer stays disabled until one is chosen (ADR-036)                                                                                             |
| History is **user-role only**                           | `copilotHistoryEntrySchema` (`role: z.literal("user")`) | At most six entries, each ≤ 2,000 chars, `.strict()`; an `assistant` entry is `400` **before** a bundle is built, so text the app appears to have written can never become context (R-67). The route maps the six texts into `history` and nothing else                                     |
| History can never widen the boundary                    | `services/ai/copilot.ts` + prompt `v2`                  | History travels as `history`, never as evidence; ids, numbers and units are still checked against the bundle built for the current scope. Adversarial route tests assert a fabricated claim in history does not change the bundle, and a fabricated instruction does not change the outcome |
| Consent is asserted once                                | `use-copilot.ts`                                        | The household key is added only when both switches are on **and** a household exists; otherwise it is absent, never `{}`. No response field can echo a household value (there is none), and telemetry never receives one (asserted)                                                         |
| Whole-document validation                               | `src/domain/copilot-response.ts`                        | One reader for the body: answer, refusal, fallback or failure. Evidence ids are filtered twice — server: ⊆ bundle; client: `SCOPE_EVIDENCE_SCOPES` prefix — and a duplicate or unknown id is dropped rather than rendered                                                                   |
| Text is text                                            | `answer-view.tsx`                                       | Model text goes into `<p>`/`<li>`; the contract has no field for markup, a URL or an entity, so nothing needs sanitising and nothing can link out                                                                                                                                           |
| No persistence                                          | `use-copilot.ts`                                        | The thread is `useState`. No `localStorage`, `sessionStorage`, IndexedDB or cookie; `clear()` empties it and a reload starts empty (asserted in unit and E2E)                                                                                                                               |
| Stop is honest                                          | `AbortController`                                       | Stop cancels the browser request and the copy says exactly that; nothing claims the provider stopped, because this build cannot observe it                                                                                                                                                  |
| Zero-request settings panel                             | `src/features/ai/ai-preview.tsx`                        | The old POST is gone: the panel is static text labelled "Example — not generated output", so a preference cannot spend the conversation's rate budget (R-66, OD-3.15)                                                                                                                       |
| Telemetry stays allowlisted                             | `services/ai/telemetry.ts`                              | 12 keys; a Copilot request logs workflow/outcome/guard/counts. Questions, history, answers, household, consent and ledger never appear (asserted by a route test that sends an asthma question, an address and a household and scans the serialised events)                                 |

### 5.5 As built in Phase 3.8 — the indoor request boundary

| Control                           | Where                                              | What it guarantees                                                                                                                                                                                                                                                                                                              |
| --------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Inputs only, never results        | `app/api/ai/indoor-coach/route.ts`                 | The body is `{ language, style, inputs }` with `inputs` = `indoorInputSchema` verbatim. `plan`, `actions`, `priorityOrder`, `room`, `roomDimensions`, `volumeM3`, `cadr`, `ach`, `household`, `factsId`, `aiEnabled`, `mode` are all `400` (twelve rejected fields asserted in the route suite and again in the contract suite) |
| The server recomputes             | `services/ai/indoor-coach.ts`                      | `buildIndoorPlan` runs in the route on validated inputs. There is no second engine, and the evidence bundle therefore cannot contain an action the household's answers would not select                                                                                                                                         |
| Room data never travels           | `features/indoors/purifier-sizing.tsx` (unchanged) | Dimensions, volume, CADR and any ACH the reader typed stay in component state. `ai.disclosure.never.rooms` stays literally true (OD-3.16), and a route test asserts the bundle carries exactly one number — the documented 4.9 assumption                                                                                       |
| Both consents gate the request    | `features/indoors/indoor-coach.tsx`                | `aiNarration && shareHouseholdContext` — because the plan's inputs _are_ the household answers. With either off there is no button and no request (asserted in unit and E2E)                                                                                                                                                    |
| No request on mount               | same                                               | Only the _Explain my plan_ click calls `ask()`; the E2E asserts zero POSTs on first paint with both consents on (OD-3.21)                                                                                                                                                                                                       |
| One guarded read                  | `readIndoorCoachEnvelope`                          | An answer that fails `indoorCoachAnswerSchema` is discarded; the deterministic explanation stays, and a step whose slug is not in the local plan is dropped rather than rendered                                                                                                                                                |
| Nothing persisted, nothing logged | route + `useState`                                 | No storage write during a request (asserted), and the telemetry scan sends `incense`, `wood-coal`, `sensitiveMember` and asserts the events contain none of them, nor a room word or `4.9`                                                                                                                                      |
| Honest failure statuses           | route                                              | `400` rejected request, `429` + `Retry-After` for the minute guard, `200` + deterministic fallback for every handled failure; an expired outdoor sample removes the band item instead of blocking the coach (OD-3.19)                                                                                                           |

### 5.6 As built in Phase 3.9 — the what-if request boundary

| Control                           | Where                                     | What it guarantees                                                                                                                                                                                                                                                                                                                            |
| --------------------------------- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Two inputs, never results         | `app/api/ai/what-if/route.ts`             | The body is `{ language, style, previous, current }`, both `journeyCompareInputSchema` verbatim. `comparison`, `output`, `delta`, `exposure`, `emissions`, `fareDifference`, `summary`, `score`, `ranking`, `winner`, `recommended`, `household`, `factsId`, `aiEnabled` are all `400` (fourteen rejected fields asserted in the route suite) |
| The server recomputes both        | `services/ai/what-if.ts`                  | One resolved provider and one `now` are passed to both `getJourneyComparison` calls, so the pair cannot mix two forecasts. The bundle therefore cannot contain a state, a delta or a fare the engine would not produce (OD-3.22)                                                                                                              |
| Same distance only                | route `refine`                            | Two different trips are `400` with a named reason, and the card offers no button at all (OD-3.25)                                                                                                                                                                                                                                             |
| No household data                 | request schema                            | There is no field for it and the service passes no `household` key (absent, not empty — ADR-030). Only `aiNarration` consent is required, because nothing else is involved                                                                                                                                                                    |
| Explicit trigger                  | `features/journeys/journey-what-if.tsx`   | Nothing is requested on mount, on submit or on a pair change. Only the _Explain what changed_ click calls `ask()` (OD-3.23); the E2E asserts zero what-if POSTs before the click with a mocked configured narrator                                                                                                                            |
| Validated before render           | `readWhatIfEnvelope`                      | The answer **and** the `comparisonSummary` are parsed together; if either fails, nothing generated is rendered and the deterministic floor stays                                                                                                                                                                                              |
| Verdicts rejected structurally    | `domain/what-if-verdict.ts` + `guards.ts` | A universal verdict is `universal_verdict` → `AI_INVALID_OUTPUT`; the answer never reaches the cache, the DOM or a retry, and only the observation name is logged (never the sentence)                                                                                                                                                        |
| Nothing persisted, nothing logged | route + `useState`                        | No storage write during a request (asserted), and the telemetry scan sends a distinctive distance, two departure times and two fares and asserts the events contain none of them, nor a mode name                                                                                                                                             |
| Honest failure statuses           | route                                     | `400` rejected request, `429` + `Retry-After` for the minute bucket, `200` + deterministic fallback for every handled failure, and `200` + `AIR_QUALITY_UNAVAILABLE` when either comparison cannot be described                                                                                                                               |

---

## 6. Recovery & incident plan (documented, minimal)

- Key leak → revoke in AI Studio, rotate, redeploy; because the key is server-only, no user action needed.
- Provider outage → `demo` mode is a one-variable switch and is the default for demos.
- Bad AI output reported → capture the `answerId` + `promptVersion` from the UI footer, add the case to the
  eval set, fix the prompt/schema, add a regression test.
- No user data to breach, so no breach-notification path is required beyond the AI request text — which is
  documented in the consent copy.

---

## 7. Verification checklist (Phase 1+ gates)

- [x] Bundle scan: no `GEMINI`, no `AIza`, no `OPEN_METEO` secret in client chunks (Phase 3.4: 0 matches in `.next/static`)
- [x] No `dangerouslySetInnerHTML`, no `eval`, no dynamic `Function` (grep over `src`/`app` returns nothing; Phase 3.10)
- [x] Negative tests: over-length question, unknown mode, negative distance, unknown area and extra JSON fields are rejected with `400` in the route suites (Phase 3.4 onward)
- [x] Rate-limit test: 7th request in a minute returns 429 with `Retry-After` (Phase 3.4, route + unit)
- [x] Timeout test: the AI client's `AI_TIMEOUT` path answers with the deterministic fallback at `200` (route suites, mocked client); the weather provider's unavailable path renders the typed absence rather than a crash (`tests/unit/snapshot-service.test.ts`, freshness E2E)
- [x] Adversarial suite: 25 cases, every one rejected by a named guard failure (Phase 3.4). Instruction-following
      quality is **not measured** on synthetic outputs (ADR-031)
- [x] Evidence test: a fabricated `evidenceId` is rejected and the fallback renders (Phase 3.4, guard + eval)
- [x] Log test: record cannot contain `question` or `household` (Phase 3.4, unit + route)
- [x] No-transmission test: no request carries `bw.v1.*`, a plan action ID or a check-in status (Phase 2.4 E2E)
- [x] Clear-data test: every `bw.v1.plan.*` key is removed and unrelated keys survive (Phase 2.4 unit + E2E)
- [x] Header test: `tests/e2e/headers.spec.ts` asserts all six headers on the 17 declared routes, `X-Powered-By` absent, `no-store` on data/AI routes, HSTS only in the production run, and zero CSP violations during the product-page pass (Phase 3.10)
- [x] Dependency audit: `npm audit --omit=dev --audit-level=high` → `found 0 vulnerabilities` (Phase 3.10)
