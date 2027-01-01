import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chips, scramble, wrongPlaces } from '../../static/games/js/games/scripture-scramble.js';

const text = line => chips(line).join(' ');

test('chips carry no punctuation and no capital that comes from position', () => {
  assert.equal(text('Vả, đức tin là sự biết chắc vững vàng.'), 'vả đức tin là sự biết chắc vững vàng');
  assert.equal(text('Người nào ở nơi kín đáo của Đấng Chí Cao, Sẽ được hằng ở.'),
    'người nào ở nơi kín đáo của Đấng Chí Cao sẽ được hằng ở');
  assert.equal(text('Đức Chúa Giê-su đáp rằng: Ta là đường đi; “Hãy theo!”'),
    'Đức Chúa Giê-su đáp rằng ta là đường đi hãy theo');
  assert.equal(text('Lời đáp êm nhẹ làm nguôi cơn giận.'), 'lời đáp êm nhẹ làm nguôi cơn giận');
  assert.equal(text('Hỡi con, Phước thay! Còn… (Mọi) sự?'), 'hỡi con phước thay còn mọi sự');
});

test('names and divine titles keep their capital wherever they stand', () => {
  for (const kept of ['Đức Giê-hô-va', 'Cơ-đốc', 'Ngài', 'Đức Thánh Linh', 'Đấng Toàn', 'Ngôi Lời',
    'Đấng Cứu', 'Đức Chúa Trời Quyền', 'Chúa Bình', 'Cha Đời', 'Tin lành', 'Kinh thánh', 'Ác giả']) {
    assert.equal(text(`${kept} ấy`), `${kept} ấy`);
    assert.equal(text(`ấy ${kept}`), `ấy ${kept}`);
  }
  /* but not across punctuation, where the capital only opens a sentence */
  assert.equal(text('lạy Cha. Lời ấy'), 'lạy Cha lời ấy');
  assert.equal(text('tin. Tin, lành'), 'tin tin lành');
});

test('English words pass through', () => {
  assert.equal(text("for god so loved david's son"), "for god so loved david's son");
});

test('the shuffled order is never the answer, unless every chip is the same', () => {
  const answer = ['a', 'a', 'b', 'c'];
  for (const random of [() => 0, () => 0.5, () => 0.999999]) {
    const out = scramble(answer, random);
    assert.notDeepEqual(out, answer);
    assert.deepEqual([...out].sort(), [...answer].sort());
  }
  assert.notDeepEqual(scramble(['a', 'a', 'a', 'b'], () => 0.999999), ['a', 'a', 'a', 'b']);
  assert.deepEqual(scramble(['a', 'a']), ['a', 'a']);
  assert.deepEqual(scramble(['a']), ['a']);
});

test('chips that read the same are interchangeable; case is not', () => {
  const answer = ['thánh', 'thay', 'thánh', 'thay', 'Thánh'];
  assert.deepEqual(wrongPlaces([...answer], answer), []);
  assert.deepEqual(wrongPlaces(['thay', 'thánh', 'thánh', 'thay', 'Thánh'], answer), [0, 1]);
  assert.deepEqual(wrongPlaces(['Thánh', 'thay', 'thánh', 'thay', 'thánh'], answer), [0, 4]);
  assert.deepEqual(wrongPlaces(['thánh', '', 'thánh', 'thay', 'Thánh'], answer), [1]);
});
