import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, createPrefs } from '../../static/games/js/kit/store.js';
import { createScores, createStreak } from '../../static/games/js/kit/scores.js';
import { createRunner } from '../../static/games/js/kit/runner.js';
import { pickVerse, playable, inLanguage } from '../../static/games/js/kit/verses.js';
import { createCountdown } from '../../static/games/js/kit/clock.js';
import { shuffle } from '../../static/games/js/kit/random.js';

function storage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return { map, getItem: k => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)) };
}
const broken = {
  getItem() { throw new Error('SecurityError'); },
  setItem() { throw new Error('QuotaExceededError'); },
};
const fakeSound = () => {
  let muted = false;
  return { isMuted: () => muted, setMuted: v => { muted = v; } };
};
const record = (value, more = {}) => ({ mode: 'streak', level: 'easy', lang: 'vi', value, unit: 'câu', better: 'high', rules: 1, ...more });
const scoresFor = (game, s = storage()) => createScores(game, createStore(game, s));

test('store reads and writes the site\'s own keys', () => {
  const s = storage({ 'bq:who-said-it:highscore': '6' });
  const store = createStore('who-said-it', s);
  assert.equal(store.get('highscore', 0), 6);
  store.set('records', { a: 1 });
  assert.equal(s.map.get('bq:who-said-it:records'), '{"a":1}');
  assert.equal(store.get('nothing', 'x'), 'x');
});

test('corrupt JSON gives the fallback', () => {
  const store = createStore('g', storage({ 'bq:g:records': '{oops' }));
  assert.deepEqual(store.get('records', {}), {});
});

test('storage that throws keeps working in memory', () => {
  const store = createStore('g', broken);
  assert.equal(store.get('n', 3), 3);
  store.set('n', 4);
  assert.equal(store.get('n', 3), 4);
});

test('prefs: Vietnamese Bible and sound by default; changes are kept', () => {
  const s = storage();
  const prefs = createPrefs(s, fakeSound());
  assert.deepEqual([prefs.bibleLang, prefs.sound], ['vi', true]);
  prefs.bibleLang = 'en';
  assert.equal(createPrefs(s, fakeSound()).bibleLang, 'en');
  prefs.sound = false;
  assert.equal(prefs.sound, false);
});

test('prefs: unknown, corrupt or unavailable values fall back', () => {
  assert.equal(createPrefs(storage({ 'bq:bible-lang': '"fr"' }), fakeSound()).bibleLang, 'vi');
  assert.equal(createPrefs(storage({ 'bq:bible-lang': '{' }), fakeSound()).bibleLang, 'vi');
  const prefs = createPrefs(broken, fakeSound());
  assert.equal(prefs.bibleLang, 'vi');
  prefs.bibleLang = 'en';
  assert.equal(prefs.bibleLang, 'en');
});

test('scores: only a better result replaces a record', () => {
  const scores = scoresFor('g');
  assert.equal(scores.submit(record(3)).isNew, true);
  assert.equal(scores.submit(record(2)).isNew, false);
  assert.equal(scores.best(record(0)).value, 3);
  scores.submit(record(9, { mode: 'time', better: 'low' }));
  scores.submit(record(12, { mode: 'time', better: 'low' }));
  scores.submit(record(7, { mode: 'time', better: 'low' }));
  assert.equal(scores.best(record(0, { mode: 'time' })).value, 7);
});

test('scores: level, language, mode and rules are never compared with each other', () => {
  const scores = scoresFor('g');
  scores.submit(record(5));
  for (const other of [{ level: 'hard' }, { lang: 'en' }, { mode: 'time' }, { rules: 2 }]) {
    assert.equal(scores.best(record(0, other)), null, JSON.stringify(other));
    assert.equal(scores.submit(record(1, other)).isNew, true);
  }
  assert.equal(scores.best(record(0)).value, 5);
});

test('scores: corrupt or unavailable storage does not break', () => {
  for (const raw of ['{oops', '[1]', '7', 'null', '{"streak|easy|vi|1":"x"}']) {
    const scores = scoresFor('g', storage({ 'bq:g:records': raw }));
    assert.equal(scores.best(record(0)), null, raw);
    assert.equal(scores.submit(record(2)).isNew, true, raw);
    assert.equal(scores.best(record(0)).value, 2, raw);
  }
  const scores = scoresFor('g', broken);
  assert.equal(scores.legacy(), null);
  scores.submit(record(2));
  assert.equal(scores.best(record(0)).value, 2);
});

test('old values are read as "kỷ lục cũ" and never changed', () => {
  const s = storage({ 'bq:who-said-it:highscore': '7' });
  const scores = scoresFor('who-said-it', s);
  assert.equal(scores.legacy(), 7);
  scores.submit(record(9));
  assert.equal(s.map.get('bq:who-said-it:highscore'), '7');
  assert.equal(scoresFor('who-said-it', storage({ 'bq:who-said-it:highscore': '"a"' })).legacy(), null);
});

