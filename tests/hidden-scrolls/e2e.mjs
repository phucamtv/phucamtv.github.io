#!/usr/bin/env node
/*
 * Plays Hidden Scrolls in a real browser.
 *
 *   node tests/hidden-scrolls/e2e.mjs            # builds with hugo (or HUGO_BIN)
 *   SITE=public node tests/hidden-scrolls/e2e.mjs
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, build, serve, launch, challenge } from './browser.mjs';

const DATE = '2027-03-15';
const NOON = new Date(`${DATE}T12:00:00Z`);
const day = challenge(DATE);
const { server, url } = await serve(build());
const browser = await launch();
const results = [];

async function open({ viewport = { width: 390, height: 844 }, path = '/games/', init, time = NOON, context: extra = {} } = {}) {
  const context = await browser.newContext({ viewport, ...extra });
  /* web fonts are not under test */
  await context.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ body: '' }));
  if (init) await context.addInitScript(init);
  const page = await context.newPage();
  page.errors = [];
  page.films = [];               // film requests
  page.on('request', r => r.url().endsWith('.mp4') && page.films.push(r.url()));
  page.on('pageerror', e => page.errors.push(e.message));
  await page.clock.install({ time });
  await page.goto(url + path);
  return page;
}

async function check(name, run) {
  try {
    await run();
    results.push(true);
    console.log(`  ✓ ${name}`);
  } catch (e) {
    results.push(false);
    console.log(`  ✗ ${name}\n${e.stack}`);
  }
}

const screen = (page, name) => page.waitForSelector(`#hs[data-screen="${name}"]`);
const saved = (page, key = 'hs-v1') => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
const overflow = page => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const answer = async (page, text) => {
  await page.fill('#hs-input', text);
  await page.press('#hs-input', 'Enter');
  await screen(page, 'revealed');
};
const next = async (page, to = 'asking') => {
  await page.click('[data-hs="next"]');
  await screen(page, to);
};
const start = async page => {
  await page.click('[data-hs="start"]');
  await screen(page, 'asking');
};

