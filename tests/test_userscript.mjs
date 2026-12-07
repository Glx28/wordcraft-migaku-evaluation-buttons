import assert from 'node:assert/strict';
import fs from 'node:fs';

const path = new URL('../wordcraft-migaku-evaluation-buttons.user.js', import.meta.url);
const source = fs.readFileSync(path, 'utf8');
const begin = source.indexOf('  function readMarkedNotes(value) {');
const end = source.indexOf('  function labelFor(el) {', begin);
assert.ok(begin >= 0 && end > begin, 'pure Notes counter functions are present');
assert.match(source, /@version\s+0\.2\.0/);
assert.match(source, /@namespace\s+wordcraft-migaku-evaluation-buttons/);
assert.match(source, /@inject-into\s+page/);
for (let slot = 1; slot <= 5; slot += 1) {
  assert.ok(source.includes(`const BUTTON_${slot} = [\n    // { enabled: true, languages: SUPPORTED_LANGUAGES, label: 'My button', action: 'fail', key: 'my_button' },\n  ][0] || null;`), `slot ${slot} starts empty with an uncommentable example`);
}
assert.match(source, /Saving evaluation…/);
assert.match(source, /document\.documentElement\.append\(root\)/);
assert.ok(source.includes("const CARD_LANGUAGE_SELECTORS = ['.UiTypo__display1[lang]', '.UiParsedTypo[lang]'];"));
assert.ok(!/Meaning|Syllabus|Tones|Gender|怎么样|进步|为了|研究/.test(source), 'repository defaults must not encode a language or category preference');
const helpers = source.slice(begin, end);
const makeHelpers = new Function('EVAL_PREFIX', `${helpers}\nreturn { readMarkedNotes, writeMarkedNotes };`);
const { readMarkedNotes, writeMarkedNotes } = makeHelpers('WORDCRAFT_EVALUATION_V1 ');

let notes = 'Existing Migaku note text\nwith another line';
notes = writeMarkedNotes(notes, 'bad_tones');
assert.match(notes, /Existing Migaku note text\nwith another line\nWORDCRAFT_EVALUATION_V1 \{"bad_tones":1\}$/);
notes = writeMarkedNotes(notes, 'bad_tones');
assert.match(notes, /\{"bad_tones":2\}$/);
notes = writeMarkedNotes(notes, 'meaning');
assert.match(notes, /\{"bad_tones":2,"meaning":1\}$/);
assert.deepEqual(readMarkedNotes(notes).counters, { bad_tones: 2, meaning: 1 });

assert.throws(() => writeMarkedNotes('WORDCRAFT_EVALUATION_V1 {broken', 'meaning'), /JSON is invalid/);
assert.throws(() => writeMarkedNotes('WORDCRAFT_EVALUATION_V1 {"tones":-1}', 'meaning'), /non-negative/);
assert.throws(() => writeMarkedNotes('WORDCRAFT_EVALUATION_V1 {"tones":1}\nWORDCRAFT_EVALUATION_V1 {"meaning":1}', 'meaning'), /More than one/);
assert.equal(writeMarkedNotes('Notes include unrelated {"source":"example"}', 'reading').split('\n').length, 2);

console.log('Wordcraft Notes counter tests passed.');
