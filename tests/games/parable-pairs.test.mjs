import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRound, PAIRS, TAP } from '../../static/games/js/games/parable-pairs.js';

const items = JSON.parse(readFileSync(new URL('../../data/games/parables.json', import.meta.url), 'utf8'));

test('a draw never takes two of one group', async () => {
  const list = [{ id: 1, group: 'a' }, { id: 2, group: 'a' }, { id: 3 }, { id: 4, group: '' }, { id: 5, group: 'b' }];
  for (let i = 0; i < 50; i++) {
    const { items: drawn } = await createRound(list, 4);
    assert.equal(drawn.length, 4);
    assert.equal(drawn.filter(x => x.group === 'a').length, 1);
  }
  assert.equal((await createRound(list, 5)).items.length, 4);
});

test('every level can be drawn from the data, in any order', async () => {
  for (const count of Object.values(PAIRS)) {
    const seen = new Set();
    for (let i = 0; i < 50; i++) {
      const { items: drawn, meanings } = await createRound(items, count);
      assert.equal(new Set(drawn.map(x => x.id)).size, count);
      const groups = drawn.map(x => x.group).filter(Boolean);
      assert.equal(new Set(groups).size, groups.length);
      assert.deepEqual([...meanings].sort(), drawn.map((_, n) => n));
      seen.add(`${drawn.map(x => x.id)} ${meanings}`);
    }
    assert.ok(seen.size > 45, `${seen.size} different rounds of 50`);
  }
});

test('a seed always gives the same round', async () => {
  const round = async seed => {
    const r = await createRound(items, 7, seed);
    return [r.items.map(x => x.id), r.meanings];
  };
  assert.deepEqual(await round(5n), await round(5n));
  assert.notDeepEqual(await round(5n), await round(2n ** 64n - 1n));
});

test('a round: choose, let go, wrong, right, finished', async () => {
  const round = await createRound(items, 3);
  const meaningOf = item => round.meanings.indexOf(item);
  assert.equal(round.tapMeaning(0), TAP.NO_ITEM);
  assert.equal(round.tapItem(0), TAP.PICKED);
  assert.equal(round.tapItem(0), TAP.DROPPED);
  assert.equal(round.tapItem(0), TAP.PICKED);
  assert.equal(round.tapMeaning(meaningOf(1)), TAP.WRONG);
  assert.deepEqual([round.wrong(), round.score()], [1, 2]);
  for (const item of [0, 1, 2]) {
    assert.equal(round.tapItem(item), TAP.PICKED);
    assert.equal(round.tapMeaning(meaningOf(item)), item < 2 ? TAP.RIGHT : TAP.FINISHED);
    assert.equal(round.tapItem(item), TAP.IGNORED);
    assert.equal(round.tapMeaning(meaningOf(item)), TAP.IGNORED);
  }
  assert.deepEqual([round.wrong(), round.score()], [1, 2]);
});

test('the score never goes below zero', async () => {
  const round = await createRound(items, 3);
  for (let i = 0; i < 9; i++) {
    round.tapItem(0);
    round.tapMeaning(round.meanings.indexOf(1));
  }
  assert.deepEqual([round.wrong(), round.score()], [9, 0]);
});

test('items: unique titles and meanings, short, and worded as the site words them', () => {
  assert.deepEqual(items.map(x => x.id), items.map((_, i) => `p${i + 1}`));
  for (const key of ['title', 'meaning']) assert.equal(new Set(items.map(x => x[key].toLowerCase())).size, items.length, key);
  const banned = /(?<!Đức Chúa )Giê-su|Jesus|Giê-xu|Sabát|Giu-đa-izt|Cơ Đốc|Hạt-ma|Đức chúa|Đức thánh|Kinh thánh|Hội thánh|\.\.\.|,(?=\p{L})/u;
  for (const x of items) {
    assert.ok(['parable', 'ot', 'nt', 'belief'].includes(x.category), x.id);
    assert.doesNotMatch(`${x.title} | ${x.meaning}`, banned, x.id);
    assert.ok(x.meaning.split(/\s+/).length <= 14, `${x.id}: too long`);
    assert.equal(x.meaning, x.meaning.normalize('NFC'), x.id);
  }
  /* a group of one guards nothing: a sign of a misspelt name */
  const sizes = {};
  for (const x of items) if (x.group) sizes[x.group] = (sizes[x.group] ?? 0) + 1;
  for (const [group, n] of Object.entries(sizes)) assert.ok(n >= 2, group);
});
