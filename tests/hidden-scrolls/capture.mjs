#!/usr/bin/env node
/*
 * Screenshots at the four target sizes and a recorded round, into
 * docs/hidden-scrolls/. Needs Playwright, hugo (or HUGO_BIN) and the network
 * for web fonts.
 *
 *   node tests/hidden-scrolls/capture.mjs
 */
import { mkdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, build, serve, launch, challenge } from './browser.mjs';

const DATE = '2027-03-15';
const NOON = new Date(`${DATE}T12:00:00Z`);
const day = challenge(DATE);
const out = join(ROOT, 'docs/hidden-scrolls');
const shots = join(out, 'screenshots');
rmSync(shots, { recursive: true, force: true });
mkdirSync(shots, { recursive: true });

const { server, url } = await serve(build());
const browser = await launch();

const screen = (page, name) => page.waitForSelector(`#hs[data-screen="${name}"]`);
async function snap(page, name) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1400);                       // let the reveal settle
  await page.screenshot({ path: join(shots, `${name}.png`) });
}
async function round(page, { pause = 0, take } = {}) {
  const wait = () => page.waitForTimeout(pause);
  await screen(page, 'ready');
  await take?.('welcome');
  await wait();
  await page.click('[data-hs="start"]');
  await screen(page, 'asking');
  await take?.('question');
  for (let i = 0; i < 7; i++) {
    const { answers } = day[i];
    await wait();
    if (i === 3) await page.click('[data-hs="skip"]');
    else {
      const text = i === 2 ? 'không nhớ' : (i % 2 ? answers[0] : answers.at(-1)).vi;
      if (pause) await page.locator('#hs-input').pressSequentially(text, { delay: 90 });
      else await page.fill('#hs-input', text);
      await page.press('#hs-input', 'Enter');
    }
    await screen(page, 'revealed');
    if (i === 0) await take?.('discovery');
    if (i === 2) await take?.('miss');
    await page.waitForTimeout(pause * 2);
    await page.click('[data-hs="next"]');
    await screen(page, i === 6 ? 'results' : 'asking');
  }
  await take?.('results');
  await page.waitForTimeout(pause * 3);
  await page.click('.hs-results [data-hs="collection"]');
  await screen(page, 'treasury');
  await take?.('treasury');
  await page.waitForTimeout(pause * 2);
}

for (const [width, height] of [[375, 812], [390, 844], [768, 1024], [1440, 900]]) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  await page.clock.install({ time: NOON });
  await page.goto(`${url}/games/`);
  await round(page, { take: name => snap(page, `${width}x${height}-${name}`) });
  if (width === 390) {
    await page.goto(`${url}/`);
    await snap(page, `${width}x${height}-home`);
  }
  await context.close();
}

/* English: the screens whose text comes from the other Bible */
{
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  await page.clock.install({ time: NOON });
  await page.goto(`${url}/games/`);
  await page.click('[data-hs="lang"][data-val="en"]');
  await page.evaluate(() => scrollTo(0, 0));
  await round(page, { take: name => ['welcome', 'discovery', 'miss'].includes(name) && snap(page, `390x844-en-${name}`) });
  await context.close();
}

const context = await browser.newContext({ viewport: { width: 390, height: 844 }, recordVideo: { dir: out, size: { width: 390, height: 844 } } });
const page = await context.newPage();
await page.clock.install({ time: NOON });
await page.goto(`${url}/games/`);
await page.evaluate(() => document.fonts.ready);
await round(page, { pause: 900 });
const video = page.video();
await context.close();
renameSync(await video.path(), join(out, 'walkthrough.webm'));

await browser.close();
server.close();
console.log('Wrote', shots, 'and walkthrough.webm');
