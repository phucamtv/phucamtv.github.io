/* Pure game rules: no DOM, no sound. A tile is {id, value, row, col, state},
   state being idle | new | merged | dying. */

export const SIZE = 4;
export const WIN_VALUE = 2048;
export const MAX_UNDOS = 3;
/* every seventh move rests: no new tile */
export const REST_EVERY = 7;

export const settle = tiles => tiles.filter(t => t.state !== 'dying').map(t => ({ ...t, state: 'idle' }));

const toGrid = tiles => {
  const grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
  for (const t of tiles) if (t.state !== 'dying') grid[t.row][t.col] = t;
  return grid;
};

/* the i-th cell of a line, counted from the edge the tiles move towards */
const cellAt = (dir, line, i) => {
  if (dir === 'left') return [line, i];
  if (dir === 'right') return [line, SIZE - 1 - i];
  if (dir === 'up') return [i, line];
  return [SIZE - 1 - i, line];
};

export function slide(input, dir, nextId) {
  const grid = toGrid(settle(input));
  const tiles = [], merges = [];
  let gained = 0, moved = false;

  for (let line = 0; line < SIZE; line++) {
    const queue = [];
    for (let i = 0; i < SIZE; i++) {
      const [r, c] = cellAt(dir, line, i);
      if (grid[r][c]) queue.push(grid[r][c]);
    }
    for (let i = 0, slot = 0; i < queue.length; slot++) {
      const [row, col] = cellAt(dir, line, slot);
      const a = queue[i], b = queue[i + 1];
      if (b && b.value === a.value) {
        const value = a.value * 2;
        tiles.push({ ...a, row, col, state: 'dying' }, { ...b, row, col, state: 'dying' });
        tiles.push({ id: nextId++, value, row, col, state: 'merged' });
        merges.push(value);
        gained += value;
        moved = true;
        i += 2;
      } else {
        if (a.row !== row || a.col !== col) moved = true;
        tiles.push({ ...a, row, col, state: 'idle' });
        i += 1;
      }
    }
  }
  return { tiles, merges, gained, moved, nextId };
}

export function spawn(tiles, id, rng = Math.random) {
  const grid = toGrid(tiles), free = [];
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (!grid[r][c]) free.push([r, c]);
  if (!free.length) return null;
  const [row, col] = free[Math.floor(rng() * free.length)];
  return { id, value: rng() < 0.1 ? 4 : 2, row, col, state: 'new' };
}

export function canMove(tiles) {
  const grid = toGrid(tiles);
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const t = grid[r][c];
      if (!t) return true;
      if (c + 1 < SIZE && grid[r][c + 1]?.value === t.value) return true;
      if (r + 1 < SIZE && grid[r + 1][c]?.value === t.value) return true;
    }
  }
  return false;
}

export const maxValue = tiles => tiles.reduce((m, t) => (t.state !== 'dying' && t.value > m ? t.value : m), 0);

export function newGame(best = 0, startId = 1, rng = Math.random) {
  const tiles = [];
  let nextId = startId;
  for (let i = 0; i < 2; i++) {
    const t = spawn(tiles, nextId, rng);
    tiles.push(t);
    nextId++;
  }
  return { tiles, nextId, score: 0, best, moves: 0, status: 'playing', endless: false, undos: MAX_UNDOS, history: [], found: maxValue(tiles) };
}

/* Returns {state, event} for a legal move, or null. */
export function step(s, dir, rng = Math.random) {
  if (s.status !== 'playing') return null;
  const res = slide(s.tiles, dir, s.nextId);
  if (!res.moved) return null;

  const moves = s.moves + 1;
  const rested = moves % REST_EVERY === 0;
  let { tiles, nextId } = res;
  if (!rested) {
    const t = spawn(tiles, nextId, rng);
    if (t) { tiles = [...tiles, t]; nextId++; }
  }
  const score = s.score + res.gained;
  const won = !s.endless && res.merges.some(v => v >= WIN_VALUE);
  const over = !won && !canMove(tiles);

  return {
    state: {
      ...s, tiles, nextId, score, moves,
      best: Math.max(s.best, score),
      status: won ? 'won' : over ? 'over' : 'playing',
      history: [...s.history, { tiles: settle(s.tiles), score: s.score, moves: s.moves }].slice(-MAX_UNDOS),
      found: Math.max(s.found, maxValue(tiles)),
    },
    event: { merges: res.merges, gained: res.gained, rested, won, over },
  };
}

export function undo(s) {
  const prev = s.history[s.history.length - 1];
  if (!prev || s.undos <= 0 || s.status === 'won') return null;
  return { ...s, ...prev, status: 'playing', undos: s.undos - 1, history: s.history.slice(0, -1) };
}

/* A saved game is used only if every part of it makes sense. */
export function parseSave(o) {
  const isInt = v => Number.isInteger(v) && v >= 0;
  const tilesOk = list => {
    if (!Array.isArray(list) || !list.length) return false;
    const cells = new Set(), ids = new Set();
    return list.every(t => {
      if (!t || !isInt(t.id) || !isInt(t.value) || !isInt(t.row) || !isInt(t.col)) return false;
      if (t.row >= SIZE || t.col >= SIZE || t.value < 2 || (t.value & (t.value - 1))) return false;
      const cell = t.row * SIZE + t.col;
      if (cells.has(cell) || ids.has(t.id)) return false;
      cells.add(cell); ids.add(t.id);
      return true;
    });
  };
  if (!o || !tilesOk(o.tiles) || !isInt(o.score) || !isInt(o.moves) || !isInt(o.nextId) || !isInt(o.found)) return null;
  if (!['playing', 'won', 'over'].includes(o.status) || !isInt(o.undos) || o.undos > MAX_UNDOS) return null;
  if (!Array.isArray(o.history) || !o.history.every(h => h && tilesOk(h.tiles) && isInt(h.score) && isInt(h.moves))) return null;
  const ids = [o.tiles, ...o.history.map(h => h.tiles)].flat().map(t => t.id);
  return { ...o, tiles: settle(o.tiles), best: isInt(o.best) ? o.best : o.score, endless: o.endless === true, nextId: Math.max(o.nextId, Math.max(...ids) + 1) };
}
