import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { games, sourceHash, OUT } from '../../tools/blood/build.mjs';

for (const game of games()) {
  test(`${game}: the WebAssembly was built from the Blood source as it is now`, async () => {
    const file = readFileSync(join(OUT, `${game}.js`), 'utf8');
    assert.equal(file.match(/source ([0-9a-f]{64})/)?.[1], sourceHash(game), `run: node tools/blood/build.mjs ${game}`);
    const { default: base64 } = await import(join(OUT, `${game}.js`));
    const module = new WebAssembly.Module(Buffer.from(base64, 'base64'));
    assert.deepEqual(WebAssembly.Module.imports(module), []);
  });
}
