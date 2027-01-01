import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sameWord, compare, splitWord, pickBlanks, MAX_BLANKS } from '../../static/games/js/kit/grade.js';
import { ranges } from '../../static/games/js/games/type-the-verse.js';
import { pickVerse, wordCount } from '../../static/games/js/kit/verses.js';

const verse = 'Vì Đức Chúa Trời yêu thương thế gian, đến nỗi đã ban Con một của Ngài.';

test('old and new tone placement are both right', () => {
  assert.ok(sameWord('hoà', 'hòa'));
  assert.ok(sameWord('hòa', 'hoà,'));
  for (const typed of ['báp-têm', 'báp têm', 'báptêm']) {
    assert.ok(sameWord(typed, 'báp-têm'), typed);
    assert.ok(compare(`phép ${typed} cho họ`, 'phép báp-têm cho họ,').correct, typed);
  }
  assert.ok(compare('Phước cho người hoà thuận', 'Phước cho người hòa thuận!').correct);
});

test('composed and decomposed Unicode are the same', () => {
  assert.ok(sameWord('Đức'.normalize('NFD'), 'Đức'));
  assert.ok(compare(verse.normalize('NFD'), verse).correct);
});

test('case, punctuation and hyphens are not held against the player', () => {
  assert.ok(compare('vì đức chúa trời yêu thương thế gian đến nỗi đã ban con một của ngài', verse).correct);
  for (const typed of ['Giê-hô-va', 'giê hô va', 'giêhôva']) {
    assert.ok(sameWord(typed, 'Giê-hô-va!'), typed);
    assert.ok(compare(`Đức ${typed} phán`, 'Đức Giê-hô-va phán:').correct, typed);
  }
  assert.ok(compare('Nếu thầy làm được Kẻ nào tin', '“Nếu thầy làm được?… Kẻ nào tin”').correct);
});

test('diacritics matter', () => {
  assert.equal(sameWord('Duc', 'Đức'), false);
  assert.equal(sameWord('thế', 'thể'), false);
  assert.equal(compare('Vi Duc Chua Troi', 'Vì Đức Chúa Trời').correct, false);
});

test('a wrong, missing or extra word is not right', () => {
  assert.deepEqual(compare('Vì Đức Chúa yêu', verse), { matched: 3, total: 16, correct: false });
  assert.equal(compare('Đức Chúa Giê-su', 'Đức Chúa Giê-su khóc.').correct, false);
  assert.equal(compare('Đức Chúa Giê-su khóc rồi', 'Đức Chúa Giê-su khóc.').correct, false);
  assert.equal(compare('', 'khóc').correct, false);
  assert.equal(sameWord('', 'khóc'), false);
});

test('English: a leading "I" is a word, not a Roman numeral', () => {
  assert.deepEqual(compare('i', 'i am the vine'), { matched: 1, total: 4, correct: false });
  assert.ok(compare("I am the vine don't", 'i am the vine don’t').correct);
});

test('splitWord keeps the punctuation apart', () => {
  assert.deepEqual(splitWord('Trời,'), ['', 'Trời', ',']);
  assert.deepEqual(splitWord('“Giê-hô-va!”'), ['“', 'Giê-hô-va', '!”']);
  assert.deepEqual(splitWord('Đức'.normalize('NFD')), ['', 'Đức'.normalize('NFD'), '']);
});

test('blanks: a few real words, spread out and capped', () => {
  const check = (text, count, random) => {
    const tokens = text.split(' ');
    const blanks = pickBlanks(tokens, random);
    assert.equal(blanks.length, count, text);
    assert.equal(new Set(blanks).size, count);
    assert.deepEqual([...blanks].sort((a, b) => a - b), blanks);
    for (const i of blanks) assert.match(tokens[i], /\p{L}/u);
  };
  for (const random of [() => 0, () => 0.5, () => 0.999]) {
    check(verse, 3, random);
    check('Đức Chúa Giê-su khóc.', 2, random);
    check('khóc — … !', 1, random);
    check(Array(59).fill('lời').join(' '), MAX_BLANKS, random);
  }
});

test('levels by length: short word by word, middling from memory, long with blanks', () => {
  const verses = [1, 18, 19, 28, 29, 59].map(n => ({ text: Array(n).fill('lời').join(' ') }));
  const lengths = level => [0, 0.5, 0.999].map(r => wordCount(pickVerse(verses, ranges, level, () => r).text));
  assert.deepEqual(lengths('easy'), [1, 18, 18]);
  assert.deepEqual(lengths('hard'), [19, 28, 28]);
  assert.deepEqual(lengths('normal'), [29, 59, 59]);
});