await check('a whole round: rare, common, wrong, skipped, timed out', async () => {
  const page = await open({ context: { permissions: ['clipboard-read', 'clipboard-write'] } });
  await start(page);
  assert.equal(await page.textContent('#hs-prompt'), day[0].vi);
  assert.ok(await page.evaluate(() => document.activeElement.id === 'hs-input'), 'the answer box has focus');
  assert.equal(await page.getAttribute('#hs-input', 'autocomplete'), 'off');

  const expected = [];
  for (let i = 0; i < 7; i++) {
    const { answers } = day[i];
    if (i === 3) { await answer(page, 'zzzz không có'); expected.push(0); }
    else if (i === 4) { await page.click('[data-hs="skip"]'); await screen(page, 'revealed'); expected.push(0); }
    else if (i === 5) { await page.clock.fastForward(26000); await screen(page, 'revealed'); expected.push(0); }
    else {
      const a = i % 2 ? answers[0] : answers.at(-1);
      await answer(page, a.vi);
      expected.push([50, 100, 200, 300, 500, 800][a.tier - 1]);
      assert.equal(await page.textContent('.hs-found h1 .hs-name'), a.vi);
      assert.equal(await page.textContent('.hs-found .hs-ref'), a.refVi);
      assert.equal(await page.getAttribute('.hs-found .hs-read', 'href'), a.url);
    }
    /* nothing moves on by itself, and the other answers can be explored */
    await page.clock.fastForward(60000);
    assert.equal(await page.getAttribute('#hs', 'data-screen'), 'revealed');
    await page.click('.hs-others > summary');
    assert.equal(await page.locator('.hs-answer').count(), answers.length);
    assert.equal(await overflow(page), 0);
    await next(page, i === 6 ? 'results' : 'asking');
  }

  const total = expected.reduce((a, b) => a + b, 0);
  assert.equal(await page.getAttribute('.hs-total b', 'data-count-to'), String(total));
  assert.equal(await page.locator('.hs-list li').count(), 7);

  await page.click('[data-hs="share"]');
  await page.waitForFunction(() => document.querySelector('#hs-shared').textContent.length > 0);
  const shared = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(shared, /^📜 Kho Báu Kinh Thánh #\d+\n/);
  assert.match(shared, /phucam\.tv\/games\/$/);
  for (const q of day) for (const a of q.answers) if (a.vi.length > 3) assert.ok(!shared.includes(a.vi), `shared text names ${a.vi}`);

  await page.click('.hs-list li:first-child button');
  await screen(page, 'review');
  await page.click('[data-hs="back"]');
  await screen(page, 'results');

  await page.click('.hs-results [data-hs="collection"]');
  await screen(page, 'treasury');
  assert.equal(await page.locator('.hs-treasury li.hs-card').count(), 4);
  await page.click('[data-hs="back"]');

  /* a finished day is restored, not replayed */
  await page.reload();
  await screen(page, 'results');
  assert.equal((await saved(page)).runs[DATE].answers.length, 7);
  assert.equal(await page.locator('#hs-input').count(), 0);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

await check('a refresh neither resets the clock nor allows a second answer', async () => {
  const page = await open();
  await start(page);
  const { deadline } = (await saved(page)).runs[DATE];
  await page.clock.fastForward(10000);
  await page.reload();
  await screen(page, 'asking');
  assert.equal((await saved(page)).runs[DATE].deadline, deadline);
  assert.ok(Number(await page.textContent('.hs-timer span')) <= 15);
  await answer(page, day[0].answers[0].vi);
  await page.reload();
  await screen(page, 'revealed');
  assert.equal(await page.locator('#hs-input').count(), 0);
  assert.equal((await saved(page)).runs[DATE].answers.length, 1);
  await page.context().close();
});

await check('time that ran out while the page was closed is a timeout', async () => {
  const page = await open();
  await start(page);
  await page.clock.fastForward(5000);
  await page.goto(url + '/kt/');
  await page.clock.fastForward(60000);
  await page.goto(url + '/games/');
  await screen(page, 'revealed');
  assert.equal((await saved(page)).runs[DATE].answers[0].outcome, 'timeout');
  await page.context().close();
});

await check('a second tab cannot answer again', async () => {
  const page = await open();
  await start(page);
  const other = await page.context().newPage();
  await other.clock.install({ time: NOON });
  await other.goto(url + '/games/');
  await screen(other, 'asking');
  await answer(page, day[0].answers[0].vi);
  await screen(other, 'revealed');
  assert.equal((await saved(page)).runs[DATE].answers.length, 1);
  await page.context().close();
});

await check('a tab that missed another tab cannot use up the next question', async () => {
  const page = await open();
  await start(page);
  /* move the record on behind this page's back: no storage event in the same tab */
  await page.evaluate(date => {
    const d = JSON.parse(localStorage.getItem('hs-v1'));
    const run = d.runs[date];
    run.answers.push({ q: run.q[0], outcome: 'skip', text: '', id: null, tier: null, points: 0 });
    run.i = 1;
    run.deadline = Date.now() + 25000;
    localStorage.setItem('hs-v1', JSON.stringify(d));
  }, DATE);
  await page.fill('#hs-input', 'câu cũ');
  await page.press('#hs-input', 'Enter');
  await page.waitForFunction(prompt => document.querySelector('#hs-prompt')?.textContent === prompt, day[1].vi);
  assert.equal((await saved(page)).runs[DATE].answers.length, 1);
  await page.context().close();
});

await check('a tab left open for days starts on the new day', async () => {
  const page = await open();
  await screen(page, 'ready');
  await page.clock.fastForward(72 * 3600 * 1000);
  await page.click('[data-hs="start"]');
  await page.waitForFunction(() => document.querySelector('.hs-eyebrow')?.textContent.includes('18'));
  await start(page);
  assert.equal(await page.textContent('#hs-prompt'), challenge('2027-03-18')[0].vi);
  assert.equal((await saved(page)).runs[DATE], undefined);
  await page.context().close();
});

await check('a name two answers share counts as the familiar one, and says so', async () => {
  const date = Object.keys(JSON.parse(readFileSync(join(ROOT, 'static/games/hidden-scrolls/data/schedule/2027-03.json'))));
  /* any day whose questions hold two answers with one name */
  let found;
  for (const d of date) {
    for (const [i, q] of challenge(d).entries()) {
      for (const n of q.answers.flatMap(a => a.amb || [])) {
        const both = q.answers.filter(a => [a.vi, ...(a.amb || [])].includes(n));
        if (!found && both.length > 1) found = { d, i, name: n, both };
      }
    }
  }
  assert.ok(found, 'March has such a day');
  const page = await open({ time: new Date(`${found.d}T12:00:00Z`) });
  await start(page);
  for (let i = 0; i < found.i; i++) { await page.click('[data-hs="skip"]'); await screen(page, 'revealed'); await next(page); }
  await answer(page, found.name);
  const got = (await saved(page)).runs[found.d].answers[found.i];
  assert.equal(got.outcome, 'correct');
  assert.equal(got.tier, Math.min(...found.both.map(a => a.tier)));
  assert.ok((await page.textContent('.hs-note')).includes(found.name));
  await page.context().close();
});

await check('the next button is on screen without scrolling, and Back closes the Treasury', async () => {
  const page = await open({ viewport: { width: 320, height: 640 }, init: () => localStorage.setItem('lib-fs', '4') });
  await start(page);
  await answer(page, day[0].answers[0].vi);
  await page.waitForTimeout(700);
  const box = await page.locator('[data-hs="next"]').boundingBox();
  assert.ok(box.y >= 0 && box.y + box.height <= 640, `next button at ${box.y}`);
  assert.ok(await page.locator('.hs-found blockquote mark').count() > 0, 'the answer is picked out in the verse');
  for (let i = 0; i < 6; i++) { await next(page); await page.click('[data-hs="skip"]'); await screen(page, 'revealed'); }
  await next(page, 'results');
  await page.click('.hs-results [data-hs="collection"]');
  await screen(page, 'treasury');
  await page.goBack();
  await screen(page, 'results');
  await page.context().close();
});

await check('the home page offers the result once today is played', async () => {
  const page = await open({ path: '/', init: () => localStorage.setItem('hs-v1', JSON.stringify({ v: 1, runs: { '2027-03-15': { q: ['a'], answers: [{}], i: 1 } } })) });
  assert.equal(await page.textContent('#hs-cta'), 'Xem kết quả hôm nay');
  await page.context().close();
});

await check('text typed but not sent is shown when the time runs out', async () => {
  const page = await open();
  await start(page);
  await page.fill('#hs-input', 'Phi-e-r');
  await page.clock.fastForward(26000);
  await screen(page, 'revealed');
  const got = (await saved(page)).runs['2027-03-15'].answers[0];
  assert.equal(got.outcome, 'timeout');
  assert.equal(got.points, 0);
  assert.ok((await page.textContent('.hs-miss')).includes('Phi-e-r'));
  await page.context().close();
});

await check('empty input does not use up the answer', async () => {
  const page = await open();
  await start(page);
  await page.press('#hs-input', 'Enter');
  assert.ok((await page.textContent('#hs-msg')).length > 0);
  assert.equal((await saved(page)).runs[DATE].answers.length, 0);
  await page.context().close();
});

await check('"my answer is also correct" records and offers an email', async () => {
  const page = await open();
  await start(page);
  await answer(page, 'zzzz');
  await page.click('[data-hs="appeal"]');
  assert.match(await page.getAttribute('#hs-appeal a', 'href'), /^mailto:contact@phucamtv\.com\?subject=/);
  assert.equal((await saved(page)).reports[0].text, 'zzzz');
  await page.context().close();
});

await check('English: interface, prompts, names and Vietnamese answers', async () => {
  const page = await open();
  await page.click('[data-hs="lang"][data-val="en"]');
  assert.equal(await page.textContent('#hs h1'), 'Hidden Scrolls');
  assert.equal(await page.getAttribute('#hs', 'lang'), 'en');
  await start(page);
  assert.equal(await page.textContent('#hs-prompt'), day[0].en);
  const a = day[0].answers.at(-1);
  await answer(page, a.vi);
  assert.equal(await page.textContent('.hs-found h1 .hs-name'), a.en);
  /* the verse, its numbering and the highlight are English too */
  assert.equal(await page.getAttribute('.hs-found blockquote', 'lang'), 'en');
  assert.ok(await page.locator('.hs-found blockquote mark').count() > 0);
  assert.ok((await page.textContent('.hs-found .hs-ref')).includes('World English Bible'));
  const viLetters = /[ăâđêôơư]/i;
  assert.ok(!viLetters.test(await page.textContent('.hs-found blockquote')), 'no Vietnamese verse');
  await page.reload();
  await screen(page, 'revealed');
  assert.equal(await page.getAttribute('#hs', 'lang'), 'en');
  await page.context().close();
});

await check('a new UTC day brings a new challenge and keeps the streak', async () => {
  const page = await open();
  await start(page);
  for (let i = 0; i < 7; i++) {
    await page.click('[data-hs="skip"]');
    await screen(page, 'revealed');
    await next(page, i === 6 ? 'results' : 'asking');
  }
  await page.clock.fastForward('13:00:00');
  await page.waitForSelector('#hs-next a');
  await page.click('#hs-next a');
  await screen(page, 'ready');
  assert.match(await page.textContent('.hs-stats'), /1/);
  await start(page);
  assert.equal(await page.textContent('#hs-prompt'), challenge('2027-03-16')[0].vi);
  await page.context().close();
});

await check('preview mode shows any date and leaves the real record alone', async () => {
  const page = await open({ path: '/games/?preview=2027-06-01' });
  await start(page);
  assert.equal(await page.textContent('#hs-prompt'), challenge('2027-06-01')[0].vi);
  assert.equal(await saved(page), null);
  assert.ok((await saved(page, 'hs-preview-v1')).runs['2027-06-01']);
  await page.context().close();
});

await check('without storage the game says so and still plays', async () => {
  const page = await open({ init: () => Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }) });
  await page.waitForSelector('.hs-note');
  await start(page);
  await answer(page, day[0].answers[0].vi);
  await next(page);
  assert.equal(await page.textContent('#hs-prompt'), day[1].vi);
  await page.context().close();
});

await check('damaged storage is ignored', async () => {
  const page = await open({ init: () => localStorage.setItem('hs-v1', '{not json') });
  await screen(page, 'ready');
  await start(page);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

await check('a failed download offers a retry', async () => {
  const context = await browser.newContext();
  let broken = true;
  await context.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ body: '' }));
  await context.route('**/data/index.json', r => broken ? r.abort() : r.continue());
  const page = await context.newPage();
  await page.clock.install({ time: NOON });
  await page.goto(url + '/games/');
  await page.waitForSelector('[data-hs="retry"]');
  broken = false;
  await page.click('[data-hs="retry"]');
  await screen(page, 'ready');
  await context.close();
});

