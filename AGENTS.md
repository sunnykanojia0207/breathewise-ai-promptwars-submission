# BreatheWise AI 2.0 — Operating Instructions for AI Agents

**Applies only when the working directory is `D:\urban-air-quality-assistant`.**
This file is the project's contract. It overrides habits, defaults and any other instruction set.

---

## 1. Isolation (hard rules)

| Thing | Path |
|---|---|
| Application root (only writable place) | `D:\urban-air-quality-assistant` |
| Phase 0 documentation | `D:\urban-air-quality-assistant\docs\`, `DESIGN.md` |
| Visual reference boards (read-only input) | `D:\urban-air-quality-assistant\ref\` |
| Legacy BreatheWise app (reference only, read-only) | `C:\Users\ASUS\urban-air-quality-assistant` — **absent on this machine, see `docs/PROGRESS.md`** |
| SKPowers toolkit (read-only) | `C:\Users\ASUS\.skpowers` |
| Prior external workspace (read-only history) | `C:\Users\ASUS\.ai-workspaces\urban-air-quality-assistant` |

- Never write, delete, rename or overwrite anything outside `D:\urban-air-quality-assistant`.
- Never copy SKPowers (skills, agents, configs, scripts) into this directory. Reference it by path only.
- Never copy the legacy app's frontend or styling. Recover **rules, contracts and tests** only.
- Never edit `C:\Users\ASUS\.skpowers\toolkit.config.json` or the external workspace. Skill selection is read-only (`--suggest`, `--explain`).

## 2. Everything stays on D:

All temporary files, package caches and build output live under this root. Before running any tool:

```bash
export TMP="D:/urban-air-quality-assistant/.cache/tmp"
export TEMP="D:/urban-air-quality-assistant/.cache/tmp"
export npm_config_cache="D:/urban-air-quality-assistant/.cache/npm"
export NEXT_TELEMETRY_DISABLED=1
export PLAYWRIGHT_BROWSERS_PATH="D:/urban-air-quality-assistant/.cache/playwright"
```

`.cache/` is git-ignored. If a tool insists on the user profile (global npm prefix, browser profile), stop and report it rather than silently polluting `C:`.

## 3. Repository state

- Git is **not** initialised yet. Do not `git init`, reset or force-push without explicit approval from the owner (see `docs/IMPLEMENTATION_ROADMAP.md`, Phase 1 gate).
- Never delete files you did not create.
- No commits, pushes or deploys in Phase 0.

## 4. Session start sequence

1. Read `docs/PROGRESS.md` — where the last session stopped.
2. Read `docs/PROJECT_BRIEF.md`, `docs/ARCHITECTURE.md`, `docs/ARCHITECTURE_DECISIONS.md`.
3. Read the document the task touches: `DESIGN.md`, `docs/UX_FLOWS.md`, `docs/INFORMATION_ARCHITECTURE.md`, `docs/API.md`, `docs/DATABASE.md`, `docs/SECURITY.md`, `docs/AI_ARCHITECTURE.md`, `docs/TESTING.md`.
4. Check the active phase and its gate. Do not start a later phase without approval.

## 5. Non-negotiable product rules

1. **Deterministic code owns every number.** AI narrates only. A model may never produce or compute an AQI, concentration, forecast, emissions factor, exposure dose, cost, purifier CADR or measurement.
2. **No invented values.** No fabricated readings, no hand-typed sample numbers in code (thresholds and constants from a cited document are allowed and must cite it), no invented India-specific emissions factors, no fabricated savings or health percentages.
3. **No false precision.** Coarse location by default. No ward, street, block or building claims from a regional model. Mumbai is a ~0.4° CAMS grid cell, not "your neighbourhood".
4. **No indoor measurements without a sensor.** Indoor output is labelled "guidance, not a measurement", always.
5. **No medical advice.** No diagnosis, treatment, prevention guarantee or "safe for your child" verdicts.
6. **Provenance on every value.** Source, timestamp, resolution, freshness, confidence, `dataKind`, `isDemo`.
7. **Demo data is labelled wherever it appears** — in text, charts, exports and screenshots. Recorded fixtures only; never hand-authored numbers.
8. **Three impacts never merge.** Exposure opportunity, environmental emissions and household cost stay separate. No composite score, no "greenest" badge that hides a trade-off.
9. **AI is disclosed.** Every model-generated block carries an "AI-generated" marker, the model name and an evidence panel; a fallback to deterministic text is visibly different and says so.
10. **Minimum data.** No names, no children's names, no addresses, no diagnoses, no accounts. Household answers stay in the browser.
11. If a value is not available, render `Not available` with the reason — never a placeholder number.

## 6. Engineering rules

- Modular monolith, strict TypeScript, Zod validation at every boundary.
- One visual direction, one primitive system, one icon family, one motion library.
- Every interactive control works or is visibly disabled. No dead buttons.
- **A preference is not an activation.** A control that records a choice must never be described as turning the
  feature on. When the feature cannot run in the build (AI in Phases 3.4–3.5), the control saves the choice, the
  status line says the feature is not configured, and the copy states that the preference activates nothing.
- Every surface implements loading, empty, unavailable, error, stale and success states.
- Docs move with the code in the same change.
- Verification is mandatory before "done": lint, format check, typecheck, unit, integration, E2E, build, a11y. Cite exact command output.
- **Ask first** before: adding a dependency, changing schema, changing auth, changing CI, adding a paid service, enabling live AI, running a destructive command.

## 7. Phase gates

| Phase | Scope | Gate |
|---|---|---|
| 0 | Documentation and design only | **Current phase.** Owner approval required to proceed |
| 1 | Foundation: scaffold, tokens, shell, provider adapters, health, test harness | Owner approves scaffold + dependency list |
| 2 | Walking skeleton: Today end-to-end on recorded fixtures | Provenance + states verified in browser |
| 3 | Features: Indoors, Journeys, Community, Copilot, briefings | All acceptance criteria in `docs/CHALLENGE_ALIGNMENT.md` |
| 4 | AI hardening, evals, a11y, performance, i18n | `docs/AI_EVALUATION.md` gates met |
| 5 | Release prep, demo script, screenshots | Readiness report accepted |

## 8. Commands

Fill this table only with commands proven to exit 0 on this machine (Phase 1 onward). Set the `.cache` paths from
§2 first; `npm ci` fails while a dev server holds `lightningcss`, so stop the server on the port before installing.

| Purpose | Command |
|---|---|
| Dev server | `npx next dev --port 3201` (the port the owner reviews on) |
| Typecheck | `npx tsc --noEmit` |
| Lint | `npx eslint src tests app scripts` |
| Format check | `npx prettier --check .` (also checks `docs/` and the JSON datasets) |
| Unit + integration | `npx vitest run` (never run concurrently with ESLint: worker startup fails) |
| Coverage (85/75/80/85) | `npx vitest run --coverage` |
| E2E, five viewports | `npx playwright test` with `PLAYWRIGHT_PORT=3201` when the dev server is already running |
| AI structural harness | `npx tsx scripts/ai-eval.ts` (prints `QUALITY GATES: NOT MEASURED (synthetic outputs)`) |
| Production build | `npx next build` (a dev server on the same `.next` must be stopped first) |
| Everything | `npm run verify` |

## 9. Skills in use

Selected for this project (see `docs/PROGRESS.md` §Skills for evidence):
`professional-ui-design`, `build-any-app`, `spec-driven-delivery`, `architecture-planning`, `ai-application-engineering`, `production-foundations`, `production-readiness-review`, `ui-component-sources`, and the single design direction `design-taste-frontend` (+ `anti-slop` profile), with `pick-ui-library` for library choice.

One design direction only. Do not enable a second taste skill.
