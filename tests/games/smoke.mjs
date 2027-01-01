#!/usr/bin/env node
/*
 * Opens every game on a phone-sized screen and makes one move in each.
 * Fails on a script error, a broken same-site request, or a script from
 * /games/js/ (pages must load the fingerprinted build in /games/build/).
 *
 *   node tests/games/smoke.mjs                  # builds with hugo (or HUGO_BIN)
 *   SITE=public node tests/games/smoke.mjs
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, build, serve, launch } from '../hidden-scrolls/browser.mjs';
import * as ttv from '../../static/games/js/games/type-the-verse.js';
import * as ss from '../../static/games/js/games/scripture-scramble.js';
import { SECONDS } from '../../static/games/js/games/who-said-it.js';
import { wordCount, playable } from '../../static/games/js/kit/verses.js';
import { slide } from '../../static/games/js/tao-the/logic.js';

const count = (page, selector) => page.locator(selector).count();

/* Gõ Lại Câu Gốc, all three levels. The answers come from the page's own data. */
async function typeTheVerse(page) {
  const status = () => page.textContent('.ttv-status');
  const verses = await page.evaluate(() => JSON.parse(document.getElementById('game-data').textContent));
  /* the verse on screen; in the hard level its reference is inside a sentence */
  const shown = async key => {
    const line = await page.textContent('.ttv-reference');
    const verse = verses.find(v => line === v[key] || line.endsWith(`: ${v[key]}`));
    assert.ok(verse, `unknown reference ${line}`);
    return verse;
  };
  const level = id => page.locator(`#level button[data-level="${id}"]`).tap();
  /* Telex and VNI: Enter while a word is being composed only ends the word */
  const composingEnter = async selector => {
    await page.locator(selector).dispatchEvent('keydown', { key: 'Enter', isComposing: true });
    await page.locator(selector).dispatchEvent('keydown', { key: 'Enter', keyCode: 229 });
  };

  const focused = () => page.evaluate(() => document.activeElement.className || document.activeElement.tagName);
  /* does leaving the page now ask first? */
  const asks = () => page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })));

  /* the page around the game: sound, leaving, restarting */
  assert.equal(await asks(), false);
  await page.locator('#gh-sound').tap();
  assert.equal(await page.textContent('#gh-sound'), 'Âm thanh: tắt');
  assert.equal(await page.evaluate(() => localStorage.getItem('bq:muted')), 'true');
  await page.locator('#gh-sound').tap();
  await page.locator('.ttv-blank-input').first().focus();
  await page.keyboard.press('Tab');
  assert.equal(await asks(), false);
  await page.keyboard.press('a');
  assert.equal(await asks(), true);
  await page.locator('#gh-restart').tap();
  assert.equal(await asks(), false);
  assert.ok((await page.locator('.ttv-blank-input').evaluateAll(all => all.map(i => i.value))).every(v => !v));

  /* normal: one wrong check, then every blank right */
  await page.locator('.ttv-blank-input').first().fill('a');
  await composingEnter('.ttv-blank-input >> nth=-1');
  assert.equal(await status(), '');
  await page.locator('.ttv-check').tap();
  assert.match(await status(), /Đúng \d+ \/ \d+ chỗ/);
  const hints = await page.locator('.ttv-hint').allTextContents();
  const inputs = page.locator('.ttv-blank-input');
  for (const [n, hint] of hints.entries()) {
    if (hint) await inputs.nth(n).fill(hint.replace('→ ', '').normalize('NFD').toUpperCase());
  }
  await inputs.last().press('Enter');
  assert.match(await status(), /^Đúng cả/);
  assert.equal(await count(page, '.replay'), 1);
  assert.equal(await asks(), false);
  assert.equal(await focused(), 'btn fill replay');
  await page.keyboard.press('Enter');
  assert.equal(await focused(), 'ttv-blank-input');

  /* easy: word by word */
  await level('easy');
  const easy = await shown('ref');
  const word = await page.textContent('.ttv-prompt strong');
  await page.locator('.ttv-input').fill(word);
  await composingEnter('.ttv-input');
  assert.match(await status(), /^Từ 1 /);
  assert.equal(await page.inputValue('.ttv-input'), word);
  await page.locator('.ttv-input').press('Enter');
  assert.match(await status(), /^Từ 2 /);
  assert.ok(easy.text.startsWith(await page.textContent('.ttv-so-far')));
  while (!await count(page, '.replay')) {
    await page.locator('.ttv-input').fill(await page.textContent('.ttv-prompt strong'));
    await page.locator('.ttv-next').tap();
  }
  assert.equal(await page.textContent('.ttv-verse'), easy.text);
  assert.match(await page.textContent('.game-streak'), /đang có: 1 câu · Dài nhất: 1 câu/);

  /* hard: the whole verse from memory */
  await level('hard');
  const hard = await shown('ref');
  await page.locator('.ttv-memory').fill(hard.text);
  await composingEnter('.ttv-memory');
  assert.equal(await status(), '');
  await page.locator('.ttv-memory').press('Enter');
  assert.equal(await status(), 'Đúng từng chữ!');
  assert.equal(await page.evaluate(() => localStorage.getItem('bq:type-the-verse:streak:hard:vi')), '1');
  await page.locator('.replay').tap();
  assert.equal(await focused(), 'ttv-memory');
  await page.locator('.ttv-reveal').tap();
  assert.equal(await focused(), 'btn fill replay');

  /* English Bible: a new round, marked as English */
  await page.locator('#bible-lang button[data-lang="en"]').tap();
  const en = await shown('enRef');
  assert.equal(await page.getAttribute('.ttv-memory', 'lang'), 'en');
  await page.locator('.ttv-memory').fill(en.en);
  await page.locator('.ttv-check').tap();
  assert.equal(await status(), 'Đúng từng chữ!');
}

