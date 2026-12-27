import { test } from 'node:test';
import assert from 'node:assert/strict';
import { match, buildIndex, vocabulary, namesOf } from '../../static/games/js/hidden-scrolls/match.js';
import { exactKey, distance } from '../../static/games/js/hidden-scrolls/text.js';
import { load, bibleNames } from '../../scripts/hidden-scrolls/content.mjs';

const { entities } = load();
const byId = new Map(entities.map(e => [e.id, e]));
const texts = load();
const words = vocabulary([...entities.flatMap(namesOf), ...bibleNames(texts.bible, texts.english)]);
const index = (...ids) => buildIndex(ids.map(id => { assert.ok(byId.has(id), `no entity ${id}`); return byId.get(id); }));
const ask = (input, ix) => match(input, ix, words);
const found = (input, ix, id) => {
  const r = ask(input, ix);
  assert.equal(r.status, 'match', `"${input}" → ${JSON.stringify(r)}`);
  assert.equal(r.id, id, `"${input}"`);
};

const prophets = index('moses', 'elijah', 'elisha', 'isaiah', 'daniel');

test('every spelling of Môi-se is one answer', () => {
  for (const input of ['Môi-se', 'Môi se', 'môi-se', 'MÔI-SE', '  Môi   se  ', 'Môise', 'Moise', 'Moses', 'moses', 'Môi‐se', 'Môi-se.']) {
    found(input, prophets, 'moses');
  }
});

test('composed and decomposed Unicode compare equal', () => {
  found('Môi-se'.normalize('NFD'), prophets, 'moses');
});

test('tone placement does not matter', () => {
  assert.equal(exactKey('hoà'), exactKey('hòa'));
  assert.equal(exactKey('thuỷ'), exactKey('thủy'));
});

test('titles in front of a name are ignored', () => {
  found('tiên tri Ê-li', prophets, 'elijah');
  found('ông Môi-se', prophets, 'moses');
});

test('one typo in a long enough word is forgiven', () => {
  found('Danyel', prophets, 'daniel');
  found('Isiah', prophets, 'isaiah');
});

test('a correctly spelled other name is never "corrected" into an answer', () => {
  /* Ê-li and Ê-li-sê are different people */
  const onlyElisha = index('elisha', 'moses');
  assert.equal(ask('Ê-li', onlyElisha).status, 'none');
  const onlyElijah = index('elijah', 'moses');
  assert.equal(ask('Ê-li-sê', onlyElijah).status, 'none');
});

test('a name shared by two answers asks for more detail', () => {
  const index_ = buildIndex([
    { id: 'a', vi: 'Gia-cơ con Xê-bê-đê', en: 'James son of Zebedee', amb: ['Gia-cơ'] },
    { id: 'b', vi: 'Gia-cơ con A-phê', en: 'James son of Alphaeus', amb: ['Gia-cơ'] },
  ]);
  const r = match('Gia-cơ', index_);
  assert.equal(r.status, 'ambiguous');
  assert.deepEqual(r.ids.sort(), ['a', 'b']);
  assert.equal(match('Gia-cơ con A-phê', index_).id, 'b');
});

test('nonsense, empty and oversized input', () => {
  assert.equal(ask('xyzzy', prophets).status, 'none');
  assert.equal(ask('', prophets).status, 'empty');
  assert.equal(ask('  -- ', prophets).status, 'empty');
  assert.equal(ask('a'.repeat(5000), prophets).status, 'none');
  assert.equal(ask('<script>', prophets).status, 'none');
  assert.equal(ask('__proto__', prophets).status, 'none');
  assert.equal(ask('constructor', prophets).status, 'none');
});

test('listing many answers at once does not score', () => {
  assert.notEqual(ask('Môi-se Ê-li Ê-sai Đa-ni-ên', prophets).status, 'match');
});

test('distance gives up past the limit', () => {
  assert.equal(distance('abcd', 'abdc'), 1);
  assert.equal(distance('abc', 'abcdefgh'), 3);
});

test('every accepted answer of every question matches its own names', () => {
  const { questions } = load();
  const wrong = [];
  for (const q of questions) {
    const ix = buildIndex(q.answers.map(a => byId.get(a.id)));
    for (const a of q.answers) {
      const e = byId.get(a.id);
      for (const n of [e.vi, e.en]) {
        const r = match(n, ix, bible);
        const ok = r.status === 'match' ? r.id === a.id : r.status === 'ambiguous' && r.ids.includes(a.id) && (e.amb || []).includes(n);
        if (!ok) wrong.push(`${q.id}: "${n}" (${a.id}) → ${JSON.stringify(r)}`);
      }
    }
  }
  assert.deepEqual(wrong, []);
});

