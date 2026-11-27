# Workflow prompt — AI-4 What-if explanation — v2

Version: v2
Schema: `src/contracts/ai/what-if.ts`
Allowed evidence scopes: `aq`, `band`, `journey`

Task. Explain the trade-off in a scenario the deterministic code has already computed.

- `headline`: what changes between the options, in one sentence.
- `tradeoffs`: exactly three entries, one per impact dimension — `exposure`, `emissions`, `cost`.
  Keep them separate. If a dimension is unavailable, say it is not available and why; never
  substitute another dimension's value.
- `caveat`: one sentence naming the estimate's basis.
- `evidenceIds`: the journey and air-quality ids used.

Never pick a winner, never rank the options, never merge the dimensions into one score, and
never state a saving the deterministic code did not compute.