/* Gõ Nhanh: real keys, an input method, the clock, and what gets saved. */
async function speed(page) {
  const stored = key => page.evaluate(k => localStorage.getItem(k), key);
  await page.evaluate(() => localStorage.setItem('bq:speed-typer:highscore', '45'));
  await page.clock.install();
  await page.reload();
  await page.locator('.sp-word.current').waitFor();
  assert.equal(await page.textContent('[data-gb-old]'), ' · Kỷ lục cũ: 45 từ/phút (tiếng Anh)');

  const field = page.locator('.sp-field');
  const word = () => page.textContent('.sp-word.current');
  const bare = token => token.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  const tally = () => page.textContent('.sp-tally');
  const seconds = async () => Number(await page.textContent('.sp-timer span'));
  const level = id => page.locator(`#level button[data-level="${id}"]`).tap();

  /* the clock waits for the first letter */
  await page.clock.fastForward(5000);
  assert.equal(await seconds(), 60);
  await field.tap();

  /* real keys: a word, a wrong one, Backspace, double spaces */
  await field.pressSequentially(`${bare(await word())} `);
  assert.equal(await tally(), 'Đúng 1 · Sai 0');
  await field.pressSequentially('zzz  ');
  assert.equal(await tally(), 'Đúng 1 · Sai 1');
  /* marked by more than colour */
  assert.equal(await page.locator('.sp-word.sp-miss').evaluate(n => getComputedStyle(n).textDecorationLine), 'line-through');
  assert.equal(await page.locator('.sp-word.sp-right').evaluate(n => getComputedStyle(n).textDecorationLine), 'underline');
  const third = bare(await word());
  await field.pressSequentially(`${third}q`);
  await field.press('Backspace');
  await field.dispatchEvent('keydown', { key: 'Enter', isComposing: true });
  await field.dispatchEvent('keydown', { key: 'Enter', keyCode: 229 });
  assert.equal(await field.inputValue(), third);
  await field.press('Enter');
  assert.equal(await tally(), 'Đúng 2 · Sai 1');

  /* an input method, as Telex does it: the word changes shape while composed */
  const ime = await page.context().newCDPSession(page);
  const compose = text => ime.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length });
  await page.evaluate(() => {
    window.composed = 0;
    document.querySelector('.sp-field').addEventListener('compositionstart', () => window.composed++);
  });
  const target = bare(await word());
  const plain = target.normalize('NFD').replace(/\p{M}/gu, '');
  for (let i = 1; i <= plain.length; i++) await compose(plain.slice(0, i));
  await compose(target);
  assert.equal(await field.inputValue(), target);
  assert.equal(await tally(), 'Đúng 2 · Sai 1');
  await ime.send('Input.insertText', { text: target });
  await field.press(' ');
  assert.equal(await tally(), 'Đúng 3 · Sai 1');
  assert.equal(await field.inputValue(), '');

  /* a keyboard that composes across a space: graded at once, box left alone until the commit */
  const one = bare(await word());
  const two = bare(await page.textContent('.sp-word.current + .sp-word'));
  await compose(`${one} `);
  await compose(`${one} ${two.slice(0, 1)}`);
  assert.equal(await tally(), 'Đúng 4 · Sai 1');
  await compose(`${one} ${two}`);
  assert.equal(await field.inputValue(), `${one} ${two}`);
  await ime.send('Input.insertText', { text: `${one} ${two}` });
  await page.waitForFunction(value => document.querySelector('.sp-field').value === value, two);
  await field.press(' ');
  assert.equal(await tally(), 'Đúng 5 · Sai 1');
  assert.ok(await page.evaluate(() => window.composed) >= 2);

  /* several words at once (a suggestion); a pasted passage is refused */
  const next = await page.evaluate(() => {
    const all = [...document.querySelectorAll('.sp-word')];
    const at = all.findIndex(n => n.classList.contains('current'));
    return all.slice(at, at + 3).map(n => n.textContent);
  });
  await ime.send('Input.insertText', { text: `${next.join(' ')} ` });
  assert.equal(await tally(), 'Đúng 8 · Sai 1');
  const pasted = await field.evaluate(node => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text', 'một hai ba');
    return node.dispatchEvent(new ClipboardEvent('paste', { clipboardData, cancelable: true }));
  });
  assert.equal(pasted, false);

  /* hidden: the clock stops and the words are covered */
  await page.clock.fastForward(10000);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const stopped = await seconds();
  assert.ok(stopped <= 51);
  await page.clock.fastForward(600000);
  assert.equal(await seconds(), stopped);
  assert.equal(await page.isVisible('.sp-box'), false);
  assert.equal(await field.isVisible(), false);
  await page.evaluate(() => { delete document.hidden; });
  await page.locator('.sp-resume').tap();
  assert.equal(await page.evaluate(() => document.activeElement.className), 'sp-field');

  /* time runs out with a finished word still in the box */
  await field.pressSequentially(bare(await word()));
  await page.clock.fastForward(60000);
  await page.locator('.sp-big').waitFor();
  /* the result is in view and has the focus, not a button a late space would press */
  assert.equal(await page.evaluate(() => document.activeElement.className), 'sp-big');
  assert.ok(await page.locator('.sp-big').evaluate(n => n.getBoundingClientRect().top >= 0 && n.getBoundingClientRect().bottom <= innerHeight));
  assert.equal(await page.textContent('.sp-big'), '9 từ/phút');
  assert.match(await page.textContent('.sp-result[role="status"]'), /90% chính xác9 từ đúng1 từ sai/);
  assert.match(await page.textContent('.sp-best'), /Kỷ lục mới/);
  assert.equal(await count(page, '.sp-field'), 0);
  const records = async () => JSON.parse(await stored('bq:speed-typer:records'));
  assert.deepEqual(Object.keys(await records()), ['timed|normal|vi|1']);
  assert.equal((await records())['timed|normal|vi|1'].value, 9);

  /* again: ready to type; nothing right is no record */
  await page.locator('.replay').tap();
  assert.equal(await page.evaluate(() => document.activeElement.className), 'sp-field');
  assert.match(await page.textContent('.sp-game'), /Kỷ lục mức này: 9 từ\/phút/);
  await level('easy');
  await field.fill('zzz ');
  await page.clock.fastForward(30000);
  await page.locator('.sp-big').waitFor();
  assert.deepEqual(Object.keys(await records()), ['timed|normal|vi|1']);

  /* English: marked as such, its own record */
  await page.locator('#bible-lang button[data-lang="en"]').tap();
  assert.equal(await page.getAttribute('.sp-text', 'lang'), 'en');
  assert.equal(await field.getAttribute('lang'), 'en');
  await field.pressSequentially(`${await word()} ${await page.textContent('.sp-word.current + .sp-word')} `);
  assert.equal(await tally(), 'Đúng 2 · Sai 0');
  await page.clock.fastForward(30000);
  await page.locator('.sp-big').waitFor();
  assert.deepEqual(Object.keys(await records()), ['timed|normal|vi|1', 'timed|easy|en|1']);
  assert.equal(await stored('bq:speed-typer:highscore'), '45');

  /* small screens: words and box together above a keyboard, nothing sideways */
  await page.locator('#bible-lang button[data-lang="vi"]').tap();
  for (const [width, height] of [[390, 420], [320, 420]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => { document.documentElement.dataset.size = '3'; window.scrollTo(0, 0); });
    await field.evaluate(node => node.blur());
    await field.tap();
    await page.clock.runFor(500);
    const fit = await page.evaluate(() => {
      const edge = selector => document.querySelector(selector).getBoundingClientRect();
      return {
        under: edge('.sp-box').top - edge('.top').bottom,
        below: innerHeight - edge('.sp-field').bottom,
        wide: document.documentElement.scrollWidth - innerWidth,
        tabs: getComputedStyle(document.querySelector('.tabs')).display,
        font: parseFloat(getComputedStyle(document.querySelector('.sp-field')).fontSize),
      };
    });
    assert.ok(fit.under >= 0 && fit.below >= 0 && fit.wide <= 0 && fit.tabs === 'none' && fit.font >= 16, `${width}×${height}: ${JSON.stringify(fit)}`);
  }
}

