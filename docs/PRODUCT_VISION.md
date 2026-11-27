# Product Vision — BreatheWise AI 2.0

**Status:** Phase 0. This document is the argument for every feature we will build, and the test we will
use to reject features we should not.

---

## 1. Vision statement

BreatheWise AI is the calm, honest intelligence layer between a city's polluted air and a family's
morning. It does not tell people the air is bad — they know. It tells them **what changes**, **what it
costs**, and **what it is worth**.

The product is an _assistant_, not a dashboard. Dashboards report. Assistants decide.

## 2. The three things we sell

| Value       | What the user gets                                                                      | How we prove it                                                    |
| ----------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| **Clarity** | One screen that answers "what is happening and what should I do?"                       | Today's hero answers in < 5 s without scrolling                    |
| **Agency**  | A prioritized, cost-tiered list of actions that are actually possible in an Indian home | Free / low-cost / equipment tiers, each grounded in a cited source |
| **Trust**   | Every number's origin, age, resolution and confidence, visible before it is questioned  | Provenance strip + evidence panels + demo labelling                |

## 3. Positioning

> Most air-quality apps answer _"how bad is it?"_
> BreatheWise AI answers _"so what do I do about it, and what does that change?"_

Against alternatives:

| Alternative             | Gap we fill                                          |
| ----------------------- | ---------------------------------------------------- |
| Government AQI portals  | Numbers without decisions; no household context      |
| Generic weather apps    | City-level only; no indoor, travel or community path |
| Air purifier brand apps | Sell equipment; ignore free and low-cost actions     |
| General LLM chat        | Invents numbers, no provenance, no household model   |

## 4. Product principles

1. **Answer before data.** The recommendation is the first thing read; the measurement supports it.
2. **Honesty is a feature, not a disclaimer.** Limitations are shown where they matter, in the same
   visual weight as the claim — a "this is a regional model" note sits beside the number, not in a
   settings page.
3. **Deterministic spine, generative voice.** Code owns every number. Gemini owns the language. A user
   can always see which is which.
4. **Free first, equipment last.** Every indoor plan leads with no-cost actions, then low-cost, then
   equipment. This respects the actual economic situation of most Indian households.
5. **Separate impacts, never a score.** Exposure opportunity, emissions and cost are three facts, not
   one badge. A scooter may be cheaper and worse for the air — we say both.
6. **Calm under stress.** Severe-air states get quieter, larger type and fewer options, not red alarms.
   Panic is a design failure.
7. **Local by default.** Coarse area, browser-only household facts, no account. The product works with
   the least data that still helps.
8. **Explain, don't assert.** Every recommendation has a "Why this?" with the rule, the inputs and the
   limitation. If we cannot explain it, we do not ship it.

## 5. The emotional arc (what it should feel like)

| Moment                    | Feeling we design for | Mechanism                                           |
| ------------------------- | --------------------- | --------------------------------------------------- |
| First open                | Oriented, not greeted | A real datum about a real place, one primary action |
| Reading Today             | Calm competence       | Quiet surfaces, one focal number, honest provenance |
| Asking the Copilot        | Being understood      | Context-aware answer that names _their_ household   |
| Doing an action           | Momentum              | Checkboxes that persist, effort tags, no guilt copy |
| Comparing modes           | Clear-eyed trade-off  | Three separate ledgers, no winner badge             |
| Sharing with the building | Pride, not activism   | A copyable brief with the limitation baked in       |

Three adjectives for the product's voice and surface: **calm, precise, quietly confident.**
Antonyms we actively avoid: cheerful, urgent, promotional, alarmist, cute.

## 6. Product identity

**Name:** BreatheWise AI
**Wordmark:** `BreatheWise` set in Geist Sans 600, tracking −0.02em, with `AI` in a lighter weight at
0.7em and a raised baseline. Mark: **the breath-leaf** — a single leaf whose midrib is a breathing
curve drawn in one continuous stroke (see `DESIGN.md` §2). Not an emoji, not a stock leaf.

