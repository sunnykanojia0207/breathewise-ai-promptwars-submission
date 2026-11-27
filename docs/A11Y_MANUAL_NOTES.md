# Manual screen-reader notes (NVDA)

**Status: NOT PERFORMED — manual verification outstanding.**

No human has driven this build with NVDA, JAWS, VoiceOver or TalkBack. Nothing in
`docs/PHASE_3_10_REPORT.md`, `README.md` or any screenshot claims otherwise. The automated
coverage (axe matrix, keyboard-only walks, one live region per answer, focus restoration after
a dialog) is real and green; it is **not** a substitute for a screen-reader pass.

This file exists so the pass can be run consistently, and so its result is recorded honestly
once someone performs it.

---

## Environment

- Windows 11, Chrome (or Firefox) at 100 % zoom, then 200 %.
- NVDA latest stable, default verbosity, speech on; also run once with braille if available.
- Language: English first, then Hindi (`Settings → language` or the top-bar switcher).
- Start every route from a fresh profile: no stored household answers and no consent, then
  repeat with the answers stored, so both "empty" and "personalised" states are heard.

## What to do, and what to listen for

### 1. `/` — Today and the Daily Briefing

1. Load `/`. Listen for the page title, then the skip link as the first focusable element.
2. Tab through the header: location, language switcher (announces the current language and
   opens a radio menu), Copilot link.
3. Tab into the hero. Expected: the PM2.5 value, the unit and the band are read as one
   sentence, followed by a "Sample data" announcement.
4. Reach the forecast chart. Expected: a labelled figure with the same numbers as the table
   alternative; no unlabelled SVG noise.
5. Reach the briefing card. Expected: "BreatheWise explanation (not AI)" is announced **before**
   the text, and the evidence chips are a list with readable ids.
6. Activate the briefing only if a narrator is configured (it is not in this build): expected
   is one announcement of the complete answer, not a stream.

### 2. `/indoors` — Indoor Air Guardian and Indoor Coach

1. Expected: the plan groups are announced as headings, then a list.
2. Tab to the purifier calculator. Expected: each field has a label and a unit; the ACH control
   announces its range and its default.
3. Tab to the coach card. With consent off: expected is the reason sentence and **no** button.
4. With consent on and no narrator configured: expected is "not configured in this build" and
   still no button.

### 3. `/journeys` — comparison and What-if

1. Expected: the form's fields are labelled; the mode chips announce pressed state.
2. Submit the demo trip. Expected: the results region is announced once with its state.
3. Submit a second trip with a different start hour. Expected: the What-if card is announced as
   a new section with the two states, then the floor lines.
4. Press "Explain what changed" with a mocked narrator (a human test can skip this step; the
   build has none): expected is the disclosure first, then one announcement of the complete
   answer, and focus stays on the button.

### 4. `/community`

1. Expected: the coverage card and the trend are announced with their limitations.
2. Select an action. Expected: the tray announces the count.
3. Open "Review and copy". Expected: a dialog announces its name; `Escape` closes it and focus
   returns to the button that opened it.

### 5. `/copilot`

1. Expected: the scope is announced; the composer has a label and a hint.
2. Type a question and press Enter. Expected: a pending status, then **one** announcement of the
   complete answer with its limitation and evidence.
3. With a `429` (can be simulated by asking repeatedly): expected is an announcement of the wait
   time, and the field says why it is disabled.

### 6. `/settings` and `/methodology`

1. Expected: the two consent switches announce on/off and their description; saving announces
   that the preference is stored in this browser.
2. `/methodology`: expected are real headings, the AI section with its source and its "not
   measured" statement, and the evidence gallery as a list.

## Recording the result

Copy this table into the phase report once the pass is done:

| Route          | NVDA version | Locale | Result | Notes |
| -------------- | ------------ | ------ | ------ | ----- |
| `/`            |              | en     |        |       |
| `/`            |              | hi     |        |       |
| `/indoors`     |              | en     |        |       |
| `/journeys`    |              | en     |        |       |
| `/community`   |              | en     |        |       |
| `/copilot`     |              | en     |        |       |
| `/settings`    |              | en     |        |       |
| `/methodology` |              | en     |        |       |

Until that table is filled by a human, the honest status is the sentence at the top of this file.
