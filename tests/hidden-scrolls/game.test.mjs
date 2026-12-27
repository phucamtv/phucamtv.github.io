import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TIERS, pointsFor, empiricalTiers, MIN_SAMPLE } from '../../static/games/js/hidden-scrolls/rarity.js';
import { START, utcDate, addDays, challengeNumber, isDate, msToNext, scheduleDate } from '../../static/games/js/hidden-scrolls/challenge.js';
import {
  QUESTION_MS, createStore, parseData, emptyData, newRun, phase, remaining, startQuestion, record, advance,
  scoreOf, rarestOf, bestScore, streak, activeDate, discover, isDone,
} from '../../static/games/js/hidden-scrolls/state.js';
import { shareText, MAX_SCORE } from '../../static/games/js/hidden-scrolls/share.js';

const ids = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7'];
const correct = (tier, id = `e${tier}`) => ({ outcome: 'correct', id, tier, text: id });
const memoryStorage = () => {
  const m = new Map();
  return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
};
function play(run, tiers, now = 1000) {
  for (const tier of tiers) {
    startQuestion(run, now);
    record(run, run.i, tier ? correct(tier) : { outcome: 'wrong', text: 'x' }, now + 1);
    advance(run, now + 2);
    now += 10;
  }
  return run;
}

test('points per tier and the daily maximum', () => {
  assert.deepEqual(TIERS.map(t => t.points), [50, 100, 200, 300, 500, 800]);
  assert.equal(MAX_SCORE, 5600);
  assert.equal(pointsFor(null), 0);
  assert.equal(scoreOf(play(newRun('2027-01-01', ids, 0), [6, 6, 6, 6, 6, 6, 6])), 5600);
  assert.equal(scoreOf(play(newRun('2027-01-01', ids, 0), [1, 0, 2, 0, 3, 0, 4])), 650);
});

test('days are UTC and numbered from the first challenge', () => {
  assert.equal(utcDate(Date.parse('2027-01-01T23:59:59Z')), '2027-01-01');
  assert.equal(utcDate(Date.parse('2027-01-02T06:59:59+07:00')), '2027-01-01');
  assert.equal(challengeNumber(START), 1);
  assert.equal(challengeNumber(addDays(START, 41)), 42);
  assert.equal(msToNext(Date.parse('2027-01-01T23:00:00Z')), 3600000);
  assert.ok(isDate('2027-02-28'));
  for (const bad of ['2027-02-30', '27-1-1', '', null, 'x']) assert.ok(!isDate(bad), String(bad));
});

test('past the end of the schedule the stored days repeat', () => {
  assert.equal(scheduleDate('2027-01-05', '2027-01-01', '2027-01-10'), '2027-01-05');
  assert.equal(scheduleDate('2027-01-11', '2027-01-01', '2027-01-10'), '2027-01-01');
  assert.equal(scheduleDate('2026-12-31', '2027-01-01', '2027-01-10'), '2027-01-10');
});

test('the deadline is set once and survives a reload', () => {
  const store = createStore('k', memoryStorage());
  store.update(d => { d.runs.x = startQuestion(newRun('x', ids, 0), 1000); });
  assert.equal(store.read().runs.x.deadline, 1000 + QUESTION_MS);
  store.update(d => startQuestion(d.runs.x, 9000));
  assert.equal(store.read().runs.x.deadline, 1000 + QUESTION_MS);
  assert.equal(remaining(store.read().runs.x, 11000), 15000);
});

test('a clock turned back buys no extra time', () => {
  const run = startQuestion(newRun('x', ids, 0), 100000);
  assert.equal(remaining(run, 99000), QUESTION_MS, 'a small correction is allowed');
  assert.equal(remaining(run, 0), 0);
  assert.equal(record(run, 0, correct(6), 0).outcome, 'timeout');
});

test('an answer after the deadline is a timeout worth nothing', () => {
  const run = startQuestion(newRun('x', ids, 0), 0);
  const a = record(run, 0, correct(6), QUESTION_MS);
  assert.equal(a.outcome, 'timeout');
  assert.equal(a.points, 0);
  assert.equal(a.id, null);
});

test('one answer per question', () => {
  const run = startQuestion(newRun('x', ids, 0), 0);
  assert.ok(record(run, 0, correct(1), 1));
  assert.equal(record(run, 0, correct(6), 2), null);
  startQuestion(run, 3);
  assert.equal(record(run, 0, correct(6), 4), null);
  assert.equal(run.answers.length, 1);
  assert.equal(phase(run), 'revealed');
});

