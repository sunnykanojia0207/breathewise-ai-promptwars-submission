# BreatheWise AI 2.0

**Urban Air Quality Assistant** · PromptWars Virtual — Main Challenge 06

> **Breathe smarter. Live better. Choose cleaner.**

BreatheWise is an India-first clean-air companion for households and communities living through
urban air pollution and winter smog. It takes a regional air-quality forecast, a household's own
answers and a set of cited rules, and turns them into something a family can act on before 8 a.m.:
what the air means today, what to do indoors, which journey is less exposing, and what one change
actually costs in exposure, emissions and rupees.

The demonstration location is Mumbai.

> [!IMPORTANT]
> **This is a demonstration build, and the README says so everywhere it matters.**
> Air-quality values come from the **Open-Meteo model** at one coarse Mumbai grid cell, and are
> labelled model-based everywhere they appear — never a CPCB station reading. If the provider is
> unavailable the app falls back to the **synthetic demo fixture**, clearly badged as demo data.
> AI narration is **off in the default configuration** (`AI_ENABLED` unset) and the build is
> designed to run with every AI surface rendering a deterministic, clearly labelled fallback.
> The build also ships an **activation path for `gemini-3.5-flash-lite`**: setting the three AI
> variables in the deployment environment enables real narration over the same computed facts.
> Whether a given deployment has AI on is not a guess — `/api/health/ready` reports
> `ai.configured` and the active model id. AI answer-quality measurement is deferred either way.
> This is **not** production software, not a medical or regulatory tool, and it makes no
> real-time, street-level or health claim.

---

## Contents

