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

const count = (page, selector) => page.locator(selector).count();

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
  'tao-the-2048': ['tao-the', async page => {
    await page.locator('#tt.ready').waitFor();
    const moves = () => page.evaluate(() => JSON.parse(localStorage.getItem('taothe:save')).moves);
    assert.equal(await moves(), 0);
    /* a new board can be stuck in one direction, not in all four */
    for (const key of ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown']) {
      await page.keyboard.press(key);
      if (await moves()) return;
    }
    assert.fail('no arrow key moved a tile');
  }],
  'type-the-verse': ['type-the-verse', async page => {
    await page.locator('.ttv-blank-input').first().fill('a');
    await page.locator('.ttv-check').tap();
    assert.notEqual(await page.textContent('.ttv-status'), '');
  }],
  'scripture-scramble': ['scripture-scramble', async page => {
    await page.locator('.ss-word').first().tap();
    assert.equal(await count(page, '.ss-slot.filled'), 1);
  }],
  'speed-typer': ['speed-typer', async page => {
    await page.locator('.sp-char.active').waitFor();
    await page.keyboard.press('a');
    assert.equal(await count(page, '.sp-char.correct, .sp-char.wrong'), 1);
  }],
  'who-said-it': ['who-said-it', async page => {
    await page.locator('#wsi-options button').first().tap();
    assert.notEqual(await page.textContent('#wsi-feedback'), '');
  }],
  'parable-pairs': ['parable-pairs', async page => {
    const first = page.locator('.pp-parable').first();
    const meaning = await first.getAttribute('data-meaning');
    await first.tap();
    await page.locator(`.pp-meaning[data-meaning=${JSON.stringify(meaning)}]`).first().tap();
    assert.equal(await count(page, '.pp-card.matched'), 2);
  }],
};

/* Kho Báu is the section page itself; the rest are the pages under it */
function games() {
  const dir = join(ROOT, 'content/games');
  const pages = readdirSync(dir).filter(f => f.endsWith('.md') && f !== '_index.md').map(f => {
    const front = readFileSync(join(dir, f), 'utf8').split(/^---$/m)[1] || '';
    const name = front.match(/^slug:\s*["']?([^"'\s]+)/m)?.[1] || f.slice(0, -3);
    return { name, path: `/games/${name}/`, draft: /^draft:\s*true/m.test(front) };
  }).filter(g => !g.draft);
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

const list = games();
const results = await Promise.all(list.map(visit));
for (const name of Object.keys(CHECKS)) {
  if (!list.some(g => g.name === name)) results.push({ name, problems: ['checked here but not in content/games/'] });
}
await browser.close();
server.close();

for (const { name, problems } of results) {
  console.log(problems.length ? `  ✗ ${name}\n      ${problems.join('\n      ')}` : `  ✓ ${name}`);
}
const failed = results.filter(r => r.problems.length).length;
console.log(failed ? `\n${failed} of ${results.length} games failed` : `\nAll ${results.length} games passed.`);
process.exit(failed ? 1 : 0);