test('phases of a round', () => {
  const run = newRun('x', ids, 0);
  assert.equal(phase(undefined), 'ready');
  assert.equal(phase(run), 'ready');
  startQuestion(run, 0);
  assert.equal(phase(run), 'asking');
  record(run, 0, correct(2), 1);
  assert.equal(phase(run), 'revealed');
  advance(run, 2);
  assert.equal(phase(run), 'ready');
  advance(run, 3);
  assert.equal(run.i, 1, 'advancing twice does not skip a question');
  play(run, [1, 1, 1, 1, 1, 1]);
  assert.equal(phase(run), 'results');
  assert.ok(isDone(run));
});

test('rarest discovery and personal best', () => {
  const data = emptyData();
  data.runs.a = play(newRun('a', ids, 0), [1, 3, 5, 2, 0, 0, 0]);
  data.runs.b = startQuestion(newRun('b', ids, 0), 0);
  assert.equal(rarestOf(data.runs.a).tier, 5);
  assert.equal(bestScore(data), 850);
  assert.equal(rarestOf(data.runs.b), null);
});

test('streak counts consecutive finished days', () => {
  const data = emptyData();
  const done = date => { data.runs[date] = play(newRun(date, ids, 0), [0, 0, 0, 0, 0, 0, 0]); };
  assert.equal(streak(data, '2027-03-01'), 0);
  done('2027-02-27'); done('2027-02-28');
  assert.equal(streak(data, '2027-03-01'), 2, 'today not played yet');
  done('2027-03-01');
  assert.equal(streak(data, '2027-03-01'), 3);
  assert.equal(streak(data, '2027-03-02'), 3);
  assert.equal(streak(data, '2027-03-03'), 0, 'a missed day ends it');
});

test("yesterday's unfinished round can be completed for an hour", () => {
  const data = emptyData();
  data.runs['2027-01-01'] = startQuestion(newRun('2027-01-01', ids, 0), 1000);
  assert.equal(activeDate(data, '2027-01-02', 2000), '2027-01-01');
  assert.equal(activeDate(data, '2027-01-02', 1000 + 3600000), '2027-01-02');
  assert.equal(activeDate(data, '2027-01-03', 2000), '2027-01-03');
});

test('the Treasury keeps the first day of discovery', () => {
  const data = emptyData();
  discover(data, 'moses', '2027-01-01');
  discover(data, 'moses', '2027-05-05');
  assert.equal(data.found.moses, '2027-01-01');
});

test('unreadable or unavailable storage does not break the game', () => {
  for (const junk of ['', 'null', '[]', '{', '"x"', '{"v":9}']) assert.deepEqual(parseData(junk), emptyData());
  assert.deepEqual(parseData('{"v":1,"runs":{"a":5,"b":{}}}').runs, {});

  const refusing = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); }, removeItem() {} };
  for (const storage of [null, refusing]) {
    const store = createStore('k', storage);
    assert.equal(store.persistent, false);
    store.update(d => { d.lang = 'en'; });
    assert.equal(store.read().lang, 'en');
  }

  let full = false;
  const quota = memoryStorage();
  const set = quota.setItem;
  quota.setItem = (k, v) => { if (full) throw new Error('quota'); set(k, v); };
  const store = createStore('k', quota);
  store.update(d => { d.lang = 'vi'; });
  full = true;
  store.update(d => { d.lang = 'en'; });
  assert.equal(store.persistent, false);
  assert.equal(store.read().lang, 'en', 'what could not be saved is still remembered');
});

test('the shared result names no answer', () => {
  const run = play(newRun('x', ids, 0), [1, 2, 3, 4, 6, 0, 5]);
  const text = shareText({ run, number: 42, streak: 12, lang: 'vi' });
  assert.equal(text, '📜 Kho Báu Kinh Thánh #42\n🟢 🟡 🔵 🟣 💎 🔴 🟠\n1.950 / 5.600 điểm\n🔥 12 ngày liên tiếp\nphucam.tv/games/');
  assert.doesNotMatch(shareText({ run, number: 1, streak: 0, lang: 'en' }), /e1|e6|🔥/);
});

test('player statistics can re-rank only with enough answers', () => {
  const editorial = { a: 1, b: 3, c: 6 };
  assert.deepEqual(empiricalTiers(editorial, { c: MIN_SAMPLE - 1 }), editorial);
  assert.deepEqual(empiricalTiers(editorial), editorial);
  const ranked = empiricalTiers(editorial, { a: 20, b: 40, c: 940 });
  assert.equal(ranked.c, 1);
  assert.equal(ranked.a, 3);
  assert.equal(ranked.b, 6);
});