test('the old value 1 of the two verse games is never shown', () => {
  for (const game of ['type-the-verse', 'scripture-scramble']) {
    assert.equal(scoresFor(game, storage({ [`bq:${game}:highscore`]: '1' })).legacy(), null);
  }
  assert.equal(scoresFor('parable-pairs', storage({ 'bq:parable-pairs:highscore': '1' })).legacy(), 1);
});

test('streak: clean rounds add up; a miss ends the run', () => {
  const s = storage();
  const pa = { store: createStore('g', s), scores: scoresFor('g', s) };
  const round = (opts = {}) => createStreak(pa, { level: 'easy', lang: 'vi', unit: 'câu', ...opts });

  const first = round();
  first.solve();
  first.solve(); // a round counts once
  round().solve();
  assert.deepEqual([round().current(), round().best()], [2, 2]);

  const missed = round();
  missed.miss();
  missed.solve();
  assert.deepEqual([missed.current(), missed.best()], [0, 2]);

  assert.equal(round({ level: 'hard' }).best(), 0);
  assert.equal(round({ lang: 'en' }).current(), 0);
  s.map.set('bq:g:streak:easy:vi', '"lots"');
  assert.equal(round().current(), 0);
});

const fakeGame = (log, name) => ({ pause: () => log.push(`pause ${name}`), destroy: () => log.push(`destroy ${name}`) });
const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
};

test('runner: a new round destroys the old one', async () => {
  const log = [];
  const runner = createRunner({ onError: () => log.push('error') });
  await runner.run(() => fakeGame(log, 'a'));
  runner.pause();
  await runner.run(async () => fakeGame(log, 'b'));
  assert.deepEqual(log, ['pause a', 'destroy a']);
});

test('runner: a mount that finishes late is destroyed and does not win', async () => {
  const log = [];
  const runner = createRunner({ onError: () => log.push('error') });
  const slow = deferred();
  let stillCurrent;
  const first = runner.run(isCurrent => { stillCurrent = isCurrent; return slow.promise; });
  await runner.run(async () => fakeGame(log, 'new'));
  assert.equal(stillCurrent(), false);
  slow.resolve(fakeGame(log, 'old'));
  await first;
  runner.pause();
  assert.deepEqual(log, ['destroy old', 'pause new']);
});

test('runner: sync and async mount errors are reported, stale ones are not', async t => {
  t.mock.method(console, 'error', () => {});
  const errors = [];
  const runner = createRunner({ onError: e => errors.push(e.message) });
  await runner.run(() => { throw new Error('sync'); });
  await runner.run(async () => { throw new Error('async'); });
  const slow = deferred();
  const stale = runner.run(() => slow.promise);
  await runner.run(async () => fakeGame([], 'ok'));
  slow.reject(new Error('stale'));
  await stale;
  assert.deepEqual(errors, ['sync', 'async']);
});

test('runner: a game mounted on a hidden page is paused; a throwing destroy is survived', async t => {
  t.mock.method(console, 'error', () => {});
  const log = [];
  const runner = createRunner({ onError: () => log.push('error'), isHidden: () => true });
  await runner.run(() => ({ pause: () => log.push('paused'), destroy: () => { throw new Error('boom'); } }));
  await runner.run(() => fakeGame(log, 'next'));
  assert.deepEqual(log, ['paused', 'pause next']);
});

test('verses: a level is a range of Vietnamese words, the same in English', () => {
  const short = { ref: 'Giăng 11:35', text: 'Đức Chúa Giê-su khóc.', enRef: 'John 11:35', en: 'jesus wept' };
  const long = { ref: 'x', text: Array(9).fill('lời').join(' '), enRef: 'y', en: 'word' };
  const ranges = { easy: [1, 4], normal: [5, 6], hard: [7, 8] };
  assert.equal(pickVerse([short, long], ranges, 'easy'), short);
  assert.throws(() => pickVerse([short, long], ranges, 'hard'), /No verse/);
  assert.deepEqual(playable([short, long], ranges), [short]);
  assert.deepEqual(inLanguage(short, 'vi'), { reference: 'Giăng 11:35', text: 'Đức Chúa Giê-su khóc.' });
  assert.deepEqual(inLanguage(short, 'en'), { reference: 'John 11:35', text: 'jesus wept' });
});

test('countdown: real time, stopped while paused, never below zero', () => {
  let t = 1000;
  const clock = createCountdown(10000, () => t);
  t += 3000;
  assert.equal(clock.left(), 7000);
  clock.pause();
  t += 60000;
  clock.pause(); // twice changes nothing
  assert.equal(clock.left(), 7000);
  clock.resume();
  t += 2000;
  clock.resume();
  assert.equal(clock.left(), 5000);
  t += 9000;
  assert.equal(clock.left(), 0);
});

test('shuffle returns a new order of the same items and leaves the list alone', () => {
  const list = [1, 2, 3, 4];
  assert.deepEqual(shuffle(list, () => 0), [2, 3, 4, 1]);
  assert.deepEqual(list, [1, 2, 3, 4]);
});
