# Wordcraft Migaku Evaluation Buttons

A Violentmonkey userscript that adds up to five configurable evaluation buttons beside Migaku Memory's native Fail/Pass controls.

## Install

1. Install [Violentmonkey](https://violentmonkey.github.io/) in your browser.
2. Open the [`wordcraft-migaku-evaluation-buttons.user.js`](wordcraft-migaku-evaluation-buttons.user.js) file on GitHub and choose **Raw**.
3. In Violentmonkey, create a new script and paste the raw file contents.
4. Save. The script starts with all five slots empty, so it adds no controls until configured.

## Configure buttons

Open the top **EDIT THESE SETTINGS** section. For each button you want, uncomment one example line and change only these three fields:

| Field | What to enter |
|---|---|
| `language` | A Migaku code such as `'zh'` or `'fr'`; use `'*'` for every supported language. |
| `label` | The text shown on the button. This also supplies the Notes counter name automatically. |
| `action` | `'fail'` or `'pass'` — the native Migaku grade after the Notes save. |

```js
const BUTTON_1 = [
  { language: 'zh', label: 'Tones', action: 'fail' },
][0] || null;
```

In the file, the example line is commented out. Remove `//` to turn that slot on. The label is also the counter key after simple normalization: `Wrong tones` becomes `wrong_tones`; non-Latin labels are supported too. There is no separate key or enabled flag. A language can also be an array, such as `['fr', 'de']`. `LANGUAGE_OVERRIDE` should normally stay `'auto'`.

Migaku language codes supported by the script are listed in `SUPPORTED_LANGUAGES` immediately above the five button slots. Slots start empty and the example settings are generic, not tied to anyone's personal study setup.

### Japanese example

To configure four Japanese-only buttons, replace the five `BUTTON_1` through `BUTTON_5` slot definitions with:

```js
const BUTTON_1 = [{ language: 'ja', label: 'Meaning', action: 'fail' }][0] || null;
const BUTTON_2 = [{ language: 'ja', label: 'Reading', action: 'fail' }][0] || null;
const BUTTON_3 = [{ language: 'ja', label: 'Grammar', action: 'fail' }][0] || null;
const BUTTON_4 = [{ language: 'ja', label: 'Context', action: 'fail' }][0] || null;
const BUTTON_5 = [][0] || null;
```

These are optional example settings; the userscript itself still starts with no enabled buttons. Each Notes counter key is derived from its label.

## What a click does

The script adds one count to a marked JSON line at the bottom of the current card's Migaku Notes, saves the card, then invokes the configured native Migaku Fail or Pass action. Example Notes line:

```text
WORDCRAFT_EVALUATION_V1 {"tones":2,"meaning":1}
```

It does not alter Migaku's grading controls or scheduler directly; the configured native grade is still applied. Keep existing Notes content intact. If a Notes save cannot be confirmed, the script does not grade the card.

## Layout and troubleshooting

- Buttons appear only when Migaku's native Fail/Pass controls are visible (normally after revealing a card's answer). They are intentionally absent from the prompt side.
- The native Fail/Pass buttons keep their original position; custom buttons flank them on desktop and move above them if space is too narrow.
- If a button does not appear, check that its slot is enabled, its language matches the current card, and the card answer is revealed. Han characters alone cannot distinguish Mandarin from Cantonese, so ambiguous cards are not assigned a language automatically.

## Local checks

Requires Node.js:

```sh
node --check wordcraft-migaku-evaluation-buttons.user.js
node tests/test_userscript.mjs
```

## Project status

Unofficial community userscript; not affiliated with or endorsed by Migaku. No license has been granted for reuse or redistribution.
