import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, validate, parseQuestions, refInfo, CATEGORIES } from '../../scripts/hidden-scrolls/content.mjs';
import { extend, behind, PER_DAY } from '../../scripts/hidden-scrolls/schedule.mjs';
import { render, readSchedule, OUT } from '../../scripts/hidden-scrolls/build.mjs';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { START, addDays } from '../../static/games/js/hidden-scrolls/challenge.js';

const content = load();

test('the question bank has no errors', () => {
  assert.deepEqual(validate(content).errors, []);
});

test('at least 100 questions, in every category', () => {
  const live = content.questions.filter(q => q.status !== 'draft');
  assert.ok(live.length >= 100, `${live.length}`);
  for (const cat of CATEGORIES) assert.ok(live.some(q => q.cat === cat), cat);
});

test('the validator catches broken content', () => {
  const copy = structuredClone({ ...content, bible: undefined });
  copy.bible = content.bible;
  copy.questions[0].answers.push({ id: 'nobody', tier: 1, ref: null });
  copy.questions[1].en = '';
  copy.questions[2].answers[0].ref = 'Genesis 99:1';
  copy.entities.push({ ...copy.entities[0] });
  const errors = validate(copy).errors.join('\n');
  for (const part of ['nobody', copy.questions[1].id, 'Genesis 99:1', copy.entities[0].id]) assert.ok(errors.includes(part), part);
});

test('English verses follow the English numbering, and must show the answer', () => {
  const info = ref => refInfo(ref, content.bible, content.books, content.english);
  assert.equal(info('Jonah 2:1').en, 'Jonah 1:17');
  assert.equal(info('Isaiah 9:5').en, 'Isaiah 9:6');
  assert.ok(info('Isaiah 9:5').textEn.includes('Prince of Peace'));
  assert.ok(info('Galatians 5:22').textEn.includes('self-control'));
  const wrong = { ...content, english: { ...content.english, map: new Map([...content.english.map].filter(([ref]) => ref !== 'Jonah 2:1')) } };
  assert.ok(validate(wrong).errors.some(e => e.includes('en-verses.txt')));
});

test('no verse reaches the player with markup in it', () => {
  for (const q of content.questions) {
    const { entities } = JSON.parse(readFileSync(join(OUT, 'q', `${q.id}.json`), 'utf8'));
    for (const e of entities) assert.doesNotMatch(e.verse + e.verseEn, /<[a-z/]/i, `${q.id}: ${e.id}`);
  }
});

test('the same bank gives the same days', () => {
  const a = extend({}, content.questions, START, addDays(START, 20));
  const b = extend({}, content.questions, START, addDays(START, 20));
  assert.deepEqual(a, b);
});

test('a day has seven different questions from seven categories', () => {
  const days = extend({}, content.questions, START, addDays(START, 120));
  const cat = new Map(content.questions.map(q => [q.id, q.cat]));
  for (const [date, day] of Object.entries(days)) {
    assert.equal(new Set(day.map(d => d[0])).size, PER_DAY, date);
    assert.equal(new Set(day.map(d => cat.get(d[0]))).size, PER_DAY, date);
  }
});

test('questions do not come back within a week', () => {
  const days = Object.values(extend({}, content.questions, START, addDays(START, 90))).map(d => d.map(x => x[0]));
  days.forEach((day, i) => {
    for (const earlier of days.slice(Math.max(0, i - 6), i)) assert.deepEqual(day.filter(q => earlier.includes(q)), [], `day ${i + 1}`);
  });
});

test('days in the schedule change only when asked, and only from that day', () => {
  const published = extend({}, content.questions, START, addDays(START, 10));
  const changed = structuredClone(content.questions);
  for (const q of changed) q.answers = q.answers.map(a => ({ ...a, tier: 1 }));
  assert.deepEqual(extend(published, changed, START, addDays(START, 10)), published);
  const from = addDays(START, 5);
  const after = extend(published, changed, START, addDays(START, 10), from);
  for (const [date, day] of Object.entries(after)) {
    assert.deepEqual(day.map(d => d[0]), published[date].map(d => d[0]), date);
    if (date < from) assert.deepEqual(day, published[date], date);
    else assert.ok(day.every(([, tiers]) => Object.values(tiers).every(t => t === 1)), date);
  }
  assert.equal(behind(published, changed, addDays(START, 7)).length, 3);
  assert.equal(behind(after, changed, addDays(START, 7)).length, 0);
});

test('a retired question keeps its past days and is not picked again', () => {
  const published = extend({}, content.questions, START, addDays(START, 1));
  const [qid] = published[START][0];
  const bank = content.questions.map(q => q.id === qid ? { ...q, status: 'retired' } : q);
  const days = extend(published, bank, START, addDays(START, 60));
  assert.deepEqual(days[START], published[START]);
  for (const [date, day] of Object.entries(days)) if (date > addDays(START, 1)) assert.ok(day.every(d => d[0] !== qid), date);
  const { files } = render({ ...content, questions: bank }, published, addDays(START, 1));
  assert.ok(files[`q/${qid}.json`]);
});

test('removing a published answer or question is refused', () => {
  const published = extend({}, content.questions, START, addDays(START, 1));
  const [qid] = published[START][0];
  const without = { ...content, questions: content.questions.filter(q => q.id !== qid) };
  assert.throws(() => render(without, published, addDays(START, 1)), /no longer exists/);
});

test('the generated files are up to date', () => {
  const published = readSchedule();
  const end = Object.keys(published).sort().at(-1);
  const { files } = render(content, published, end);
  for (const [file, text] of Object.entries(files)) {
    assert.equal(readFileSync(join(OUT, file), 'utf8'), text, `${file} is stale: run node scripts/hidden-scrolls/build.mjs`);
  }
});

test('a question file parses', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hs-'));
  writeFileSync(join(dir, 'people.txt'), '[x] diff=2 ver=3\nvi: Câu hỏi\nen: Question\n1: a, b@John 1:1\n6: c\n');
  const { questions: [q], errors } = parseQuestions(dir);
  rmSync(dir, { recursive: true });
  assert.deepEqual(errors, []);
  assert.deepEqual([q.id, q.cat, q.diff, q.ver], ['x', 'people', 2, 3]);
  assert.deepEqual(q.answers.map(a => [a.id, a.tier, a.ref]), [['a', 1, null], ['b', 1, 'John 1:1'], ['c', 6, null]]);
});

test('every schedule day can be played from its files', () => {
  const published = readSchedule();
  const cache = new Map();
  const q = id => cache.get(id) || cache.set(id, new Set(JSON.parse(readFileSync(join(OUT, `q/${id}.json`), 'utf8')).entities.map(e => e.id))).get(id);
  for (const [date, day] of Object.entries(published)) {
    for (const [id, tiers] of day) for (const answer of Object.keys(tiers)) assert.ok(q(id).has(answer), `${date} ${id} ${answer}`);
  }
});