await check('keyboard only: start, answer, next', async () => {
  const page = await open({ viewport: { width: 1440, height: 900 } });
  await screen(page, 'ready');
  await page.focus('[data-hs="start"]');
  await page.keyboard.press('Enter');
  await screen(page, 'asking');
  await page.keyboard.type(day[0].answers[0].vi);
  await page.keyboard.press('Enter');
  await screen(page, 'revealed');
  await page.focus('[data-hs="next"]');
  await page.keyboard.press('Enter');
  await screen(page, 'asking');
  await page.context().close();
});

for (const [width, height] of [[320, 640], [375, 812], [390, 844], [768, 1024], [1440, 900]]) {
  await check(`${width}×${height}, largest text: nothing scrolls sideways`, async () => {
    const page = await open({ viewport: { width, height }, init: () => localStorage.setItem('lib-fs', '4') });
    await screen(page, 'ready');
    assert.equal(await overflow(page), 0, 'welcome');
    await start(page);
    assert.equal(await overflow(page), 0, 'question');
    const box = await page.locator('#hs-input').boundingBox();
    assert.ok(box.y + box.height <= height, 'answer box on screen');
    assert.equal(await page.locator('.tabs').isVisible(), false, 'tabs make way for the keyboard');
    await answer(page, day[0].answers.at(-1).vi);
    assert.equal(await overflow(page), 0, 'discovery');
    await page.context().close();
  });
}