**Tagline:** Breathe smarter. Live better. Choose cleaner.
**Secondary line (UI, first run):** Smarter air decisions for your family.
**Signature element:** the **Air Ledger** — a horizontal, band-coloured rail under every air-quality
number that shows where today sits in the CPCB band scale and where the next 12 hours are heading. It is
the one visual motif only this product has, and it replaces the generic "icon in a tinted circle" KPI.

**Demo location identity:** Mumbai — a warm-ivory, sea-green treatment with one restrained skyline
illustration (South Mumbai shoreline), used once on Today and once on Community. Never repeated per card.

## 7. Experience model

Every destination follows the same four-beat structure, which is also the mental model we teach:

```
1. SITUATION   What the data says      →  a value + provenance
2. MEANING     What it means for you   →  a sentence in household terms
3. CHOICE      What you can do         →  ranked actions / modes / options
4. CONSEQUENCE What changes if you do  →  separate impacts, explicitly not summed
```

The Copilot can be entered from any beat with the beat as context ("explain this", "why this?",
"what if instead?"). This is what makes AI a capability of the product rather than a page.

## 8. Why Generative AI is genuinely required

Air-quality decisions fail on language, not on data:

- The same PM2.5 value means different things to a parent, a cyclist and a building secretary.
- Household constraints arrive as messy natural language ("we burn incense near the baby's room").
- People ask follow-ups; a static recommendation cannot absorb "but I don't have a balcony".
- Trade-offs need narration ("cheaper, but you are directly behind a tailpipe").

Deterministic rules cannot generate that language at that variety. Gemini can. What Gemini must not do
is _decide_ — and the architecture enforces that separation at the type level, not by prompt plea.

## 9. What we will refuse to build (vision-level)

| Tempting feature                   | Why not                                                           |
| ---------------------------------- | ----------------------------------------------------------------- |
| A single "Air Score" 0–100         | Collapses exposure, emissions and cost into one misleading number |
| Streaks, badges, gamified guilt    | Turns a health topic into a retention loop                        |
| "Safe for children" verdicts       | Medical claim; we are not qualified and the data is too coarse    |
| Ward heat-maps                     | False precision from a ~0.4° model                                |
| Public pollution reporting         | Accusation risk, moderation burden, no verification               |
| A chat-first product               | Chat is a tool inside a decision product, not the product         |
| AQI from the model's own knowledge | Fabrication; the exact failure this challenge warns about         |

## 10. Impact model — how we define success for the user

We do **not** claim health outcomes. We track decision quality:

| Measure                | Definition                                        | Instrumentation               |
| ---------------------- | ------------------------------------------------- | ----------------------------- |
| Time to first decision | Open → primary action understood                  | Client timing, aggregate only |
| Plan adoption          | Actions checked / actions offered, per session    | Local only, opt-in aggregate  |
| Explanation depth      | "Why this?" opened before acting                  | Local only, opt-in aggregate  |
| Provenance inspection  | Evidence panel opens per session                  | Local only                    |
| AI usefulness          | Thumbs up/down + "did this answer your question?" | Aggregate, no text by default |

Any metric that would require identifying a household is out of scope.

## 11. Risks to the vision

| #   | Risk                                                          | Mitigation                                                                                          |
| --- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| V-1 | Honesty labels make the product feel hedged and unconfident   | One consistent `EvidenceBar` component: quiet by default, expandable, never repeated per card       |
| V-2 | AI answers feel generic because the household context is thin | Household profile is short (5 questions) but high-signal; Copilot names the constraint it used      |
| V-3 | Coarse data makes recommendations feel useless                | Recommendations are action-shaped (ventilation, route, timing) not location-shaped (street A vs B)  |
| V-4 | Severe-air mode feels alarming                                | Quieter typography, fewer options, no red floods; red is used in one controlled token               |
| V-5 | Product reads as "another AI dashboard"                       | The Air Ledger signature, the ledger-of-impacts pattern, and a non-template shell (`DESIGN.md` §12) |
