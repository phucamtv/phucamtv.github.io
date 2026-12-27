/*
 * Picks the seven questions of each day. Deterministic: the same bank and the
 * same earlier days always give the same next day.
 */
import { addDays } from '../../static/games/js/hidden-scrolls/challenge.js';

export const PER_DAY = 7;
/* one of each slot: two easy, three middling, two hard */
const SHAPE = [1, 2, 1, 2, 3, 2, 3];

/* mulberry32 seeded from a string */
export function random(seed) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6D2B79F5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* share of the smaller answer set found in the other */
function overlap(a, b) {
  const small = a.size < b.size ? a : b, big = small === a ? b : a;
  let n = 0;
  for (const x of small) if (big.has(x)) n++;
  return n / small.size;
}

export function pickDay(date, questions, lastUsed) {
  const rng = random(`hidden-scrolls:${date}`);
  const pool = questions.map(q => ({ q, ids: new Set(q.answers.map(a => a.id)), noise: rng() }));
  const chosen = [];
  for (const diff of SHAPE) {
    let best = null, bestScore = -Infinity;
    for (const c of pool) {
      if (chosen.includes(c)) continue;
      const age = lastUsed.has(c.q.id) ? daysApart(lastUsed.get(c.q.id), date) : 90;
      const score =
        (chosen.some(x => x.q.cat === c.q.cat) ? -1000 : 0) +
        Math.min(age, 45) * 4 + (age < 7 ? -500 : 0) +
        -Math.abs(c.q.diff - diff) * 25 +
        -chosen.reduce((s, x) => s + overlap(x.ids, c.ids), 0) * 80 +
        c.noise * 20 + rng() * 5;
      if (score > bestScore) { best = c; bestScore = score; }
    }
    chosen.push(best);
  }
  return chosen.map(c => c.q);
}

const daysApart = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

const snapshot = q => [q.id, Object.fromEntries(q.answers.map(a => [a.id, a.tier]))];

/* `published` is {date: [[questionId, {answer: tier}]]}. A day in it stays
   exactly as it is, however the bank changes, unless the editor asks for days
   from `refreshFrom` on to take the bank's current answers and tiers (their
   questions stay). Missing dates from `start` to `end` are picked, never from
   retired questions. */
export function extend(published, questions, start, end, refreshFrom = null) {
  const known = questions.filter(q => q.status !== 'draft');
  const pickable = known.filter(q => q.status !== 'retired');
  const byId = new Map(known.map(q => [q.id, q]));
  const out = {};
  const lastUsed = new Map();
  for (let date = start; date <= end; date = addDays(date, 1)) {
    if (!published[date]) out[date] = pickDay(date, pickable, lastUsed).map(snapshot);
    else if (!refreshFrom || date < refreshFrom) out[date] = published[date];
    else out[date] = published[date].map(([id, tiers]) => byId.has(id) ? snapshot(byId.get(id)) : [id, tiers]);
    for (const [id] of out[date]) lastUsed.set(id, date);
  }
  return out;
}

/* days after `after` that still carry older answers or tiers than the bank */
export function behind(days, questions, after) {
  const now = new Map(questions.map(q => [q.id, JSON.stringify(snapshot(q))]));
  return Object.keys(days).filter(date => date > after && days[date].some(entry => now.has(entry[0]) && JSON.stringify(entry) !== now.get(entry[0])));
}