const resting = page => page.waitForSelector('.hs-intro[data-state="still"]', { timeout: 15000 });
const films = page => page.locator('.hs-intro video').count();

await check('the intro plays once, then rests on its still; the next visit does not replay it', async () => {
  const page = await open();
  await screen(page, 'ready');
  const where = () => Promise.all(['.hs-intro', '#hs h1', '[data-hs="start"]'].map(s => page.locator(s).boundingBox()));
  const before = await where();
  await page.waitForFunction(() => document.querySelector('.hs-intro video')?.currentTime > 0.3);
  assert.ok(await page.evaluate(() => {
    const v = document.querySelector('.hs-intro video');
    return v.muted && v.playsInline && !v.loop && document.activeElement !== v;
  }), 'muted, inline, once, without the focus');
  await resting(page);
  assert.equal(await films(page), 0);
  assert.deepEqual(await where(), before, 'nothing moved');
  assert.match(page.films[0], /\/lamb\.[0-9a-f]{64}\.mp4$/);

  page.films.length = 0;
  await page.reload();
  await screen(page, 'ready');
  await resting(page);
  assert.equal(page.films.length, 0, 'the film is not even fetched');
  assert.ok(await page.locator('.hs-intro img').isVisible());

  const replay = page.locator('[data-hs="replay"]');
  assert.equal(await replay.getAttribute('aria-label'), 'Xem lại đoạn phim mở đầu');
  assert.ok((await replay.boundingBox()).height >= 48);
  await replay.click();
  await page.waitForFunction(() => document.querySelector('.hs-intro video')?.currentTime > 0.3);
  /* a redraw keeps the same film going, and a round drops it */
  await page.click('[data-hs="lang"][data-val="en"]');
  assert.equal(await films(page), 1);
  await start(page);
  assert.equal(await page.locator('video').count(), 0);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

await check('reduced motion, a failed film or no JavaScript: the still picture', async () => {
  const calm = await open({ context: { reducedMotion: 'reduce' } });
  await screen(calm, 'ready');
  await resting(calm);
  assert.equal(calm.films.length, 0);
  assert.equal(await calm.locator('[data-hs="replay"]').isVisible(), false);
  assert.ok(await calm.locator('.hs-intro img').isVisible());
  await calm.context().close();

  const broken = await open({ init: () => { HTMLMediaElement.prototype.play = () => Promise.reject(new Error('blocked')); } });
  await screen(broken, 'ready');
  await resting(broken);
  assert.equal(await films(broken), 0);
  assert.ok(await broken.locator('.hs-intro img').isVisible());
  assert.deepEqual(broken.errors, []);
  await broken.context().close();

  const plain = await open({ context: { javaScriptEnabled: false } });
  assert.ok(await plain.locator('.hs-intro img').isVisible());
  assert.equal(await plain.locator('video, [data-hs="replay"]:visible').count(), 0);
  assert.equal(plain.films.length, 0);
  await plain.context().close();
});

await check('the game is reachable from the navigation and the home page', async () => {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 860 }]) {
    const page = await open({ viewport, path: '/' });
    const nav = viewport.width < 900 ? '.tabs' : '.mainnav';
    assert.equal(await page.locator('.promo a.btn').getAttribute('href'), '/games/');
    await page.click(`${nav} a[href="/games/"]`);
    await screen(page, 'ready');
    assert.equal(await page.getAttribute(`${nav} a[href="/games/"]`, 'aria-current'), 'page');
    assert.match(await page.getAttribute('meta[property="og:image"]', 'content'), /og\.png$/);
    await page.context().close();
  }
});

await browser.close();
server.close();
const failedCount = results.filter(r => !r).length;
console.log(failedCount ? `\n${failedCount} failed` : `\nAll ${results.length} checks passed.`);
process.exit(failedCount ? 1 : 0);
