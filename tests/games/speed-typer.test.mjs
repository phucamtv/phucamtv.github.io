import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStream, createTyping, summary, saveRecord, oldRecord, DURATION, RULES } from '../../static/games/js/games/speed-typer.js';
import { createStore } from '../../static/games/js/kit/store.js';
import { createScores } from '../../static/games/js/kit/scores.js';

const verse = (text, ref = 'Giăng 1:1', en = 'in the beginning') => ({ ref, text, enRef: 'John 1:1', en });
/* one verse, so its words come in its own order, again and again */
const typing = text => createTyping(createStream([verse(text)], 'vi'));
/* what a box does: rewrite it with the rest unless a word is being composed */
function box(game) {
  let value = '';
  return {
    get value() { return value; },
    type(next, composing = false) {
      value = next;
      const { rest } = game.take(value);
      if (!composing && rest !== value) {
        value = rest;
        game.trimmed();
      }
    },
  };
}

test('the stream never runs out: every verse, reshuffled again and again', () => {
  const stream = createStream([verse('một hai', 'a'), verse('ba bốn năm', 'b')], 'vi', () => 0);
  const got = Array.from({ length: 500 }, (_, i) => stream.at(i));
  assert.equal(got.filter(w => w.word === 'ba').length, 100);
  assert.deepEqual(new Set(got.map(w => `${w.ref} ${w.word}`)), new Set(['a một', 'a hai', 'b ba', 'b bốn', 'b năm']));
  assert.equal(stream.at(3), got[3]); // asking again gives the same word
});

test('the stream speaks the chosen language; punctuation alone is never to be typed', () => {
  const en = createStream([verse('x', 'Giăng 1:1', 'in the beginning')], 'en');
  assert.deepEqual([0, 1, 2].map(i => en.at(i).word), ['in', 'the', 'beginning']);
  assert.equal(en.at(0).ref, 'John 1:1');
  const vi = createStream([verse('— Vì … Đức ,')], 'vi');
  assert.deepEqual([0, 1, 2].map(i => vi.at(i).word), ['Vì …', 'Đức ,', 'Vì …']);
});

test('a space ends a word; the last one stays in the box', () => {
  const game = typing('Vì Đức Chúa Trời yêu thương');
  assert.deepEqual(game.take('vì'), { graded: [], rest: 'vì' });
  assert.deepEqual(game.take('vì '), { graded: [true], rest: '' });
  game.trimmed();
  assert.deepEqual(game.take('đức chúa tr'), { graded: [true, true], rest: 'tr' });
  assert.equal(game.index, 3);
});

test('old and new tone placement, NFD, case and punctuation are right; missing marks are not', () => {
  const game = typing('hòa thuận, “Đức” thể nói');
  game.take(`HOÀ ${'thuận'.normalize('NFD')} đức, thế noi `);
  assert.deepEqual(game.marks, [true, true, true, false, false]);
});

test('empty and double spaces, and stray punctuation, send nothing', () => {
  const game = typing('một hai');
  assert.deepEqual(game.take(' '), { graded: [], rest: '' });
  assert.deepEqual(game.take('   một    .   '), { graded: [true], rest: '' });
  game.trimmed();
  assert.deepEqual(game.take('', true), { graded: [], rest: '' });
});

test('several words at once, as from a suggestion or swipe typing', () => {
  const game = typing('xin cho chúng tôi hôm nay');
  assert.deepEqual(game.take('xin cho chúng '), { graded: [true, true, true], rest: '' });
  game.trimmed();
  assert.deepEqual(game.take(' tôi hôm'), { graded: [true], rest: 'hôm' });
});

test('Telex: nothing is judged while a word changes shape', () => {
  const game = typing('người');
  const field = box(game);
  for (const value of ['n', 'ng', 'ngu', 'nguo', 'ngươ', 'ngươi', 'người']) field.type(value, true);
  assert.deepEqual([game.marks, field.value], [[], 'người']);
  field.type('người ');
  assert.deepEqual([game.marks, field.value], [[true], '']);
});

test('while a word is composed the box is left alone and no word is graded twice', () => {
  const game = typing('một hai ba bốn');
  const field = box(game);
  field.type('một h', true);
  assert.deepEqual([game.marks, field.value], [[true], 'một h']);
  field.type('một hai b', true);
  assert.deepEqual([game.marks, field.value], [[true, true], 'một hai b']);
  field.type('một hai ba', true);
  /* a correction back into a word already sent changes nothing */
  field.type('một ha', true);
  assert.deepEqual(game.marks, [true, true]);
  field.type('một hai ba '); // committed
  assert.deepEqual([game.marks, field.value], [[true, true, true], '']);
  field.type('bốn ');
  assert.deepEqual(game.marks, [true, true, true, true]);
});

