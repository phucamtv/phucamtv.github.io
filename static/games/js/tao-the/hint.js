/* Gợi ý of Tạo Thế 2048: which way to slide. The search is WebAssembly, written in Blood
   (tools/blood/tao-the/), over the rules of logic.js. This file is built on its own and fetched
   at the first tap (main.js), with the bytes inside it, so the two are never from different
   versions. DOM-free. */
import rules from '../wasm/tao-the.js';
import { loadWasm } from '../kit/wasm.js';
import { WIN_VALUE } from './logic.js';

/* in the order of the numbers of hint.blood */
export const DIRS = ['left', 'up', 'right', 'down'];
/* chains of new tiles less likely than this are not followed */
const CUTOFF = 0.0001;

/* Moves looked ahead: always DEPTH, and one more on a crowded board (CROWDED or more kinds of
   tile), where it counts. The deeper search costs some ten times the first, so a phone that
   needed more than SLOW_MS for the first keeps its answer. */
export const DEPTH = 4;
const CROWDED = 8;
const SLOW_MS = 25;

/* The board as hint.blood reads it: 4 bits a cell, the exponent of its tile, in two halves. */
export function encode(tiles) {
  let lo = 0, hi = 0;
  for (const t of tiles) {
    if (t.state === 'dying') continue;
    const cell = t.row * 4 + t.col;
    const bits = Math.min(Math.log2(t.value), 15) << (4 * (cell % 8));
    if (cell < 8) lo |= bits; else hi |= bits;
  }
  return [lo >>> 0, hi >>> 0];
}

export async function createEngine() {
  const wasm = await loadWasm(rules);
  const alloc = bytes => {
    const at = wasm.blood_alloc(bytes, 16) >>> 0;
    if (!at) throw new Error('out of WebAssembly memory');
    return at;
  };
  const engine = alloc(wasm.tao_size());
  const scores = alloc(4 * 8);
  wasm.tao_init(engine);
  return {
    /* dir is a number of DIRS, or DIRS.length when nothing can move */
    search([lo, hi], moves, depth, goal, cutoff = CUTOFF) {
      const dir = wasm.tao_search(engine, lo, hi, moves, depth, goal, cutoff, scores, 4);
      return { dir, scores: Array.from(new Float64Array(wasm.memory.buffer, scores, 4)) };
    },
    /* the two below are what the tests check against logic.js */
    slide: ([lo, hi], dir) => BigInt.asUintN(64, wasm.tao_slide(engine, lo, hi, dir)),
    evaluate: ([lo, hi]) => wasm.tao_eval(engine, lo, hi),
  };
}

/* how far to look on this board, for a device that took `ms` for DEPTH moves */
export function depthFor(tiles, ms) {
  const kinds = new Set(tiles.filter(t => t.state !== 'dying').map(t => t.value)).size;
  return kinds >= CROWDED && ms <= SLOW_MS ? DEPTH + 1 : DEPTH;
}

/* Returns the function that takes a game and answers a direction of DIRS, or null. */
export async function createHinter(now = () => performance.now()) {
  const engine = await createEngine();
  return state => {
    const board = encode(state.tiles);
    const goal = state.endless ? 0 : Math.log2(WIN_VALUE);
    const search = depth => engine.search(board, state.moves, depth, goal).dir;
    const start = now();
    let dir = search(DEPTH);
    const depth = depthFor(state.tiles, now() - start);
    if (depth > DEPTH) dir = search(depth);
    return DIRS[dir] ?? null;
  };
}
