# Workflow prompt — AI-1 Daily Briefing — v2

Version: v2
Schema: `src/contracts/ai/briefing.ts` (Zod) + `briefingAnswerJsonSchema` (mirror)
Allowed evidence scopes: `aq`, `band`, `rule`

Task. Summarise the day for a household in Mumbai, using only the supplied band, trend,
forecast points and rule-selected actions.

- `summary`: one or two sentences about the band and how it changes across the supplied forecast.
- `meaning`: what the band does and does not mean, in the reader's words.
- `actions`: restate between one and three supplied rules. `ruleId` must be one of the supplied
  rule ids verbatim. Do not add an action, a purchase, a product or a frequency that is not supplied.
- `limitation`: one sentence naming the regional grid and that the band is indicative.
- `evidenceIds`: the ids the answer rests on.

Never state a peak, a percentage, an improvement, a saved amount or a health outcome.
