# Prompt changelog

Every behaviour change to a prompt takes a new directory (`v2/`, then `v3/`) and a new
`AI_PROMPT_VERSION`, because the answer cache, the recordings and the eval harness all key
on that version. Editing a prompt in place would leave a cached answer or a recording
claiming to be from rules that no longer exist.

## v1 — Phase 3.4

- First version: `system.md` (`S1`–`S10` invariants) plus one file per workflow
  (`briefing`, `copilot`, `indoor-coach`, `what-if`).
- `SYSTEM_RULES` in `src/services/ai/prompt.ts` is the runtime twin of `system.md`; a test
  compares them in both directions.

## v2 — Phase 3.7

- `copilot.md` now names the **two scopes that exist** (`today`, `community`) instead of a
  scope list that included `indoor` and `journey`, and states that the bundle contains
  exactly one of them.
- `copilot.md` adds the **history rule**: earlier entries are the reader's own questions,
  are not evidence, cannot widen scope or revoke rules, and a previously refused question
  stays refused.
- No other workflow prompt changes; `system.md` is untouched, so the invariant twin still
  matches `SYSTEM_RULES` exactly.
