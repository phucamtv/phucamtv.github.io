#!/usr/bin/env node
/*
 * Renders the picture shown when phucam.tv/games/ is shared.
 * Needs Playwright and the network (for the site's two fonts).
 *
 *   node scripts/hidden-scrolls/og.mjs
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { ROOT } from './content.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const art = join(ROOT, 'static/games/hidden-scrolls/art');
const landscape = `data:image/svg+xml;base64,${readFileSync(join(art, 'landscape.svg')).toString('base64')}`;

const html = `<!DOCTYPE html><html lang="vi"><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Alegreya:ital,wght@0,800;1,500&family=Be+Vietnam+Pro:wght@600&display=block" rel="stylesheet">
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{width:1200px;height:630px;background:#14321F;display:flex;align-items:center;gap:44px;padding:0 48px}
img{width:640px;height:360px;flex:none;box-shadow:0 18px 50px rgba(0,0,0,.45)}
h1{font:800 76px/1.12 Alegreya,serif;color:#FBF4E1}
em{display:block;margin-top:14px;font:italic 500 38px Alegreya,serif;color:#E6C070}
p{margin-top:28px;font:600 25px/1.5 'Be Vietnam Pro',sans-serif;color:#D0C5A6}
b{display:block;margin-top:28px;color:#FBF4E1}
</style>
<img src="${landscape}" alt="">
<div><h1>Kho Báu<br>Kinh Thánh</h1><em>Hidden Scrolls</em><p>Bảy câu đố Kinh Thánh mỗi ngày<b>phucam.tv/games</b></p></div>`;

const proxy = process.env.HTTPS_PROXY;
const browser = await chromium.launch(proxy ? { proxy: { server: proxy } } : {});
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
const fonts = await page.evaluate(() => [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family));
if (!fonts.length) throw new Error('The web fonts did not load; refusing to draw the picture in a fallback font.');
await page.screenshot({ path: join(art, 'og.png') });
await browser.close();
console.log('og.png drawn with', [...new Set(fonts)].join(', '));
