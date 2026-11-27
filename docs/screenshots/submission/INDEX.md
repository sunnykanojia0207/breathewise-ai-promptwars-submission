# Submission screenshots — inventory

This directory holds the nine product screenshots used in the README gallery of this submission
repository. They are a curated subset of the captures produced by
`tests/e2e/submission-shots.spec.ts` at 390 px and 1440 px (full page, English with selected Hindi
states).

Every file here is **deterministic runtime output from this build**. No screenshot in this directory
is a mock, and no model output appears in any of them.

## Format

The captures were produced as PNG and stored here as **lossless WebP** (`lossless=True`,
`quality=100`, `method=6`). The conversion is lossless: each file decodes to pixels that are
identical to its PNG source. The originals are preserved in the development repository
(`sunnykanojia0207/breathewise-ai`) and were not modified.

| File                                 | Bytes     | Screen              | Viewport | What it shows                                 |
| ------------------------------------ | --------- | ------------------- | -------- | --------------------------------------------- |
| `today-390-en-fresh.webp`            | 163,142   | Today               | 390 px   | Fresh sample state, PM2.5 value, band, plan   |
| `indoors-1440-en-plan.webp`          | 197,506   | Indoor Air Guardian | 1440 px  | Tiered indoor action plan and purifier sizing |
| `journeys-390-en-ready.webp`         | 108,236   | Journeys            | 390 px   | Mode comparison, three separate impacts       |
| `community-390-en-share-dialog.webp` | 29,380    | Community           | 390 px   | Share dialog carrying the limitation text     |
| `copilot-390-en-empty.webp`          | 42,268    | Copilot             | 390 px   | Empty state before a question is asked        |
| `methodology-1440-en-top.webp`       | 134,454   | Methodology & Trust | 1440 px  | Rules, constants and limitations with dates   |
| `settings-390-en-consent-on.webp`    | 127,248   | Settings            | 390 px   | AI status line and consent preferences        |
| `today-390-hi-fresh.webp`            | 124,326   | Today (Hindi)       | 390 px   | The same surface in Hindi                     |
| `journeys-390-en-whatif.webp`        | 131,364   | Journeys What-if    | 390 px   | Second same-distance comparison               |
| **Total**                            | 1,057,924 |                     |          |                                               |

## Not included on purpose

- Duplicate viewport captures of the same screen (for example both widths of a single page).
- Superseded captures from earlier phases.
- `copilot-390-en-mock-answer.png`, which is a **simulation** of a generated answer. It is labelled
  "AI-generated" inside the image and is deliberately absent from this repository so that nothing
  here can be mistaken for real model output.

The full historical inventory (37 captures across four folders) lives in the development repository
at `docs/screenshots/phase3/INDEX.md`. Some phase reports under `docs/` name those historical
screenshot paths in prose; those files are documentation of the development history and the images
themselves are intentionally not carried by this submission repository.