/* every verse the build put in the page, in both languages */
function checkVerses(verses) {
  for (const [name, { ranges }] of Object.entries({ 'type-the-verse': ttv, 'scripture-scramble': ss })) {
    for (const [level, [fewest, most]] of Object.entries(ranges)) {
      const n = verses.filter(v => wordCount(v.text) >= fewest && wordCount(v.text) <= most).length;
      assert.ok(n >= 20, `${name}: only ${n} verses for ${level}`);
    }
  }
  assert.equal(playable(verses, ttv.ranges).length, verses.length);
  const bare = token => token.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  for (const verse of verses) {
    for (const text of [verse.text, verse.en]) {
      const chips = ss.chips(text);
      const words = text.split(/\s+/).filter(bare);
      assert.equal(chips.length, words.length, verse.ref);
      chips.forEach((chip, i) => {
        assert.match(chip, /^[\p{L}\p{M}\p{N}]+([-'’][\p{L}\p{M}\p{N}]+)*$/u, `${verse.ref}: ${chip}`);
        assert.equal(chip.toLowerCase(), bare(words[i]).toLowerCase(), verse.ref);
      });
    }
  }
}

/* Xáo Trộn Câu Gốc: place, return, a wrong order, solving, revealing, the clock. */
async function scramble(page) {
  await page.evaluate(() => localStorage.setItem('bq:scripture-scramble:highscore', '1'));
  await page.clock.install();
  await page.reload();
  const verses = await page.evaluate(() => JSON.parse(document.getElementById('game-data').textContent));
  checkVerses(verses);
  assert.equal(await page.textContent('[data-gb-bank]'), String(playable(verses, ss.ranges).length));
  assert.equal(await page.isHidden('[data-gb-old]'), true);

  const level = id => page.locator(`#level button[data-level="${id}"]`).tap();
  const status = () => page.textContent('.ss-status');
  const focused = () => page.evaluate(() => document.activeElement.className || document.activeElement.tagName);
  const onScreen = async lang => {
    const reference = await page.textContent('.ss-reference');
    const verse = verses.find(v => reference === (lang === 'en' ? v.enRef : v.ref));
    assert.ok(verse, `unknown reference ${reference}`);
    const text = lang === 'en' ? verse.en : verse.text;
    return { text, answer: ss.chips(text), words: wordCount(verse.text) };
  };
  const inRange = (words, id) => assert.ok(words >= ss.ranges[id][0] && words <= ss.ranges[id][1], `${id}: ${words} words`);
  /* taps the chips in this order; the chips are found by what they read */
  const tapAll = async words => {
    for (const word of words) {
      const chips = await page.locator('.ss-word:not([hidden])').allTextContents();
      await page.locator('.ss-word:not([hidden])').nth(chips.indexOf(word)).tap();
    }
  };
  const solved = async ({ text }) => {
    assert.equal(await status(), 'Đúng rồi!');
    assert.equal(await page.textContent('.ss-verse'), text);
    assert.equal(await count(page, '.ss-word'), 0);
    assert.equal(await focused(), 'btn fill replay');
  };

  /* normal: place and return one, then a wrong order, put right */
  let verse = await onScreen();
  inRange(verse.words, 'normal');
  assert.equal(await count(page, '.ss-timer'), 0);
  assert.notDeepEqual(await page.locator('.ss-word').allTextContents(), verse.answer);
  await tapAll([verse.answer[0]]);
  assert.equal(await count(page, '.ss-slot.filled'), 1);
  assert.equal(await focused(), 'ss-word');
  await page.locator('.ss-slot.filled').tap();
  assert.equal(await count(page, '.ss-slot.filled'), 0);
  assert.equal(await count(page, '.ss-word:not([hidden])'), verse.answer.length);
  assert.equal(await focused(), 'ss-word');

  const other = verse.answer.findIndex(w => w !== verse.answer[0]);
  const wrong = verse.answer.slice();
  [wrong[0], wrong[other]] = [wrong[other], wrong[0]];
  await tapAll(wrong);
  assert.match(await status(), /Chưa đúng: 2 từ/);
  assert.equal(await count(page, '.ss-slot.wrong'), 2);
  assert.equal(await focused(), 'ss-slot filled wrong');
  await page.keyboard.press('Enter'); // by keyboard: return the first wrong word
  await page.locator('.ss-slot.wrong').tap();
  await tapAll([verse.answer[0], verse.answer[other]]);
  await solved(verse);
  assert.match(await page.textContent('.game-streak'), /đang có: 0 câu · Dài nhất: 0 câu/);

  /* easy: a clean solve counts */
  await level('easy');
  verse = await onScreen();
  inRange(verse.words, 'easy');
  await tapAll(verse.answer);
  await solved(verse);
  assert.match(await page.textContent('.game-streak'), /đang có: 1 câu · Dài nhất: 1 câu/);

  /* hard: the clock stops and covers the words while the page is hidden */
  await level('hard');
  verse = await onScreen();
  inRange(verse.words, 'hard');
  const clock = () => page.textContent('.ss-timer span');
  const seconds = async () => (await clock()).split(':').reduce((m, s) => m * 60 + Number(s), 0);
  const limit = verse.answer.length * ss.SECONDS_PER_CHIP;
  assert.ok(await seconds() >= limit - 2);
  await tapAll(verse.answer.slice(0, 1));
  await page.clock.fastForward(10000);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const stopped = await seconds();
  assert.ok(stopped <= limit - 10);
  await page.clock.fastForward(600000);
  assert.equal(await seconds(), stopped);
  assert.equal(await page.isVisible('.ss-slots'), false);
  assert.equal(await page.isVisible('.ss-pool'), false);
  await page.evaluate(() => { delete document.hidden; });
  await page.locator('.ss-resume').tap();
  assert.equal(await page.isVisible('.ss-pool'), true);
  assert.ok(await seconds() >= stopped - 2);
  await page.clock.fastForward(limit * 1000);
  await page.locator('.ss-verse').waitFor();
  assert.equal(await status(), 'Hết giờ! Đây là đáp án.');
  assert.match(await page.textContent('.game-streak'), /đang có: 0 câu/);

  /* English Bible, and giving up */
  await page.locator('#bible-lang button[data-lang="en"]').tap();
  verse = await onScreen('en');
  assert.equal(await page.getAttribute('.ss-word >> nth=0', 'lang'), 'en');
  await tapAll(verse.answer);
  await solved(verse);
  await page.locator('.replay').tap();
  assert.equal(await focused(), 'ss-word');
  verse = await onScreen('en');
  await page.locator('.ss-reveal').tap();
  assert.match(await status(), /không tính điểm/);
  assert.equal(await page.textContent('.ss-verse'), verse.text);
  assert.equal(await page.evaluate(() => localStorage.getItem('bq:scripture-scramble:highscore')), '1');
}

const gameData = page => page.evaluate(() => JSON.parse(document.getElementById('game-data').textContent));

/* Ai Đã Nói?: right and wrong, a whole round and its record, the clock of the hard level. */
async function whoSaidIt(page) {
  await page.evaluate(() => localStorage.setItem('bq:who-said-it:highscore', '6'));
  await page.clock.install();
  await page.reload();
  const quotes = await gameData(page);
  const level = id => page.locator(`#level button[data-level="${id}"]`).tap();
  const focused = () => page.evaluate(() => document.activeElement.className || document.activeElement.tagName);
  const onScreen = async () => {
    const line = await page.textContent('blockquote');
    const found = quotes.find(q => line === `“${q.quote}”`);
    assert.ok(found, `unknown quote ${line}`);
    return found;
  };
  /* picks an option, right or not; returns the quote */
  const pick = async (rightly = true) => {
    const q = await onScreen();
    const names = await page.locator('.wsi-options button').allTextContents();
    assert.deepEqual([...names].sort(), [...q.options].sort());
    await page.locator('.wsi-options button').nth(names.findIndex(n => (n === q.answer) === rightly)).tap();
    return q;
  };
  assert.equal(await page.textContent('[data-gb-old]'), ' · Kỷ lục cũ: 6');
  assert.equal(await page.textContent('.game-record'), 'Mức này chưa có kỷ lục.');
  assert.equal(await page.isVisible('.wsi-timer'), false);
  assert.equal(await page.isVisible('.wsi-next'), false);

  let q = await pick();
  assert.equal(await page.textContent('.wsi-verdict'), 'Đúng rồi!');
  assert.equal(await page.textContent('.wsi-reference'), q.reference);
  assert.equal(await count(page, '.wsi-options .correct'), 1);
  assert.equal(await focused(), 'btn fill wsi-next');
  await page.keyboard.press('Enter'); // the next one, by keyboard
  assert.equal(await page.evaluate(() => document.activeElement.tagName), 'BLOCKQUOTE');

  q = await pick(false);
  assert.equal(await page.textContent('.wsi-verdict'), `Chưa đúng. Người nói: ${q.answer}.`);
  assert.equal(await count(page, '.wsi-options .wrong'), 1);
  assert.equal(await count(page, '.wsi-options .correct'), 1);
  for (let n = 3; n <= 8; n++) {
    await page.locator('.wsi-next').tap();
    assert.equal(await page.textContent('.game-round .note'), `Câu ${n} / 8`);
    await pick();
  }
  assert.equal(await page.textContent('.wsi-next'), 'Xem kết quả');
  await page.locator('.wsi-next').tap();
  assert.equal(await page.textContent('.wsi-feedback'), 'Bạn đúng 7 / 8 câu. Kỷ lục mới!');
  assert.equal(await page.textContent('.game-record'), 'Kỷ lục mức này: 7 câu đúng');
  assert.equal(await focused(), 'btn fill replay');
  const saved = () => page.evaluate(() => [localStorage.getItem('bq:who-said-it:highscore'), localStorage.getItem('bq:who-said-it:records')]);
  const [old, records] = await saved();
  assert.equal(old, '6');
  assert.equal(JSON.parse(records)['quiz|normal|vi|1'].value, 7);
  await page.locator('.replay').tap();
  assert.equal(await page.evaluate(() => document.activeElement.tagName), 'BLOCKQUOTE');
  assert.equal(await page.textContent('.game-record'), 'Kỷ lục mức này: 7 câu đúng');

  await level('easy');
  assert.equal(await page.textContent('.game-round .note'), 'Câu 1 / 5');
  assert.equal(await page.textContent('.game-record'), 'Mức này chưa có kỷ lục.');

  /* hard: the clock stops and covers the question while the page is hidden */
  await level('hard');
  const seconds = async () => Number(await page.textContent('.wsi-timer span'));
  assert.ok(await seconds() >= SECONDS - 2);
  await page.clock.fastForward(10000);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const stopped = await seconds();
  assert.ok(stopped <= SECONDS - 10);
  await page.clock.fastForward(600000);
  assert.equal(await seconds(), stopped);
  assert.equal(await page.isVisible('blockquote'), false);
  assert.equal(await page.isVisible('.wsi-options'), false);
  await page.evaluate(() => { delete document.hidden; });
  await page.locator('.wsi-resume').tap();
  assert.equal(await page.isVisible('.wsi-options'), true);
  await page.clock.fastForward(SECONDS * 1000);
  await page.locator('.wsi-verdict').waitFor();
  assert.match(await page.textContent('.wsi-verdict'), /^Hết giờ! Người nói: /);
  assert.equal(await count(page, '.wsi-options button:disabled'), 4);
}

/* Ghép Ý Nghĩa: a wrong pair, a whole round, the record, and by keyboard. */
async function parablePairs(page) {
  await page.evaluate(() => localStorage.setItem('bq:parable-pairs:highscore', '5'));
  await page.reload();
  const items = await gameData(page);
  const level = id => page.locator(`#level button[data-level="${id}"]`).tap();
  /* the meaning cards in the order of the item cards */
  const meanings = async () => {
    const titles = await page.locator('.pp-parable .pp-text').allTextContents();
    const shown = await page.locator('.pp-meaning .pp-text').allTextContents();
    return titles.map(title => {
      const item = items.find(i => i.title === title);
      const at = shown.indexOf(item.meaning);
      assert.ok(at >= 0, `no meaning for ${title}`);
      return page.locator('.pp-meaning').nth(at);
    });
  };
  const item = n => page.locator('.pp-parable').nth(n);
  const status = () => page.textContent('.pp-status');

  assert.equal(await page.textContent('[data-gb-old]'), ' · Kỷ lục cũ: 5');
  assert.equal(await page.textContent('[data-gb-drawn-n]'), '5');
  /* nothing in the markup says which goes with which */
  assert.equal(await count(page, '.pp-card[data-meaning], .pp-card[data-id], .pp-card[title]'), 0);

  let answers = await meanings();
  await answers[0].tap();
  assert.equal(await status(), 'Chạm một mục trước đã.');
  await item(0).tap();
  assert.equal(await item(0).getAttribute('aria-pressed'), 'true');
  await answers[1].tap();
  assert.equal(await status(), 'Chưa đúng, thử lại.');
  assert.equal(await count(page, '.pp-card.matched'), 0);
  for (const [n, meaning] of answers.entries()) {
    await item(n).tap();
    await meaning.tap();
    assert.equal(await count(page, '.pp-card.matched'), 2 * (n + 1));
  }
  assert.equal(await page.textContent('.pp-count'), '5 / 5');
  assert.equal(await count(page, '.pp-pip.filled'), 5);
  assert.match(await page.textContent('.pp-finish'), /Sai 1 lần\. Điểm: 4 \/ 5\. Kỷ lục mới!/);
  assert.equal(await page.textContent('.game-record'), 'Kỷ lục mức này: 4 điểm');
  assert.equal(await page.evaluate(() => document.activeElement.className), 'btn fill replay');
  assert.equal(await page.evaluate(() => localStorage.getItem('bq:parable-pairs:highscore')), '5');

  await page.locator('.replay').tap();
  assert.equal(await page.evaluate(() => document.activeElement.className), 'pp-card pp-parable');

  await level('easy');
  assert.equal(await count(page, '.pp-parable'), 3);
  answers = await meanings();
  for (const [n, meaning] of answers.entries()) {
    await item(n).press('Enter');
    await meaning.press('Enter');
    if (n < 2) assert.equal(await page.evaluate(() => document.activeElement.className), 'pp-card pp-parable');
  }
  assert.match(await page.textContent('.pp-finish'), /3 cặp, không sai lần nào/);
  assert.equal(await page.textContent('.game-record'), 'Kỷ lục mức này: 3 điểm');

  /* side by side, the right pairs are joined by lines */
  await level('hard');
  await page.setViewportSize({ width: 1000, height: 900 });
  answers = await meanings();
  assert.equal(answers.length, 7);
  await item(0).tap();
  await answers[0].tap();
  await page.locator('.pp-links path').waitFor({ state: 'attached' });
}

/* Tạo Thế 2048: a move, then Gợi ý — fetched only when asked for, once, with a retry. */
async function taoThe(page) {
  await page.locator('#tt.ready').waitFor();
  const saved = p => p.evaluate(() => JSON.parse(localStorage.getItem('taothe:save')));
  const moves = async () => (await saved(page)).moves;
  assert.equal(await moves(), 0);
  /* a new board can be stuck in one direction, not in all four */
  const move = async p => {
    const before = (await saved(p)).moves;
    for (const key of ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown']) {
      await p.keyboard.press(key);
      if ((await saved(p)).moves > before) return;
    }
    assert.fail('no arrow key moved a tile');
  };
  await move(page);

  const fetched = [];
  const watch = p => p.on('request', r => { if (r.url().includes('tao-the-hint')) fetched.push(new URL(r.url())); });
  watch(page);
  await page.waitForLoadState('networkidle');
  assert.equal(fetched.length, 0, 'the hint was fetched before it was asked for');
  const button = p => p.locator('[data-do="hint"]');
  /* asks, and checks that the arrow and the words are a move the board allows */
  const ask = async p => {
    await button(p).tap();
    await p.locator('.tt-hint:not([data-dir="none"])').waitFor();
    const dir = await p.getAttribute('.tt-hint', 'data-dir');
    const { tiles } = await saved(p);
    assert.ok(slide(tiles, dir, 1000).moved, `the hint ${dir} moves nothing`);
    const word = { left: 'Sang trái', right: 'Sang phải', up: 'Lên trên', down: 'Xuống dưới' }[dir];
    assert.equal(await p.textContent('.tt-hint b'), word);
    await p.waitForFunction(text => document.querySelector('.tt-live').textContent === text, `Gợi ý: ${word.toLowerCase()}.`);
    return dir;
  };
  const before = await saved(page);
  await ask(page);
  await ask(page);
  assert.equal(fetched.length, 1, 'the hint is fetched once');
  assert.match(fetched[0].pathname, /^\/games\/build\/tao-the-hint\.[0-9a-f]{64}\.js$/);
  assert.deepEqual(await saved(page), before, 'a hint changes nothing');
  assert.ok((await button(page).boundingBox()).height >= 48);

  /* the next move takes it away; by keyboard too */
  await move(page);
  assert.equal(await page.isVisible('.tt-hint'), false);
  await button(page).press('Enter');
  await page.locator('.tt-hint:not([data-dir="none"])').waitFor();

  /* in the largest text on a narrow phone nothing runs off the side */
  await page.setViewportSize({ width: 320, height: 700 });
  await page.evaluate(() => { document.documentElement.dataset.size = '3'; });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sideways scroll at 320px');

  /* not over a question, and not on a finished game */
  await page.evaluate(() => {
    const game = JSON.parse(localStorage.getItem('taothe:save'));
    localStorage.setItem('taothe:save', JSON.stringify({ ...game, score: 4, status: 'playing' }));
  });
  await page.reload();
  await page.locator('#tt.ready').waitFor();
  await page.locator('[data-do="restart"]').tap();
  assert.equal(await button(page).getAttribute('aria-disabled'), 'true');
  await button(page).dispatchEvent('click');
  await page.locator('[data-do="cancel"]').tap();
  assert.equal(await button(page).getAttribute('aria-disabled'), 'false');
  assert.equal(await page.isVisible('.tt-hint'), false);
  assert.equal(fetched.length, 1);

  /* a failed fetch says so, and the next tap tries again; on a page of its own, whose failed
     request is meant */
  const flaky = await page.context().newPage();
  const errors = [];
  flaky.on('pageerror', e => errors.push(e.message));
  await flaky.route('**/tao-the-hint.*', r => (r.request().url().includes('?again=') ? r.continue() : r.abort()));
  await flaky.goto(page.url());
  await flaky.locator('#tt.ready').waitFor();
  await button(flaky).tap();
  await flaky.locator('.tt-hint[data-dir="none"]').waitFor();
  assert.match(await flaky.textContent('.tt-hint b'), /Chưa tải được gợi ý/);
  await ask(flaky);
  await flaky.close();

  /* without WebAssembly there is no button, and the game plays on */
  const plain = await page.context().newPage();
  plain.on('pageerror', e => errors.push(e.message));
  watch(plain);
  await plain.addInitScript(() => { delete globalThis.WebAssembly; });
  await plain.goto(page.url());
  await plain.locator('#tt.ready').waitFor();
  assert.equal(await button(plain).isVisible(), false);
  await move(plain);
  await plain.close();
  assert.equal(fetched.length, 1);
  assert.deepEqual(errors, []);
}

/* One entry per game: its bundle name, and a move that must change something.
   A new game in content/games/ needs one here. */
const CHECKS = {
  'hidden-scrolls': ['hidden-scrolls', async page => {
    await page.locator('#hs[data-screen="ready"] [data-hs="start"]').tap();
    await page.locator('#hs[data-screen="asking"] #hs-input').waitFor();
  }],
  'books-builder': ['books-builder', async page => {
    await page.locator('.bbq[data-screen="hub"] .bbq-cta').tap();
    await page.locator('.bbq[data-screen="station"]').waitFor();
  }],
  'tao-the-2048': ['tao-the', taoThe],
  'type-the-verse': ['type-the-verse', typeTheVerse],
  'scripture-scramble': ['scripture-scramble', scramble],
  'speed-typer': ['speed-typer', speed],
  'who-said-it': ['who-said-it', whoSaidIt],
  'parable-pairs': ['parable-pairs', parablePairs],
};

/* Kho Báu is the section page itself; the rest are the pages under it */
function games() {
  const dir = join(ROOT, 'content/games');
  const pages = readdirSync(dir, { recursive: true }).filter(f => f.endsWith('.md') && !f.endsWith('_index.md')).map(f => {
    const front = readFileSync(join(dir, f), 'utf8').split(/^---$/m)[1] || '';
    const name = front.match(/^slug:\s*["']?([^"'\s]+)/m)?.[1] || f.replace(/([\\/]index)?\.md$/, '');
    return { name, path: `/games/${name}/`, draft: /^draft:\s*true/m.test(front) };
  });
  return [{ name: 'hidden-scrolls', path: '/games/' }, ...pages];
}

const { server, url } = await serve(build());
const browser = await launch();

async function visit({ name, path }) {
  const problems = [];
  if (!CHECKS[name]) return { name, problems: ['no check for this game in tests/games/smoke.mjs'] };
  const [bundle, play] = CHECKS[name];
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  context.setDefaultTimeout(10000);
  /* nothing outside the site (web fonts) is under test */
  await context.route(u => u.origin !== url, r => r.fulfill({ body: '' }));
  const page = await context.newPage();
  const scripts = [];
  const local = u => u.startsWith(url);
  page.on('pageerror', e => problems.push(`page error: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
  page.on('requestfailed', r => { if (local(r.url())) problems.push(`request failed: ${r.url()}`); });
  page.on('response', r => { if (local(r.url()) && r.status() >= 400) problems.push(`${r.status()} ${r.url()}`); });
  page.on('request', r => { if (local(r.url()) && r.resourceType() === 'script') scripts.push(new URL(r.url()).pathname); });
  try {
    await page.goto(url + path);
    await play(page);
    await page.waitForLoadState('networkidle');
  } catch (e) {
    problems.push(e.message);
  }
  for (const s of scripts) if (s.startsWith('/games/js/')) problems.push(`unfingerprinted script: ${s}`);
  const built = new RegExp(`^/games/build/${bundle}\\.[0-9a-f]{64}\\.js$`);
  if (!scripts.some(s => built.test(s))) problems.push(`did not load /games/build/${bundle}.<hash>.js`);
  await context.close();
  return { name, problems };
}

const known = games();
const list = known.filter(g => !g.draft);
const results = await Promise.all(list.map(visit));
for (const name of Object.keys(CHECKS)) {
  if (!known.some(g => g.name === name)) results.push({ name, problems: ['checked here but not in content/games/'] });
}
await browser.close();
server.close();

for (const { name, problems } of results) {
  console.log(problems.length ? `  ✗ ${name}\n      ${problems.join('\n      ')}` : `  ✓ ${name}`);
}
const failed = results.filter(r => r.problems.length).length;
console.log(failed ? `\n${failed} of ${results.length} games failed` : `\nAll ${results.length} games passed.`);
process.exit(failed ? 1 : 0);
