import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { drawQuiz, ROUNDS } from '../../static/games/js/games/who-said-it.js';

const read = name => JSON.parse(readFileSync(new URL(`../../data/${name}.json`, import.meta.url), 'utf8'));
const quotes = read('games/quotes');
const bible = read('bible/vi1934');
const clean = text => text.replace(/<[^>]*>/g, '').replace(/^\s*---|---\s*$/g, '').replace(/\s+/g, ' ').trim();

test('a round has distinct quotes, and four options each with the answer once', () => {
  for (const [level, n] of Object.entries(ROUNDS)) {
    const quiz = drawQuiz(quotes, level);
    assert.equal(quiz.length, n);
    assert.equal(new Set(quiz.map(q => q.id)).size, n);
    for (const q of quiz) {
      assert.deepEqual([...q.options].sort(), [...quotes.find(x => x.id === q.id).options].sort());
      assert.equal(q.options.filter(o => o === q.answer).length, 1);
    }
  }
});

test('options are shuffled at play time', () => {
  const places = new Set();
  for (let i = 0; i < 200; i++) {
    for (const q of drawQuiz(quotes, 'easy')) places.add(q.options.indexOf(q.answer));
  }
  assert.deepEqual([...places].sort(), [0, 1, 2, 3]);
});

test('every quote is word for word in its verse, once, and names no speaker', () => {
  assert.ok(quotes.length >= 20);
  assert.equal(new Set(quotes.map(q => q.id)).size, quotes.length);
  assert.equal(new Set(quotes.map(q => q.quote)).size, quotes.length);
  assert.equal(new Set(quotes.map(q => q.ref)).size, quotes.length, 'two quotes from one verse give each other away');
  for (const q of quotes) {
    assert.ok(q.quote && clean(bible[q.ref] ?? '').includes(q.quote), `${q.id}: ${q.ref}`);
    assert.equal(new Set(q.options).size, 4, q.id);
    assert.ok(q.options.includes(q.answer), q.id);
    assert.ok(!q.quote.includes(q.answer), q.id);
  }
});
