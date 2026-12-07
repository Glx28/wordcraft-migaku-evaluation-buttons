# Wordcraft Migaku Evaluation Buttons

A Violentmonkey userscript that adds up to five configurable evaluation buttons beside Migaku Memory's native Fail/Pass controls.

## Install

1. Install [Violentmonkey](https://violentmonkey.github.io/) in your browser.
2. Open the [`wordcraft-migaku-evaluation-buttons.user.js`](wordcraft-migaku-evaluation-buttons.user.js) file on GitHub and choose **Raw**.
3. In Violentmonkey, create a new script and paste the raw file contents.
4. Save. The script starts with all five slots empty, so it adds no controls until configured.

## Configure buttons

All settings are at the top of the userscript. Each `BUTTON_1` through `BUTTON_5` slot has one commented example. Uncomment that line, then rename its label/key and choose `fail` or `pass` beside the label:

```js
const BUTTON_1 = [
  { enabled: true, languages: ['fr'], label: 'Gender', action: 'fail', key: 'gender' },
][0] || null;
```

In the file, the example object is commented out: remove `//` from that line to activate it. Change `label` to the button text, `key` to its stable JSON counter name, and `action` to `'fail'` or `'pass'`. The example applies to every supported language, so it has no personal language default; narrow `languages` to codes such as `['fr']` or `['zh']` when needed. `LANGUAGE_OVERRIDE` should normally stay `'auto'`.

Migaku language codes supported by the script are listed in `SUPPORTED_LANGUAGES` near the top. A button can also use language-specific labels and keys with `labels` and `keys` maps, if needed.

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
