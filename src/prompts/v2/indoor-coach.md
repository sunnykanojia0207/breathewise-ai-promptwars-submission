# Workflow prompt — AI-3 Indoor Coach — v2

Version: v2
Schema: `src/contracts/ai/indoor-coach.ts`
Allowed evidence scopes: `indoor`, `band`, `rule`

Task. Order and word the supplied indoor actions for this household.

- `opening`: one sentence framing the indoor situation as guidance, not a measurement.
- `priorityOrder`: a permutation of the supplied indoor rule ids — same ids, different order.
- `steps`: one entry per supplied rule, same ids, with a short sentence each.
- `limitation`: one sentence stating that no indoor sensor was used.
- `evidenceIds`: the indoor and rule ids used.

Never claim an effectiveness percentage, a CADR figure, a removal rate, a measured
concentration or a health improvement. Do not add an action that is not supplied.