const bible = words;

test('"I do not know" never scores', () => {
  const all = load().questions.map(q => buildIndex(q.answers.map(a => byId.get(a.id))));
  for (const input of ['tôi không biết', 'toi khong biet', 'không nhớ rõ', 'chẳng biết nữa', 'của tôi', "i don't know", 'no idea']) {
    for (const ix of all) {
      const r = match(input, ix, bible);
      assert.notEqual(r.status, 'match', `"${input}" → ${r.id}`);
    }
  }
});

test('keywords count their diacritics, and each word only once', () => {
  const ix = buildIndex([{ id: 'donkey', type: 'miracles', vi: 'Lừa nói', en: 'Donkey speaks', kw: ['lừa'] }, { id: 'locusts', type: 'miracles', vi: 'Tai vạ châu chấu', en: 'Plague of locusts', kw: ['châu chấu'] }]);
  assert.equal(match('con lừa biết nói', ix).id, 'donkey');
  assert.equal(match('con lua biet noi', ix).id, 'donkey');
  assert.equal(match('lửa', ix).status, 'none');
  assert.equal(match('trân châu', ix).status, 'none');
  assert.equal(match('tran chau', ix).status, 'none');
});

test('other names in the Bible are not typos of an answer', () => {
  const kings = buildIndex([{ id: 'jehu', type: 'kings', vi: 'Giê-hu', en: 'Jehu' }]);
  for (const input of ['Giê-su', 'Gie-su']) assert.equal(match(input, kings, bible).status, 'none', input);
  const disciples = buildIndex([{ id: 'thaddaeus', type: 'people', vi: 'Tha-đê', en: 'Thaddaeus' }]);
  assert.equal(match('Tha-rê', disciples, bible).status, 'none');
});

test('titles may be typed without accents, but are not cut out of names', () => {
  found('ong E-li', prophets, 'elijah');
  found('tien tri E-sai', prophets, 'isaiah');
  const birds = buildIndex([{ id: 'rooster', type: 'animals', vi: 'Gà', en: 'Rooster' }]);
  assert.equal(match('A-ga', birds, bible).status, 'none');
  const hills = buildIndex([{ id: 'olives', type: 'geography', vi: 'Núi Ô-li-ve', en: 'Mount of Olives', alt: ['Ô-li-ve'] }]);
  assert.equal(match('núi Ô-li-ve', hills, bible).id, 'olives');
  assert.equal(match('Ô-li-ve', hills, bible).id, 'olives');
  assert.equal(match('cây ô-li-ve', hills, bible).status, 'none');
});

test('namesakes are told apart from words that only look alike', () => {
  const two = buildIndex([
    { id: 'a', type: 'people', vi: 'Phi-líp sứ đồ', en: 'Philip the apostle', amb: ['Phi-líp'] },
    { id: 'b', type: 'people', vi: 'Phi-líp nhà truyền giáo', en: 'Philip the evangelist', amb: ['Phi-líp'] },
  ]);
  assert.equal(match('Phi-líp', two).namesakes, true);
  assert.equal(match('phi lip', two).namesakes, true);
  const cattle = buildIndex([{ id: 'ox', type: 'animals', vi: 'Bò', en: 'Ox' }, { id: 'bug', type: 'animals', vi: 'Bọ', en: 'Bug' }]);
  const r = match('bo', cattle);
  assert.equal(r.status, 'ambiguous');
  assert.equal(r.namesakes, false);
});

test('a real name from the English Bible is not corrected into another', () => {
  const index = buildIndex([{ id: 'jezebel', type: 'women', vi: 'Giê-sa-bên', en: 'Jezebel' }]);
  assert.equal(match('Jezebel', index, words).status, 'match');
  assert.ok(words.folded.size > 0);
  for (const other of ['Jesse', 'Jubal']) assert.notEqual(match(other, buildIndex([{ id: 'x', type: 'people', vi: 'X', en: 'Jessa' }, { id: 'y', type: 'people', vi: 'Y', en: 'Jabal' }]), words).status, 'match', other);
});