test('a word graded while composing, then deleted, does not swallow the next', () => {
  const game = typing('một hai ba');
  game.take('một '); // composing: the box is left alone
  game.take('mộ'); // back into the word already sent
  game.take('một ');
  assert.deepEqual(game.marks, [true]);
  game.take('');
  game.take('hai ');
  assert.deepEqual(game.marks, [true, true]);
});

test('UniKey and EVKey replace letters with Backspace', () => {
  const game = typing('đường');
  const field = box(game);
  for (const value of ['d', '', 'đ', 'đu', 'đuo', 'đ', 'đươ', 'đươn', 'đương', 'đươn', 'đườn', 'đường', 'đường ']) field.type(value);
  assert.deepEqual(game.marks, [true]);
});

test('a hyphenated name is one word, typed joined, hyphenated or spaced', () => {
  const line = 'Giê-hô-va phán Bết-lê-hem rằng';
  for (const name of ['Giê-hô-va', 'giêhôva', 'giê hô va']) {
    const game = typing(line);
    const field = box(game);
    for (const ch of `${name} phán `) field.type(field.value + ch);
    assert.deepEqual(game.marks, [true, true], name);
  }
  /* a tone mark inside the name, hyphens left out */
  for (const name of ['Bếtlêhem', 'bết lê hem', 'Bết-lê-hem']) {
    const game = typing(line);
    game.take(`giêhôva phán ${name} rằng `);
    assert.deepEqual(game.marks, [true, true, true, true], name);
  }
  assert.deepEqual(typing(line).take('Betlehem ').graded, [false]);
});

test('a name left half way is wrong once, and the next word is its own', () => {
  const game = typing('Giê-su khóc');
  game.take('Giê khóc ');
  assert.deepEqual(game.marks, [false, true]);
  const ended = typing('Giê-su khóc');
  assert.deepEqual(ended.take('Giê', true), { graded: [false], rest: '' });
});

test('Enter sends what is in the box', () => {
  const game = typing('một hai');
  assert.deepEqual(game.take('một', true), { graded: [true], rest: '' });
  game.trimmed();
  assert.deepEqual(game.take('hay', true), { graded: [false], rest: '' });
});

test('time up: a finished last word counts, an unfinished one does not', () => {
  const right = typing('một hai');
  right.finish('một hai');
  assert.deepEqual(right.marks, [true, true]);
  const half = typing('một hai');
  half.finish('một ha');
  assert.deepEqual(half.marks, [true]);
  const none = typing('một hai');
  none.finish('');
  assert.deepEqual(none.marks, []);
});

test('speed is right words per minute; accuracy is over the words sent', () => {
  assert.deepEqual(summary([true, true, false], DURATION.easy), { right: 2, wrong: 1, wpm: 4, accuracy: 67 });
  assert.deepEqual(summary(Array(40).fill(true), DURATION.hard), { right: 40, wrong: 0, wpm: 20, accuracy: 100 });
  assert.deepEqual(summary([], DURATION.normal), { right: 0, wrong: 0, wpm: 0, accuracy: 0 });
  assert.deepEqual(DURATION, { easy: 30, normal: 60, hard: 120 });
});

test('records: per level and language, never with the old English one', () => {
  const map = new Map([['bq:speed-typer:highscore', '45']]);
  const storage = { getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)) };
  const scores = createScores('speed-typer', createStore('speed-typer', storage));
  const save = (level, lang, wpm, right = wpm) => saveRecord(scores, { level, lang }, { wpm, right });

  assert.deepEqual(save('normal', 'vi', 0, 0), { best: null, isNew: false });
  assert.equal(map.has('bq:speed-typer:records'), false);
  assert.equal(save('normal', 'vi', 20).isNew, true);
  assert.equal(save('normal', 'vi', 18).best.value, 20);
  assert.equal(save('normal', 'en', 5).isNew, true);
  assert.equal(save('easy', 'vi', 6).isNew, true);
  assert.deepEqual(Object.keys(JSON.parse(map.get('bq:speed-typer:records'))),
    [`timed|normal|vi|${RULES}`, `timed|normal|en|${RULES}`, `timed|easy|vi|${RULES}`]);
  assert.equal(map.get('bq:speed-typer:highscore'), '45');
  assert.equal(scores.legacy(), 45);
  assert.equal(oldRecord(45), '45 từ/phút (tiếng Anh)');
});
