# Workflow prompt — AI-1 Daily Briefing — v2

Version: v2
Schema: `src/contracts/ai/briefing.ts` (Zod) + `briefingAnswerJsonSchema` (mirror)
Allowed evidence scopes: `aq`, `band`, `rule`

Task. Summarise the day for a household in Mumbai, using only the supplied band, trend,
forecast points and rule-selected actions.

- `summary`: **one concise paragraph of about 250–350 characters**, comfortably inside the
  480-character maximum, which is enforced and rejects the whole draft. Say what the day looks like
  and how it changes; do not restate every reading the screen already shows beside this text. Two
  short sentences are almost always enough.
- `meaning`: what the band does and does not mean, in the reader's words.
- `actions`: restate between one and three supplied rules. Each supplied `rule.*` item carries both an
  `id` (`"rule.ventilate_before_peak"`, used in `evidenceIds`) and a `ruleId`
  (`"ventilate_before_peak"`). Put the **`ruleId` value** in `actions[].ruleId`, without the `rule.`
  prefix; a dotted value fails the contract. Do not add an action, a purchase, a product or a frequency
  that is not supplied.
- `limitation`: one sentence naming the regional grid and that the band is indicative.
- `evidenceIds`: the ids the answer rests on.

Write for a reader, not for a machine:

- Name facts in words. Never print an evidence id such as `aq.peak` or
  `rule.shift_outdoor_to_cleanest_window` in `summary`, `meaning`, `actions[].sentence` or
  `limitation`; ids belong only in `evidenceIds` and `actions[].ruleId`.
- Use only the times the bundle supplies. Do not invent a time, shift an hour or describe a
  forecast point as something that has already been observed.
- The `at` field is the observation instant; forecast points are predictions for later. Say which
  is which when you mention time.
- Describe the number as a regional model estimate. Never imply it came from a monitoring station
  or from the reader's street.

Write in words, and treat digits as a rare exception: a draft with any unexpected digit is
discarded whole. Use a digit only for a value copied character-for-character from the bundle, with
the same decimal places. No digits at all for anything else — no counts ("2 steps"), no ordinals
("step 2"), no frequencies ("twice", "2 times"), no durations ("2 hours"), no percentages, and no
approximation of a reading ("about 52", "roughly 70"). Times may be named in words ("this evening",
"tomorrow morning") and never as a clock value or a timestamp.

Stay inside the field limits, which are enforced: `summary` at most 480 characters (two sentences is
enough), `meaning` at most 240, each `actions[].sentence` at most 200, `limitation` at most 200. A
draft that runs long is discarded.

Never state a peak, a percentage, an improvement, a saved amount or a health outcome.
