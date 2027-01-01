/* Shared by the browser checks: build the site, serve it, drive Chromium. */
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdtempSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(fileURLToPath(import.meta.url), '..', '..', '..');
/* Playwright is not a dependency of the site; a global install is found too */
export const { chromium } = createRequire(import.meta.url)('playwright');

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.mp4': 'video/mp4' };

/* SITE=dir reuses a build */
export function build() {
  if (process.env.SITE) return process.env.SITE;
  const out = mkdtempSync(join(tmpdir(), 'hs-site-'));
  const r = spawnSync(process.env.HUGO_BIN || 'hugo', ['--minify', '--destination', out], { cwd: ROOT, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`hugo build failed\n${r.error?.message ?? r.stdout + r.stderr}`);
  return out;
}

export function serve(dir) {
  return new Promise(resolve => {
    const server = createServer((req, res) => {
      let file = join(dir, normalize(decodeURIComponent(req.url.split('?')[0])));
      if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
      if (!existsSync(file)) { res.statusCode = 404; return res.end(); }
      res.setHeader('content-type', MIME[extname(file)] || 'application/octet-stream');
      createReadStream(file).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}` }));
  });
}

/* A page stuck in a loop hangs page.evaluate for good, so the whole run has a limit. */
export function launch(limit = 180000) {
  setTimeout(() => {
    console.error(`Gave up after ${limit / 1000} s: a page is probably stuck.`);
    process.exit(1);
  }, limit).unref();
  const proxy = process.env.HTTPS_PROXY;
  return chromium.launch(proxy ? { proxy: { server: proxy, bypass: '127.0.0.1,localhost' } } : {});
}

const data = path => JSON.parse(readFileSync(join(ROOT, 'static/games/hidden-scrolls/data', path), 'utf8'));

/* What a given day asks, with the accepted answers from the most common to the rarest. */
export function challenge(date) {
  return data(`schedule/${date.slice(0, 7)}.json`)[date].map(([id, tiers]) => {
    const q = data(`q/${id}.json`);
    const answers = q.entities.filter(e => tiers[e.id]).map(e => ({ ...e, tier: tiers[e.id] })).sort((a, b) => a.tier - b.tier);
    return { id, vi: q.vi, en: q.en, answers };
  });
}

/* a name only one of the question's answers goes by */
export const typed = answer => answer.vi;
