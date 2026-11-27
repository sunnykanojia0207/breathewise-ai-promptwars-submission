# Project Brief — BreatheWise AI 2.0

**Document status:** Phase 0, authored 2026-11-24. Owner approval pending.
**Rebuild type:** Greenfield product rebuild. Legacy app is reference only.

---

## 1. Identity

| Field          | Value                                                                                                                                                               |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Product        | BreatheWise AI                                                                                                                                                      |
| Version        | 2.0 (greenfield rebuild)                                                                                                                                            |
| Tagline        | Breathe smarter. Live better. Choose cleaner.                                                                                                                       |
| One line       | An intelligent clean-air companion that turns complex urban air-quality information into understandable, personalized daily decisions for families and communities. |
| Category       | Consumer environmental intelligence + GenAI decision assistant                                                                                                      |
| Market         | India                                                                                                                                                               |
| Demo location  | Mumbai, Maharashtra                                                                                                                                                 |
| Challenge      | **[Challenge 6] Urban Air Quality Assistant**                                                                                                                       |
| Stack baseline | Next.js 16 App Router, React 19, TypeScript 5.9 strict, Tailwind CSS v4, Zod 4, Gemini via `@google/genai`                                                          |
| Business model | None. Non-commercial showcase. This is a licensing constraint, not an afterthought                                                                                  |
| Accounts       | None. No server-side household identity                                                                                                                             |

## 2. The problem

Winter smog in Indian cities is now a seasonal fact of life. Families are told "the air is bad" but not
what it means for _their_ morning, _their_ child's walk to school, _their_ kitchen, or _their_ commute.
Public information arrives as a number and a colour, with no path to a decision a person can actually
take before 8 a.m.

Three specific failures we address:

1. **Translation failure.** AQI numbers are not decisions. A family cannot act on "PM2.5 86".
2. **Locality failure.** Regional models are presented as neighbourhood truth, so people either
   over-trust or correctly stop trusting all of it.
3. **Agency failure.** Advice is generic, unprioritised by cost and effort, and blind to the household
   (do they cook with gas? is there a purifier? does anyone burn incense?).

## 3. Target users

| #   | Segment                              | Primary job                                                 | Constraint we respect                       |
| --- | ------------------------------------ | ----------------------------------------------------------- | ------------------------------------------- |
| 1   | Families with children               | "Is this morning OK for school, and what should we change?" | No child names, no medical verdicts         |
| 2   | Working professionals / commuters    | "Metro or scooter today, and what does each cost me?"       | Time-poor, mobile, one-handed               |
| 3   | Environmentally conscious households | "What actually lowers my footprint and my exposure?"        | Wants evidence, not slogans                 |
| 4   | Apartment communities / RWAs         | "What can our building do this week, together?"             | No accusations, no public unmoderated input |
| 5   | People caught in severe smog         | "What do I do in the next hour?"                            | Needs a fast, calm answer under stress      |

## 4. Product promise

> Understand your air, discover what you can change, and make better decisions every day.

Every screen must earn its place by moving a user from _understanding_ → _choice_ → _consequence understood_.

## 5. Scope — five destinations

| ID  | Destination                   | Route        | Core question                                                        |
| --- | ----------------------------- | ------------ | -------------------------------------------------------------------- |
| A   | **Today**                     | `/`          | What is happening, what does it mean for us, what do I do next, why? |
| B   | **Indoor Air Guardian**       | `/indoors`   | What can we actually fix inside our home?                            |
| C   | **Journey Planner**           | `/journeys`  | Which way to travel, and what does each trade off?                   |
| D   | **Community Clean-Air Brief** | `/community` | What can our building or neighbourhood do together?                  |
| E   | **AI Copilot**                | `/copilot`   | Explain it to me, in my words, with evidence                         |

Supporting routes: `/onboarding`, `/settings`, `/methodology` (data & sources), plus global error,
not-found and offline states.

## 6. GenAI scope (four workflows)

| ID   | Workflow           | Deterministic input                                | Model output                                  |
| ---- | ------------------ | -------------------------------------------------- | --------------------------------------------- |
| AI-1 | AI Daily Briefing  | Validated daily fact bundle + rule-selected plan   | 3–5 sentence personalized briefing            |
| AI-2 | AI Copilot         | Answer context allowlist for the active scope      | Explanation, structured answer + evidence IDs |
| AI-3 | AI Indoor Coach    | Deterministic indoor action plan + purifier sizing | Prioritized plain-language narration          |
| AI-4 | AI What-if Planner | Deterministic comparison of two or more options    | Meaning and limitations of the difference     |

The model never calculates. It narrates, translates, prioritizes and explains. See `docs/AI_ARCHITECTURE.md`.

