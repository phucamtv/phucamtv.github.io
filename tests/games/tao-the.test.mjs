/* Gợi ý of Tạo Thế 2048: the WebAssembly built from tools/blood/tao-the/ against the rules the
   game really plays by, static/games/js/tao-the/logic.js. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REST_EVERY, SIZE, newGame, slide, spawn, step } from '../../static/games/js/tao-the/logic.js';
import { DEPTH, DIRS, createEngine, createHinter, depthFor, encode } from '../../static/games/js/tao-the/hint.js';

const seeded = seed => () => {
  seed = (seed * 48271) % 2147483647;
  return seed / 2147483647;
};

/* Tiles from rows of exponents, 0 for an empty cell. */
const tilesOf = rows => rows.flatMap((row, r) => row.map((e, c) => ({ id: r * SIZE + c + 1, value: 2 ** e, row: r, col: c, state: 'idle' })))
  .filter(t => t.value > 1);

/* Any board: `most` is the largest exponent, and a few exponents make many pairs. */
function randomTiles(rng, most) {
  const empty = rng() * 0.8;
  return tilesOf(Array.from({ length: SIZE }, () => Array.from({ length: SIZE }, () => (rng() < empty ? 0 : 1 + Math.floor(rng() * most)))));
}

/* how often logic.js spawns a 4, found by asking it */
const FOUR = (() => {
  let low = 0, high = 1;
  for (let i = 0; i < 50; i++) {
    const mid = (low + high) / 2;
    const draws = [0, mid];
    if (spawn([], 1, () => draws.shift()).value === 4) low = mid; else high = mid;
  }
  return low;
})();

/* The search written out plainly over logic.js: no tables, no memory, no shortcuts. */
function plain(leaf) {
  const after = (tiles, moves, depth) => {
    if (depth === 0) return leaf(tiles);
    if (moves % REST_EVERY === 0) return turn(tiles, moves, depth);
    const free = [];
    for (let row = 0; row < SIZE; row++) {
      for (let col = 0; col < SIZE; col++) {
        if (!tiles.some(t => t.state !== 'dying' && t.row === row && t.col === col)) free.push({ row, col });
      }
    }
    const with_ = (at, value) => turn([...tiles, { id: 999, value, state: 'new', ...at }], moves, depth);
    return free.reduce((sum, at) => sum + (1 - FOUR) * with_(at, 2) + FOUR * with_(at, 4), 0) / free.length;
  };
  const turn = (tiles, moves, depth) => Math.max(0, ...DIRS.map(dir => {
    const next = slide(tiles, dir, 1000);
    return next.moved ? after(next.tiles, moves + 1, depth - 1) : 0;
  }));
  return (tiles, moves, depth) => DIRS.map(dir => {
    const next = slide(tiles, dir, 1000);
    return next.moved ? after(next.tiles, moves + 1, depth - 1) : -Infinity;
  });
}

const engine = await createEngine();

test('a slide is the slide of logic.js, on any board', () => {
  const rng = seeded(1);
  for (let n = 0; n < 5000; n++) {
    const tiles = randomTiles(rng, n % 3 === 0 ? 3 : 15);
    const board = encode(tiles);
    DIRS.forEach((dir, i) => {
      const next = slide(tiles, dir, 1000);
      const [lo, hi] = encode(next.tiles);
      const expected = (BigInt(hi) << 32n) | BigInt(lo);
      assert.equal(engine.slide(board, i), expected, `${dir} of ${JSON.stringify(tiles.map(t => [t.row, t.col, t.value]))}`);
      assert.equal(next.moved, expected !== ((BigInt(board[1]) << 32n) | BigInt(board[0])));
    });
  }
});

test('the search is an expectimax over the rules of logic.js, resting moves included', () => {
  assert.ok(Math.abs(FOUR - 0.1) < 1e-9);
  const reference = plain(tiles => engine.evaluate(encode(tiles)));
  const rng = seeded(2);
  for (let n = 0; n < 90; n++) {
    const tiles = randomTiles(rng, n % 2 ? 4 : 10);
    if (!tiles.length) continue;
    /* every place in the rhythm of seven, at every depth */
    const moves = 7 * Math.floor(rng() * 100) + (n % REST_EVERY);
    const depth = 1 + (n % 3);
    const expected = reference(tiles, moves, depth);
    const { dir, scores } = engine.search(encode(tiles), moves, depth, 0, 0);
    scores.forEach((score, i) => {
      const same = expected[i] === -Infinity ? score === -Infinity : Math.abs(score - expected[i]) <= 1e-9 * Math.max(1, Math.abs(expected[i]));
      assert.ok(same, `board ${n}, ${DIRS[i]}, depth ${depth}, move ${moves}: ${score} not ${expected[i]}`);
    });
    const best = Math.max(...expected);
    assert.equal(dir, best === -Infinity ? DIRS.length : scores.indexOf(Math.max(...scores)));
  }
});

test('a resting move is searched as one', () => {
  const tiles = tilesOf([[1, 2, 3, 0], [2, 3, 4, 0], [0, 0, 0, 0], [0, 0, 0, 1]]);
  const resting = engine.search(encode(tiles), REST_EVERY - 1, 2, 0, 0).scores;
  const ordinary = engine.search(encode(tiles), REST_EVERY, 2, 0, 0).scores;
  assert.notDeepEqual(resting, ordinary);
});

test('the hint: a legal direction, the winning move at once, nothing on a stuck board', async () => {
  const hint = await createHinter();
  const game = (rows, more = {}) => ({ tiles: tilesOf(rows), moves: 40, endless: false, ...more });
  assert.equal(hint(game([[1, 2, 1, 2], [2, 1, 2, 1], [1, 2, 1, 2], [2, 1, 2, 1]])), null);
  /* only down moves anything */
  assert.equal(hint(game([[1, 2, 3, 4], [2, 3, 4, 5], [1, 2, 3, 4], [0, 0, 0, 0]])), 'down');
  const winning = game([[10, 1, 0, 0], [10, 2, 0, 0], [3, 4, 5, 6], [4, 5, 6, 7]]);
  assert.ok(slide(winning.tiles, hint(winning), 1000).merges.includes(2048));
  assert.ok(DIRS.includes(hint({ ...winning, endless: true })));
});

test('a crowded board is looked into further, unless the device is slow', () => {
  const few = tilesOf([[1, 2, 3, 4], [5, 6, 7, 7], [0, 0, 0, 0], [0, 0, 0, 0]]);
  const many = tilesOf([[1, 2, 3, 4], [5, 6, 7, 8], [0, 0, 0, 0], [0, 0, 0, 0]]);
  assert.equal(depthFor(few, 1), DEPTH);
  assert.equal(depthFor(many, 1), DEPTH + 1);
  assert.equal(depthFor(many, 200), DEPTH);
});

test('following the hint from a new board builds a large tile', async () => {
  const hint = await createHinter();
  const rng = seeded(3);
  let state = newGame(0, 1, rng);
  while (state.status === 'playing') {
    const dir = hint(state);
    const next = step(state, dir, rng);
    assert.ok(next, `${dir} is not a legal move after ${state.moves}`);
    state = next.state;
  }
  assert.ok(state.found >= 1024, `only reached ${state.found}`);
});
