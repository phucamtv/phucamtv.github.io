import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { drawPairs, pairScore, PAIRS } from '../../static/games/js/games/parable-pairs.js';

const items = JSON.parse(readFileSync(new URL('../../data/games/parables.json', import.meta.url), 'utf8'));

test('a draw never takes two of one group', () => {
  const list = [{ id: 1, group: 'a' }, { id: 2, group: 'a' }, { id: 3 }, { id: 4, group: '' }, { id: 5, group: 'b' }];
  for (let i = 0; i < 200; i++) {
    const drawn = drawPairs(list, 4);
    assert.equal(drawn.length, 4);
    assert.equal(drawn.filter(x => x.group === 'a').length, 1);
  }
  assert.equal(drawPairs(list, 5).length, 4);
});

test('every level can be drawn from the data', () => {
  for (const count of Object.values(PAIRS)) {
    for (let i = 0; i < 200; i++) {
      const drawn = drawPairs(items, count);
      assert.equal(new Set(drawn.map(x => x.id)).size, count);
      const groups = drawn.map(x => x.group).filter(Boolean);
      assert.equal(new Set(groups).size, groups.length);
    }
  }
});

test('wrong tries lower the score, never below zero', () => {
  assert.equal(pairScore(5, 0), 5);
  assert.equal(pairScore(5, 2), 3);
  assert.equal(pairScore(3, 9), 0);
});

test('240 items: unique titles and meanings, short, and worded as the site words them', () => {
  assert.equal(items.length, 240);
  assert.deepEqual(items.map(x => x.id), Array.from({ length: 240 }, (_, i) => `p${i + 1}`));
  for (const key of ['title', 'meaning']) assert.equal(new Set(items.map(x => x[key].toLowerCase())).size, 240, key);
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