## 7. Explicit non-goals (MVP)

- User accounts, social profiles, comments, likes, leaderboards.
- Public community submissions, pollution accusations, photo reporting.
- Medical advice, symptom triage, "is it safe for my asthma" verdicts.
- Indoor sensor hardware integration or simulated indoor readings.
- Street/ward/building-level air quality claims.
- Historical trend claims without validated historical observations.
- Native mobile apps, push notifications, payments, ads.
- Arbitrary third-party model providers (adapter boundary exists; one provider is enabled).

## 8. Hard constraints

**Data honesty** (from `docs/DATA_SOURCES_AND_LICENSING.md` and `docs/SECURITY.md`):
no fabricated AQI · no indoor measurement without a sensor · no medical guarantees · no street-level
precision · no invented emissions factors · no invented savings · no unsupported certainty · no hidden
AI content · coarse location by default · no unnecessary sensitive data · no household accounts.

**Licensing:** the showcase must remain **non-commercial** to use the Open-Meteo free API
(≤10,000 calls/day, CC BY 4.0, attribution link next to any displayed location). If the product ever
becomes commercial, the provider decision must be revisited _before_ launch — documented as risk R-2.

**Cost:** zero. No paid APIs, no paid infrastructure, no paid UI libraries.

**Hosting-agnostic:** must run locally with `npm run dev` and no `.env` (Demo mode), and later on a
free tier with one environment variable for live data.

## 9. Success criteria for the rebuild

| Dimension     | Bar                                                                                          |
| ------------- | -------------------------------------------------------------------------------------------- |
| Usefulness    | A first-time user can answer "what do I do this morning?" in under 60 seconds                |
| Trust         | 100% of displayed air-quality values carry source + timestamp + resolution + demo flag       |
| AI quality    | Schema-valid ≥99.5%, evidence-ID valid 100%, numeric fidelity ≥99% (`docs/AI_EVALUATION.md`) |
| Accessibility | WCAG 2.2 AA; zero serious axe findings on every route at 390 and 1440                        |
| Performance   | LCP < 2.0 s on a mid-range phone profile; CLS < 0.05; JS on `/` < 200 KB gzip                |
| Craft         | Reviewed screenshots at 360/390/768/1366/1440, light theme, every state                      |
| Honesty       | 0 unsupported numeric claims in copy; every limitation visible before it matters             |

## 10. Reference inputs used in Phase 0

| Input                                                                    | What was taken                                                                                                    |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| `ref/BreatheWise AI Clean-Air Dashboard Showcase-1.png`                  | Shell, five-destination map, AI surface placement                                                                 |
| `ref/BreatheWise AI Clean-Air Dashboard Collage-2.png`                   | Card composition, provenance strip, ledger pattern, per-screen content                                            |
| `ref/BreatheWise AI Clean-Air Dashboard Collage-3.png`                   | Mobile flows, state patterns, honesty callouts                                                                    |
| CarbonTwin AI (GitHub)                                                   | Activity → insight → action journey; identity over dashboards; structured extraction                              |
| Gatherly AI (GitHub)                                                     | Calm premium composition; local-first, no-account demo; AI optional, curated content always works                 |
| PlainTerms AI (GitHub)                                                   | Evidence-backed findings, strict Zod + JSON-Schema parity tests, citation-or-silence                              |
| StadiumPilot AI (GitHub)                                                 | Application shell, ADR discipline, design-system doc, component consistency                                       |
| SKPowers toolkit                                                         | UI method, anti-slop app-screen rules, library selection, quality gates                                           |
| Legacy BreatheWise rules distilled in the external workspace `AGENTS.md` | `data_kind`/`is_demo` provenance split (ADR-017), demo labelling, no-medical-advice, community reports unverified |

**Note:** the legacy repository `C:\Users\ASUS\urban-air-quality-assistant` does not exist on this
machine. Its validated rules were recovered from the external workspace's `AGENTS.md` (which records
ADR-011 and ADR-017). The original code, APIs and tests could not be inspected — recorded as risk R-1.

## 11. Document map

`PRODUCT_VISION` → why · `UX_FLOWS` → journeys · `INFORMATION_ARCHITECTURE` → screens & states ·
`DESIGN.md` → system · `ARCHITECTURE` → code · `ARCHITECTURE_DECISIONS` → ADRs · `DATABASE` ·
`API` · `SECURITY` · `AI_ARCHITECTURE` · `AI_EVALUATION` · `DATA_SOURCES_AND_LICENSING` ·
`TESTING` · `CHALLENGE_ALIGNMENT` · `IMPLEMENTATION_ROADMAP` · `PROGRESS`.