1. [The problem](#1-the-problem)
2. [Our solution](#2-our-solution)
3. [Challenge alignment](#3-challenge-alignment)
4. [Screenshots](#4-screenshots)
5. [How it works](#5-how-it-works)
6. [AI architecture and GenAI transparency](#6-ai-architecture-and-genai-transparency)
7. [Data sources and assumptions](#7-data-sources-and-assumptions)
8. [Architecture and technology stack](#8-architecture-and-technology-stack)
9. [Installation and local development](#9-installation-and-local-development)
10. [Testing and quality assurance](#10-testing-and-quality-assurance)
11. [Security and privacy](#11-security-and-privacy)
12. [Known limitations and roadmap](#12-known-limitations-and-roadmap)
13. [Challenge submission information](#13-challenge-submission-information)
14. [Documentation map](#14-documentation-map)
15. [Licence and acknowledgements](#15-licence-and-acknowledgements)

---

## 1. The problem

Winter smog in Indian cities is a seasonal fact of life, and the information available to families
does not match the decisions they have to make.

- **Air-quality information is published as a number and a colour, not a decision.** A parent
  reading "PM2.5 86" still does not know whether to move the morning walk, close the windows, or
  change the school route.
- **Regional models are presented as neighbourhood truth.** A forecast that covers one coarse
  regional model grid cell is read as "the air on my street", so people either over-trust it or
  correctly stop trusting all of it.
- **Indoor air is treated as an afterthought.** Households cook, burn incense, ventilate and run
  purifiers with no guidance that connects their own kitchen and habits to what they breathe.
- **Advice is generic and unprioritised.** "Use public transport" is not a plan for someone with a
  two-wheeler, a school run and a tight budget, and it rarely says what changes and what does not.
- **Impacts get collapsed into one score.** Exposure avoided, emissions avoided and money saved move
  in different directions. A single "green" badge hides the trade-off instead of showing it.

BreatheWise addresses the translation, locality and agency gaps: it explains the regional forecast
in plain language, separates what is measured from what is modelled from what is simply unavailable,
and keeps the three impacts of a choice visibly apart.

**Target users:** urban households in Mumbai and comparable Indian cities — parents planning a
school run, people with a home purifier or none, households whose cooking and ventilation choices
are part of the problem, and community organisers who need one shared, attributable brief.

---

## 2. Our solution

Eight experiences, all reachable from the running application:

| Feature                 | Route          | What it does                                                                                                                                                    |
| ----------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Today**               | `/`            | The current PM2.5 concentration with its CPCB six-band reference, freshness, provenance, an 18-hour forecast chart, a household plan and a Daily Briefing card  |
| **Indoor Air Guardian** | `/indoors`     | A cited indoor action plan in priority tiers, a purifier-sizing calculator that runs in the session only, and the Indoor Coach explanation card                 |
| **Journeys**            | `/journeys`    | A comparison of 2–4 travel modes where exposure opportunity, emissions and cost stay **separate**, plus a What-if card after a second, same-distance comparison |
| **Community**           | `/community`   | A shared regional brief: 12-hour trend, coverage statement, a selectable action library, and copy/share text that carries the limitation and attribution        |
| **Copilot**             | `/copilot`     | Question-and-answer over two scopes (`today`, `community`), with evidence chips, refusals that redirect instead of failing, and a rate-limit notice             |
| **Settings**            | `/settings`    | The two AI preferences, the AI status line, a static example, and the household answers                                                                         |
| **Methodology & Trust** | `/methodology` | Every rule, constant, limitation and the AI data-use fact, with its verification date                                                                           |
| **Onboarding**          | `/onboarding`  | Six short steps — three preferences, then three household questions — skippable at any point and stored in this browser only                                    |

### How the pieces work together

The household context is the thread. Onboarding and Settings record a small, fixed set of answers
(area, focus, usual travel mode, kitchen exhaust, indoor sources, purifier ownership). Those answers
select and order recommendations on Today and Indoors; they give Journeys the modes worth comparing;
and they form the Copilot's context bundle when consent is on. Nothing is inferred beyond what the
household supplied, and nothing is stored on a server.

The three impacts never merge. A journey comparison reports **exposure opportunity** (an ordinal
band plus minutes, not a dose), **emissions** (a qualitative class — there is no verified emissions
factor, so no number is invented) and **cost** (only what the household typed in). No composite
score, no "greenest" badge.

Four AI-facing surfaces exist — Daily Briefing, Copilot, Indoor Coach and What-if. In this build all
four answer with the deterministic fallback, rendered as **"BreatheWise explanation (not AI)"** with
its own visual treatment.

---

## 3. Challenge alignment

| Challenge expectation             | What is implemented                                                                                                                | Honest limitation                                                                                          |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| **Smart assistant**               | Copilot answers questions over two scopes with evidence chips, refusals and follow-up framing                                      | The assistant does not call a model in this build; answers are deterministic fallback text                 |
| **Logical decision-making**       | Pure domain rules own band mapping, forecast anchors, plan priority, purifier sizing, journey comparison and briefing assembly     | Rules are cited but not validated against real household outcomes                                          |
| **Context-aware recommendations** | Household answers reorder and select recommendations on Today, Indoors and Journeys                                                | Context is six browser-local answers; there is no account, history or learned personalisation              |
| **Indoor air-quality guidance**   | Tiered, cited action plan; purifier CADR/ACH sizing from room inputs; explicit "guidance, not a measurement" labelling             | No indoor sensor, so no indoor measurement is claimed or displayed                                         |
| **Low-emission daily routines**   | Household plan on Today; journey comparison across modes with an emissions class per mode                                          | Emissions are qualitative only — no India-specific verified factor was available, so no kg figure is shown |
| **Sustainable alternatives**      | Community action library; journey mode alternatives; indoor source-reduction actions                                               | Alternatives are illustrative and rule-selected, not costed against a real household budget                |
| **Explanation of impacts**        | Exposure opportunity, emissions and cost are reported separately, each with source, interval, confidence and limitations           | Exposure is an ordinal opportunity band, not a dose; no health outcome is predicted                        |
| **Community usability**           | Shared regional brief with a coverage statement, selectable actions, and copy/share text that keeps the limitation and attribution | Copy/share is text only; there is no multi-user sync, no accounts and no server-side community data        |

Traceability for every row, including the anti-requirements the challenge tempts a team to fake,
lives in [`docs/CHALLENGE_ALIGNMENT.md`](docs/CHALLENGE_ALIGNMENT.md).

---

## 4. Screenshots

All images below are committed in this repository and were captured from **this build** at 390 px
and 1440 px, English with one Hindi state.

|                                                  Today                                                   |                                                Indoor Air Guardian                                                 |                                                      Journeys                                                      |
| :------------------------------------------------------------------------------------------------------: | :----------------------------------------------------------------------------------------------------------------: | :----------------------------------------------------------------------------------------------------------------: |
| <img src="docs/screenshots/submission/today-390-en-fresh.webp" width="220" alt="Today screen at 390 px"> | <img src="docs/screenshots/submission/indoors-1440-en-plan.webp" width="220" alt="Indoor Air Guardian at 1440 px"> | <img src="docs/screenshots/submission/journeys-390-en-ready.webp" width="220" alt="Journeys comparison at 390 px"> |

|                                                           Community                                                           |                                                      Copilot                                                      |                                                Methodology & Trust                                                 |
| :---------------------------------------------------------------------------------------------------------------------------: | :---------------------------------------------------------------------------------------------------------------: | :----------------------------------------------------------------------------------------------------------------: |
| <img src="docs/screenshots/submission/community-390-en-share-dialog.webp" width="220" alt="Community share dialog at 390 px"> | <img src="docs/screenshots/submission/copilot-390-en-empty.webp" width="220" alt="Copilot empty state at 390 px"> | <img src="docs/screenshots/submission/methodology-1440-en-top.webp" width="220" alt="Methodology page at 1440 px"> |

|                                                    Settings (consent on)                                                     |                                                   Today (Hindi)                                                   |                                                   What-if result                                                   |
| :--------------------------------------------------------------------------------------------------------------------------: | :---------------------------------------------------------------------------------------------------------------: | :----------------------------------------------------------------------------------------------------------------: |
| <img src="docs/screenshots/submission/settings-390-en-consent-on.webp" width="220" alt="Settings with consent on at 390 px"> | <img src="docs/screenshots/submission/today-390-hi-fresh.webp" width="220" alt="Today screen in Hindi at 390 px"> | <img src="docs/screenshots/submission/journeys-390-en-whatif.webp" width="220" alt="What-if comparison at 390 px"> |

Every image above is deterministic runtime output from this build. The nine captures in this gallery
are stored as **lossless WebP**: each one decodes to pixels identical to its PNG capture, so nothing
in the evidence above has been blurred or degraded to save space. Per-image sizes and the reason each
is included are recorded in
[`docs/screenshots/submission/INDEX.md`](docs/screenshots/submission/INDEX.md).

One capture that exists in the development repository is **not** here: `copilot-390-en-mock-answer.png`
is a _simulated_ generated answer, labelled "AI-generated" inside the image, and no model ran when it
was made. It is deliberately excluded from this submission so that nothing in it can be read as real
model output.

---

## 5. How it works

The contract is one sentence: **deterministic code decides; a model may only explain.**

```
User interaction
   └─ client component (features/*)
        └─ POST /api/<route>  { inputs }
             ├─ 1. rate limit
             ├─ 2. Zod parse the request            → 400 INVALID_INPUT
             ├─ 3. recompute facts server-side      (never trust client-supplied facts)
             ├─ 4. domain/* pure rules              → values + evidence
             └─ 5. evidence bundle + provenance
```

1. **Interaction.** Server components render each screen; client components own local state, form
   input and the browser-local household profile.
2. **Validation.** Every request body, fixture and AI answer is parsed with Zod. A failed parse
   returns a typed error, never a partial render.
3. **Deterministic domain engines.** `src/domain/` holds pure functions — band mapping, forecast
   anchors, plan priority, purifier CADR/ACH sizing, journey comparison, briefing assembly. They
   have no DOM and no I/O, which is why they can be unit-tested directly.
4. **Evidence and provenance.** No value is rendered as a bare number. Every displayed value is an
   `EvidenceValue` carrying source id, source label, observed time, retrieval time, resolution,
   averaging interval, confidence, `dataKind` (`measured` / `modelled` / `estimated`), `isDemo` and
   its limitations. When a value does not exist, the surface renders `Not available` **with the
   reason** (`not_provided`, `no_verified_factor`, `insufficient_input`, `source_unavailable`).
5. **Recommendation generation.** Rules select and order actions from cited libraries, weighted by
   the household answers. Priority is explicit, so a reader can see why one action comes first.
6. **AI explanation boundary.** Where narration is requested, the server builds an allowlisted facts
   bundle, assigns stable evidence ids, calls the provider, then validates the answer against a
   schema, an **evidence-id guard** (every cited id must exist in the bundle), a **numeric guard**
   (every numeric token must match a bundle value) and a unit check. Any failure produces the
   fallback instead of the model text.
7. **Safe fallback.** In this build the provider client is never constructed, so step 6 short-circuits
   to the labelled deterministic fallback. The fallback is visually and textually distinct from a
   generated answer.

**Separation of the three impacts.** Journeys never sums exposure, emissions and cost into a score.
Exposure is an ordinal opportunity band with minutes; emissions is a qualitative class because no
verified India-specific factor exists; cost uses only numbers the household supplied. The What-if
card compares a second same-distance option and refuses to draw a universal verdict when the
dimensions disagree.

**Freshness.** Fixtures carry an observation time; the UI distinguishes fresh, stale and expired
states, and a stale value keeps its original timestamp rather than being relabelled as current.

---

## 6. AI architecture and GenAI transparency

This section describes the runtime as it actually is, not as it is designed to become.

| Fact                       | Verified state in this submission build                                                                |
| -------------------------- | ------------------------------------------------------------------------------------------------------ |
| AI feature flag            | `AI_ENABLED` — **unset by default**, so the shipped default makes no call                              |
| Activation                 | `AI_ENABLED=true` + `GEMINI_API_KEY` + `GEMINI_MODEL` in the deployment env; no key is ever in Git     |
| Target model               | `gemini-3.5-flash-lite` (stable id), validated at boot against `MODEL_ALLOWLIST`                       |
| Model substitution         | **Never.** The configured id is passed to the SDK verbatim; an id outside the allowlist fails at boot  |
| Gemini SDK                 | `@google/genai` 3.6.1, imported only by `src/services/ai/client.ts` (server-only)                      |
| AI route behaviour         | With AI off: HTTP 200, `AI_DISABLED`, deterministic fallback. With AI on: validated answer + evidence  |
| Readiness endpoint         | `/api/health/ready` reports `ai.configured`, the active model id, the provider mode and its data kind  |
| AI-facing product surfaces | Daily Briefing, Copilot, Indoor Coach and What-if render a model answer **or** the labelled fallback   |
| Fallback                   | Deterministic, always available, visibly different from a model answer, and used on every failure path |
| AI answer quality          | **Not measured** — no evaluation corpus of real model runs has been captured                           |

**SDK present ≠ model invoked.** The dependency, contracts, guards, prompts and fallback are built and
covered by tests; whether a deployment calls the model is decided by its environment and stated by
`/api/health/ready`. Nothing in this repository is evidence of inference on its own, and the offline
transport test is explicitly **not** a live Google call.

### Development tool vs application service

These are different things and are kept separate on purpose:

- **Development tool — Google Antigravity.** Used by the author during development, as stated by the
  author. The repository contains no Antigravity artefact, configuration or generated file, so this
  claim is not independently verifiable from the code.
- **Application AI service — Gemini.** A server-only adapter with prompt files, schemas, guards and a
  deterministic fallback. Live inference happens only in a deployment that carries a key; the model
  is never asked for a number, only for narration over numbers the app already computed.

### The generation pipeline, as built

If and when the feature is authorised, a request passes: rate limit and daily cap → Zod request
parse → server-checked consent → server-side fact recomputation from a `factsId` → allowlisted
context bundle with stable evidence ids → cache lookup → prompt assembly (`src/prompts/v2/`) →
provider call with a JSON response schema, low temperature, timeout and one retry on 429/503 → Zod
validation → evidence guard → numeric guard → (What-if only) dimension and verdict gates →
telemetry and render.

**Trust surfaces in the UI:** an `AiBadge` on every generated block ("AI-generated" + model name), an
`EvidenceBar`/`EvidenceChips` trace for every claim, a `FallbackAnswer` component that is visibly and
textually different, a `ScopeChip` showing what context the assistant can see, a `RefusalCard` that
looks like a careful answer rather than an error, and `/methodology`, which documents the whole
model. No AI text is ever rendered without either the badge or the fallback marker.

Full design, failure matrix and prompt versions: [`docs/AI_ARCHITECTURE.md`](docs/AI_ARCHITECTURE.md).

---

## 7. Data sources and assumptions

| Topic                     | What is true in this build                                                                                                                                                                                                                                                         |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Air-quality values**    | Live **Open-Meteo model** values for one coarse Mumbai grid cell (`19.0760, 72.8777`, `Asia/Kolkata`), validated on arrival and labelled model-based. The synthetic fixture in `data/fixtures/mumbai-synthetic.json` remains as the explicit demo fallback                         |
| **Live integration**      | **Open-Meteo Air Quality API** only, server-side, no key, no account: `current` PM2.5, PM10, CO, NO₂, SO₂, O₃, `us_aqi`, `european_aqi` plus an hourly PM2.5/PM10/indices forecast. Responses are cached server-side for 30 minutes and every failure degrades to badged demo data |
| **Classification**        | CPCB PM2.5 **concentration** categories (Good 0–30, Satisfactory 31–60, Moderate 61–90, Poor 91–120, Very Poor 121–250, Severe >250 µg/m³), retrieved 2026-11-24                                                                                                                   |
| **Threshold application** | The CPCB 24-hour reference is applied **indicatively** to three-hourly forecast points. These values are **not official CPCB AQI readings**                                                                                                                                        |
| **Spatial resolution**    | One coarse regional model grid cell for Mumbai. No ward, street, block or building claim is made anywhere                                                                                                                                                                          |
| **Emissions**             | **No verified India-specific emissions factor is available**, so emissions are a qualitative class and no kg figure is invented                                                                                                                                                    |
| **Cost**                  | Only from numbers the household supplies. No default fare table, no assumed income                                                                                                                                                                                                 |
| **Indoor values**         | Derived from room inputs the user types (session only) and always labelled "guidance, not a measurement"                                                                                                                                                                           |
| **Storage**               | No database, no accounts, no analytics. Household answers live in `localStorage` under `bw.v1.*` and never leave the browser unless both AI preferences are on                                                                                                                     |
| **Labelling**             | A "Sample data" badge appears on screen, and the sample is explained on `/methodology` and carried into copy/share text                                                                                                                                                            |

Citations, retrieval dates and attribution requirements are recorded in
[`docs/DATA_SOURCES_AND_LICENSING.md`](docs/DATA_SOURCES_AND_LICENSING.md).

---

## 8. Architecture and technology stack

A **modular monolith**: one Next.js application, one deploy unit, strict internal boundaries, and one
visual system.

```mermaid
flowchart TB
    subgraph Browser
        UI["Product surfaces<br/>Today · Indoors · Journeys · Community · Copilot · Settings"]
        LS["localStorage bw.v1.*<br/>consent · household · plan checks"]
    end

    subgraph Next["Next.js 16 — single deploy unit"]
        Pages["Server components<br/>app/(app), app/copilot, app/onboarding"]
        API["Route handlers<br/>9 routes under app/api"]
        Services["services/*<br/>orchestration + provider adapters"]
        Domain["domain/*<br/>pure rules — owns every number"]
        Contracts["contracts/*<br/>Zod schemas + JSON-Schema mirrors"]
    end

    Fixtures[("data/fixtures<br/>synthetic Mumbai demo")]

    AI["AI route handlers<br/>briefing · copilot · indoor-coach · what-if"]
    Gate{"AI_ENABLED=false<br/>or narrator not configured?"}
    Fallback["Deterministic fallback<br/>labelled 'not AI'"]
    Provider["Gemini via @google/genai<br/>client never constructed"]

    UI --> Pages
    UI --> LS
    UI --> API
    Pages --> Services
    API --> Services
    Services --> Domain
    Services --> Contracts
    Services --> Fixtures
    API --> AI
    AI --> Gate
    Gate -- "yes (this build)" --> Fallback
    Gate -- "no (not this build)" --> Provider
```

```
app/(app)/…            server pages: Today, Indoors, Journeys, Community, Settings, Methodology
app/copilot/…          the Copilot screen
app/onboarding/…       the six-step onboarding flow
app/api/…              9 route handlers (air quality, journey, community, health ×2, AI ×4)

src/domain/            pure functions that own every number — no DOM, no I/O
src/contracts/         Zod schemas + hand-written JSON-Schema mirrors for every AI answer
src/services/          server data (fixtures, provider adapters) and the AI pipeline
src/prompts/v2/        version-pinned prompt files (system + four workflows)
src/features/…         client components, one folder per product surface
src/components/…       design system (shadcn/ui on Base UI), shell and illustrations
data/                  synthetic fixtures and the cited action libraries
messages/{en,hi}.json  English and Hindi message catalogues
```

| Layer             | Choice                                                                                                         |
| ----------------- | -------------------------------------------------------------------------------------------------------------- |
| Framework         | Next.js 16.4.6 (App Router, server components)                                                                 |
| Language          | TypeScript 5.9.3, strict, with `exactOptionalPropertyTypes`                                                    |
| UI                | React 19.3.1, Tailwind CSS v4, shadcn/ui primitives on **Base UI** (not Radix)                                 |
| Icons / motion    | `lucide-react`; CSS motion tokens with a reduced-motion fallback                                               |
| Validation        | Zod 4.6.7 at every boundary — requests, fixtures, AI answers                                                   |
| Data              | Open-Meteo model API (server-side, cached 30 min); synthetic fixture as the demo fallback; no database, no ORM |
| Storage           | `localStorage` under `bw.v1.*`; no accounts                                                                    |
| AI (never called) | `@google/genai` 3.6.1 behind a server-only client that refuses to build while AI is disabled                   |
| Tests             | Vitest 5.1.1 (unit + integration), Playwright 1.65.1 (five viewport projects), axe-core                        |
| Quality           | ESLint 10.15.0, Prettier 3.10.1, `tsc --noEmit`                                                                |

**Twelve runtime dependencies in total.** No charting library, no animation library, no state
library, no ORM.

Architecture detail, folder-by-folder contracts and the evidence model:
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). Decisions and their rejected alternatives:
[`docs/ARCHITECTURE_DECISIONS.md`](docs/ARCHITECTURE_DECISIONS.md).

---

## 9. Installation and local development

### Prerequisites

- **Node.js 22 or newer** (`engines.node` is `>=22`; verified on Node 24.15.0)
- npm (ships with Node)

### Run it

```bash
git clone https://github.com/sunnykanojia0207/breathewise-ai-promptwars-submission.git
cd breathewise-ai-promptwars-submission
npm ci
npx next dev --port 3201
```

Open <http://localhost:3201>. `npm run dev` also works; this project's QA runs on port 3201, and the
Playwright suite expects that port.

### Environment

**No environment variables are required to run the app.** With AI unset, every AI route answers with
the deterministic fallback and no provider client is constructed.

To enable Gemini narration, set three variables in the deployment (never in Git):

| Variable         | Value                   | Notes                                                    |
| ---------------- | ----------------------- | -------------------------------------------------------- |
| `AI_ENABLED`     | `true`                  | Without a key the app stays up and reports AI disabled   |
| `GEMINI_API_KEY` | your key                | Server-only; never `NEXT_PUBLIC_*`, never in a response  |
| `GEMINI_MODEL`   | `gemini-3.5-flash-lite` | Must be on `MODEL_ALLOWLIST`; never silently substituted |

[`.env.example`](.env.example) documents the full set with an intentionally empty `GEMINI_API_KEY`.
`/api/health/ready` is the source of truth for whether a running deployment has AI configured.

### Routes to open

| Route          | Screen              |
| -------------- | ------------------- |
| `/`            | Today               |
| `/indoors`     | Indoor Air Guardian |
| `/journeys`    | Journeys            |
| `/community`   | Community           |
| `/copilot`     | Copilot             |
| `/settings`    | Settings            |
| `/methodology` | Methodology & Trust |
| `/onboarding`  | Onboarding          |

### A five-minute evaluation path

1. Open `/` — read the sample-data badge, the freshness line and the evidence panel before the number.
2. Open `/onboarding`, answer or skip, then return to `/` and watch the plan reorder.
3. Open `/journeys`, compare two modes, and confirm exposure, emissions and cost are reported separately.
4. Open `/copilot`, ask a question, and note the fallback label and the evidence chips.
5. Open `/methodology` — every constant and limitation used above is listed there with its date.

---

## 10. Testing and quality assurance

Two different things are reported below and they are not interchangeable: what the **Phase 3.10
report measured**, and what was **re-run from this submission repository**. Nothing is claimed to
have passed that was not run.

### Re-run from this submission repository

| Gate               | Command                  | Result                                                                                                                          |
| ------------------ | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| TypeScript         | `npm run typecheck`      | **Pass**, no errors                                                                                                             |
| ESLint             | `npm run lint`           | **Pass**, no errors                                                                                                             |
| Prettier           | `npm run format:check`   | **Pass**                                                                                                                        |
| Honesty gate       | `npm run verify:honesty` | **Pass** — 101 files scanned for untraceable rendered numbers                                                                   |
| Bundle scan        | `npm run verify:bundle`  | **Pass** — 33 files, 1,541 kB, no provider SDK or key pattern in client output                                                  |
| Unit + integration | `npm run test`           | **969 of 969 pass**, 66 files, 0 failed                                                                                         |
| Coverage           | `npm run test:coverage`  | **95.62 % lines / 88.83 % branches / 95.37 % functions / 97.17 % statements** (thresholds 85/75/80/85)                          |
| Production build   | `npm run build`          | **Pass** — 17 product/API routes built, plus `/_not-found`                                                                      |
| AI routes (manual) | `POST /api/ai/*`         | **4 of 4** return HTTP 200 with `AI_DISABLED` and `generated:false`, `fallbackUsed:true`                                        |
| Pages (manual)     | 8 routes on `next start` | **8 of 8** return HTTP 200 (`/`, `/indoors`, `/journeys`, `/community`, `/copilot`, `/settings`, `/methodology`, `/onboarding`) |

### Measured in the Phase 3.10 report — **not re-run in this pass**

| Gate             | Documented result                                                                             |
| ---------------- | --------------------------------------------------------------------------------------------- |
| E2E (Playwright) | **1,248 passed / 0 failed / 227 skipped** across five viewport projects; skips are deliberate |
| Security headers | Verified in dev and production with zero CSP violations                                       |
| Accessibility    | axe-core assertions inside the E2E suite, across the same five viewport projects              |
| Privacy          | A dedicated privacy E2E spec covering consent boundaries and request payloads                 |

### Not measured

| Dimension                       | Status                                                                                                                                                                                  |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **AI answer quality**           | **Not measured.** `npm run verify:eval` runs a 107-case **structural** harness over synthetic outputs and prints `QUALITY GATES: NOT MEASURED (synthetic outputs)`. No model was called |
| **Manual screen-reader (NVDA)** | **Not performed.** [`docs/A11Y_MANUAL_NOTES.md`](docs/A11Y_MANUAL_NOTES.md) holds the script and an explicitly unfilled recording table                                                 |
| **INP (field metric)**          | **Not measured.** LCP/CLS were measured in a lab on an emulated mid-range device; INP is a field metric                                                                                 |
| **Non-Chromium browsers**       | **Not exercised.** Only Chromium is installed on the verification machine; the CSS uses no engine-specific feature                                                                      |

### Commands

```bash
npm run verify            # lint → format → types → honesty → tests → coverage → build → bundle → eval
npm run test              # Vitest unit + integration
npm run test:coverage     # with the 85/75/80/85 thresholds
npx playwright install    # first time only — Playwright needs its browser binaries
npm run test:e2e          # Playwright, five viewports (needs the dev server on port 3201)
npm run test:e2e:serial   # the same suite with --workers=1, which is how the phase report ran it
npm run verify:honesty    # scans rendered JSX, copy and data for untraceable numbers
npm run verify:bundle     # scans .next/static for provider SDKs and key patterns
npm run verify:eval       # the synthetic structural harness
```

Full suite design, fixtures and the phase evidence log: [`docs/TESTING.md`](docs/TESTING.md) and
[`docs/PHASE_3_10_REPORT.md`](docs/PHASE_3_10_REPORT.md).

---

## 11. Security and privacy

**No credentials in source.** The only tracked environment file is `.env.example`, and its
`GEMINI_API_KEY` is empty. A pattern-based scan of the working tree and both published commits found
no Google, OpenAI, GitHub, AWS or Slack tokens, no private-key blocks, no credentialed database URLs,
no bearer tokens and no npm auth tokens. `.gitignore` excludes `.env`, `.env.local`, build output,
caches and test artefacts.

**No server-side household profile.** There is no database, no ORM, no account system and no
analytics. Household answers are stored in `localStorage` under `bw.v1.*` and can be cleared by the
user. No name, age, address or diagnosis field exists in the household schema at all.

**Explicit consent boundaries.** Two independent preferences gate AI features. Household answers
enter a request only when both are on, and the server re-checks consent from the request rather than
trusting the UI. Nothing from an AI request is persisted. Refusals are rendered as answers, not as
errors.

**AI disabled by default.** In this build no provider client is constructed, no key is read, and no
model request leaves the server. `/api/health/ready` reports `ai.configured: false`.

**Input validation and deterministic fallback.** Zod parses every request, fixture and AI answer.
The AI path additionally enforces an evidence-id guard, a numeric guard and a unit check before
anything is rendered, and falls back rather than displaying unverifiable text.

**Limits of this verification.** The pre-publication secret scan was pattern-based; no dedicated
secret scanner or SAST tool was installed. There has been **no third-party penetration test and no
formal security audit**. Dependency advisory triage was not part of this pass. Security headers are
configured and were checked in the Phase 3.10 build, but the checks were not re-run here.

Design, threat notes and the verification checklist: [`docs/SECURITY.md`](docs/SECURITY.md).

---

## 12. Known limitations and roadmap

### Open risks carried in this build

| ID       | What                                                                                                                    | Status                                                                                                                                                                                                                                           |
| -------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **R-2**  | Live air-quality data — Open-Meteo commercial/promotional licensing                                                     | **Owner-approved for this build.** Live Open-Meteo model integration shipped with attribution and terms links. Provider accuracy against any station is **not measured**, and no commercial-use clearance is claimed beyond the free API's terms |
| **R-63** | Automatic AI upgrade on visit for the Daily Briefing                                                                    | **Unresolved.** The briefing requests only when narration consent is on and a narrator is configured; in this build nothing is configured, so nothing is requested                                                                               |
| **R-37** | Implied ranking in a What-if answer — the single-"better" verdict gate is a keyword heuristic, not a semantic validator | **Open.** Bounded by a forbidden-word scan in E2E and by the deterministic fallback, but a subtly ranked sentence without a listed word could still pass                                                                                         |
| **R-52** | Page overflow below ~310 px                                                                                             | **Deferred.** 360 px is the narrowest supported width                                                                                                                                                                                            |
| **R-6**  | ESLint 10.15.0 sits outside the peer range (`^9`) of the plugins bundled with `eslint-config-next 16.4.6`               | **Accepted.** Rules were proven to fire with a probe import; revisit when the peer range widens                                                                                                                                                  |

### Not built, on purpose

- **No second data provider, no station network.** Open-Meteo is the only live source; no monitoring-station feed is integrated, so no station reading is shown or implied.
- **No model activation.** No key, no provider request, no spend, no captured model output.
- **No accounts, database or sync.** The product is a single-browser experience by design.
- **No business features, no charts library, no analytics.**

### Roadmap, in dependency order

1. Measure Open-Meteo accuracy against a CPCB station (R-2 residual) and record the result before making any accuracy claim.
2. Authorise AI activation, run the evaluation suite against real model output, and publish measured quality gates.
3. Close R-37 by replacing the What-if keyword verdict gate with a semantic check.
4. Resolve R-52 for sub-310 px viewports.
5. Complete the NVDA manual pass and record it in `docs/A11Y_MANUAL_NOTES.md`.
6. Add Firefox and WebKit to the E2E matrix.

---

## 13. Challenge submission information

| Item                              | Value                                                                                   |
| --------------------------------- | --------------------------------------------------------------------------------------- |
| **Challenge**                     | PromptWars Virtual — Main Challenge 06: Urban Air Quality Assistant                     |
| **Project**                       | BreatheWise AI 2.0                                                                      |
| **Vertical / chosen approach**    | Household clean-air companion — deterministic decision engine with a narration boundary |
| **GitHub repository**             | <https://github.com/sunnykanojia0207/breathewise-ai-promptwars-submission>              |
| **Repository visibility**         | **Public**                                                                              |
| **Default branch**                | `master`                                                                                |
| **Google Antigravity**            | Used during development (author-stated; no artefact in the repository)                  |
| **Deployment URL**                | **Pending** — no deployment exists for this submission                                  |
| **Demo video**                    | **Pending** — no video has been published                                               |
| **LinkedIn build-in-public post** | **Pending** — not yet published                                                         |

No deployment, video or social URL is claimed here. They will be added only when a real, working URL
exists.

---

## 14. Documentation map

| Document                                                                       | What it holds                                                    |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| [`AGENTS.md`](AGENTS.md)                                                       | The project contract and non-negotiable product rules            |
| [`DESIGN.md`](DESIGN.md)                                                       | The single visual direction and design tokens                    |
| [`docs/PROJECT_BRIEF.md`](docs/PROJECT_BRIEF.md)                               | Problem, users, scope and success criteria                       |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)                                 | Style, topology, folder contracts, evidence model, caching       |
| [`docs/ARCHITECTURE_DECISIONS.md`](docs/ARCHITECTURE_DECISIONS.md)             | ADR-001 … ADR-038 with rejected alternatives                     |
| [`docs/AI_ARCHITECTURE.md`](docs/AI_ARCHITECTURE.md)                           | AI contract, pipeline, failure matrix, trust surfaces            |
| [`docs/AI_EVALUATION.md`](docs/AI_EVALUATION.md)                               | Evaluation plan and its current unmeasured status                |
| [`docs/API.md`](docs/API.md)                                                   | The nine route handlers, request and response shapes             |
| [`docs/DATABASE.md`](docs/DATABASE.md)                                         | Why there is no database, and the browser-local storage contract |
| [`docs/SECURITY.md`](docs/SECURITY.md)                                         | Threat notes, privacy design, verification checklist             |
| [`docs/DATA_SOURCES_AND_LICENSING.md`](docs/DATA_SOURCES_AND_LICENSING.md)     | Fixtures, CPCB thresholds, attributions, licensing status        |
| [`docs/TESTING.md`](docs/TESTING.md)                                           | Test architecture, fixtures and coverage policy                  |
| [`docs/PHASE_3_10_REPORT.md`](docs/PHASE_3_10_REPORT.md)                       | The measured readiness baseline                                  |
| [`docs/CHALLENGE_ALIGNMENT.md`](docs/CHALLENGE_ALIGNMENT.md)                   | Requirement traceability R1–R7 and the judged demo script        |
| [`docs/UX_FLOWS.md`](docs/UX_FLOWS.md)                                         | User flows and onboarding questions                              |
| [`docs/INFORMATION_ARCHITECTURE.md`](docs/INFORMATION_ARCHITECTURE.md)         | Navigation and content structure                                 |
| [`docs/PROGRESS.md`](docs/PROGRESS.md)                                         | Session log, phase gates and the risk register                   |
| [`docs/screenshots/submission/INDEX.md`](docs/screenshots/submission/INDEX.md) | Screenshot inventory for this submission repository              |

---

## 15. Licence and acknowledgements

### Licence

**No licence is specified for this repository.** Nothing in it may be treated as MIT, Apache, GPL or
any other licensed grant. All rights are reserved by the author unless a licence is added later.

### Attributions

The following sources are used as reference constants, data shapes or guidance, and are cited in
[`docs/DATA_SOURCES_AND_LICENSING.md`](docs/DATA_SOURCES_AND_LICENSING.md) and in the product's own
attribution blocks:

- **Open-Meteo** — the live air-quality model this build requests (attribution:
  <https://open-meteo.com/>, terms: <https://open-meteo.com/en/terms>).
- **Open-Meteo / Copernicus Atmosphere Monitoring Service** — the regional forecast data shape the
  synthetic fallback fixture imitates.
- **Central Pollution Control Board (CPCB), India** — PM2.5 concentration category thresholds, from
  _About AQI_, retrieved 2026-11-24.
- **World Health Organization** — air-quality reference values used for context.
- **US Environmental Protection Agency (EPA)** — indoor air guidance that informs the action library.

### Licensing of provider data

**Open-Meteo.** Open-Meteo's free API is available for **non-commercial** use with attribution under
**CC BY 4.0**. This submission is a non-commercial showcase. Commercial use requires separate licensing
review or an appropriate commercial plan. Terms:
<https://open-meteo.com/en/terms> · Attribution: <https://open-meteo.com/>.

The application displays "Air-quality data by Open-Meteo" with a link to those terms beside the provider
values on Today and in the `/methodology` section, which is the attribution the licence requires. No
commercial-use clearance is claimed, no paid plan is in place, and no credential for any provider exists
in this repository.

**CPCB thresholds.** The PM2.5 concentration categories are the published CPCB breakpoints
(<https://airquality.cpcb.gov.in/ccr_docs/About_AQI.pdf>), used as reference constants for an indicative
band. They are not an official CPCB AQI value and not a monitoring-station measurement.

Third-party component licences are those of their respective packages (`next`, `react`, `zod`,
`@base-ui/react`, `lucide-react`, `tailwindcss`, `sonner`, `geist`, `clsx`,
`class-variance-authority`, `tailwind-merge`) and are governed by each package's own licence.
