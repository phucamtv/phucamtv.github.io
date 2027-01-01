#!/usr/bin/env node
/*
 * Compiles a game's rules from Blood to WebAssembly.
 *
 *   node tools/blood/build.mjs parable-pairs     # needs Blood, clang and wasm-ld
 *
 * Tests tools/blood/<game>/, builds it and writes static/games/js/wasm/<game>.js, which is
 * committed: the site builds and deploys without Blood. tests/games/wasm.test.mjs fails
 * when that file is older than its source.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SOURCES = fileURLToPath(new URL('.', import.meta.url));
export const OUT = fileURLToPath(new URL('../../static/games/js/wasm/', import.meta.url));

export const games = () => readdirSync(SOURCES, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name);

/* of everything that goes into the module; its tests do not */
export function sourceHash(game) {
  const hash = createHash('sha256');
  const dir = join(SOURCES, game);
  for (const file of readdirSync(dir).filter(f => f.endsWith('.blood') && !f.endsWith('_tests.blood')).sort()) {
    hash.update(`${file}\n${readFileSync(join(dir, file), 'utf8')}\n`);
  }
  return hash.digest('hex');
}

function build(game) {
  const cwd = join(SOURCES, game);
  const blood = (...args) => execFileSync(process.env.BLOOD || 'blood', args, {
    cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, BLOOD_CPU: '-mno-simd128' }, // for phones without WebAssembly SIMD
  });
  const version = blood('--version').match(/\d+\.\d+\.\d+/)[0];
  const tmp = mkdtempSync(join(tmpdir(), 'blood-'));
  try {
    console.log(blood('test').trim().split('\n').pop());
    const wasm = join(tmp, 'game.wasm');
    blood('build', `${game.replaceAll('-', '_')}.root`, '--emit', 'cdylib', '--target', 'wasm32-unknown-unknown', '-o', wasm);
    const bytes = readFileSync(wasm);
    writeFileSync(join(OUT, `${game}.js`), `/* Made by tools/blood/build.mjs with Blood ${version}. Do not edit.
   source ${sourceHash(game)} */
export default '${bytes.toString('base64')}';
`);
    console.log(`${game}: ${bytes.length} bytes of WebAssembly`);
  } finally {
    rmSync(tmp, { recursive: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const wanted = process.argv.slice(2);
  if (!wanted.length || wanted.some(g => !games().includes(g))) {
    console.error(`usage: node tools/blood/build.mjs <${games().join(' | ')}>`);
    process.exit(2);
  }
  wanted.forEach(build);
}
