/*
 * What the player has done, and the rules for changing it. No DOM here.
 *
 * One record in localStorage:
 *   { v, lang, runs: {date: run}, found: {entityId: firstDate}, reports: [] }
 * A run is one day's challenge:
 *   { date, q: [questionId], i, answers: [], deadline, touched }
 * `i` is the question on screen; answers[i] existing means it has been revealed.
 */
import { addDays } from './challenge.js';
import { pointsFor } from './rarity.js';

export const QUESTION_MS = 25000;
/* how far the clock may be set back under an open question before it closes */
const CLOCK_SLACK = 5000;
const RESUME_MS = 3600000;
const MAX_REPORTS = 50;

export const emptyData = () => ({ v: 1, lang: null, runs: {}, found: {}, reports: [] });

const isObject = x => !!x && typeof x === 'object' && !Array.isArray(x);
const isRun = r => isObject(r) && Array.isArray(r.q) && Array.isArray(r.answers) && Number.isInteger(r.i);

/* Anything unreadable is dropped rather than allowed to break the game. */
export function parseData(text) {
  try {
    const d = JSON.parse(text);
    if (!isObject(d) || d.v !== 1) return emptyData();
    return {
      v: 1,
      lang: d.lang === 'en' || d.lang === 'vi' ? d.lang : null,
      runs: Object.fromEntries(Object.entries(isObject(d.runs) ? d.runs : {}).filter(([, r]) => isRun(r))),
      found: isObject(d.found) ? d.found : {},
      reports: Array.isArray(d.reports) ? d.reports : [],
    };
  } catch {
    return emptyData();
  }
}

/* `storage` is localStorage, or null. When it refuses (private browsing, quota,
   blocked cookies) the game carries on in memory and says so. */
export function createStore(key, storage) {
  let memory = emptyData();
  let persistent = true;
  try {
    storage.setItem(`${key}:probe`, '1');
    storage.removeItem(`${key}:probe`);
  } catch {
    persistent = false;
  }
  /* read afresh every time: another tab may have moved on */
  const read = () => {
    if (persistent) {
      try {
        const text = storage.getItem(key);
        memory = text === null ? emptyData() : parseData(text);
      } catch {
        persistent = false;
      }
    }
    return memory;
  };
  return {
    read,
    update(change) {
      const data = structuredClone(read());
      change(data);
      memory = data;
      if (persistent) {
        try { storage.setItem(key, JSON.stringify(data)); } catch { persistent = false; }
      }
      return data;
    },
    get persistent() { return persistent; },
  };
}

export const newRun = (date, questionIds, now) => ({ date, q: [...questionIds], i: 0, answers: [], deadline: null, touched: now });

/* done: every question answered. results: …and the player has moved past them.
   revealed: the answer is on screen. asking: the clock is running.
   ready: waiting for the player. */
export const isDone = run => !!run && run.answers.length >= run.q.length;
export function phase(run) {
  if (!run) return 'ready';
  if (run.i >= run.q.length) return 'results';
  if (run.answers.length > run.i) return 'revealed';
  return run.deadline ? 'asking' : 'ready';
}

/* Past the deadline, or the clock has been turned back to buy more time. */
export const expired = (run, now) => !!run.deadline && (now >= run.deadline || run.deadline - now > QUESTION_MS + CLOCK_SLACK);

export const remaining = (run, now) => !run.deadline ? QUESTION_MS : expired(run, now) ? 0 : Math.min(QUESTION_MS, run.deadline - now);

/* Starting twice (refresh, second tab) keeps the first deadline. */
export function startQuestion(run, now) {
  if (phase(run) === 'ready') { run.deadline = now + QUESTION_MS; run.touched = now; }
  return run;
}

/* Records the one answer question `i` gets. `result` is
   {outcome: 'correct'|'wrong'|'skip'|'timeout', id, text, tier}. After the
   deadline every submission is a timeout. Returns what was stored, or null if
   the question was not open. */
export function record(run, i, result, now) {
  if (run.i !== i || phase(run) !== 'asking') return null;
  const late = expired(run, now);
  const outcome = late ? 'timeout' : result.outcome;
  const answer = { q: run.q[i], outcome, text: result.text || '', id: null, tier: null, points: 0 };
  if (outcome === 'correct') Object.assign(answer, { id: result.id, tier: result.tier, points: pointsFor(result.tier) });
  if (outcome === 'correct' && result.shared) answer.shared = true;
  run.answers.push(answer);
  run.deadline = null;
  run.touched = now;
  return answer;
}

export function advance(run, now) {
  if (phase(run) === 'revealed') { run.i++; run.touched = now; }
  return run;
}

export const scoreOf = run => (run?.answers || []).reduce((n, a) => n + a.points, 0);

export const rarestOf = run => (run?.answers || []).reduce((top, a) => a.outcome === 'correct' && (!top || a.tier > top.tier) ? a : top, null);

export const bestScore = data => Object.values(data.runs).filter(isDone).reduce((n, r) => Math.max(n, scoreOf(r)), 0);

/* Consecutive completed challenges ending today, or yesterday if today's has
   not been finished yet. */
export function streak(data, today) {
  let day = isDone(data.runs[today]) ? today : addDays(today, -1);
  let n = 0;
  while (isDone(data.runs[day])) { n++; day = addDays(day, -1); }
  return n;
}

/* Today's challenge, unless yesterday's was left in the middle less than an
   hour ago (the day turns over at 07:00 in Việt Nam, when people play). */
export function activeDate(data, today, now) {
  if (data.runs[today]) return today;
  const yesterday = addDays(today, -1);
  const run = data.runs[yesterday];
  return run && !isDone(run) && now - run.touched < RESUME_MS ? yesterday : today;
}

/* Kho Tàng: remember the first day an answer was found. */
export function discover(data, id, date) {
  if (!data.found[id]) data.found[id] = date;
}

export function addReport(data, report) {
  data.reports = [...data.reports, report].slice(-MAX_REPORTS);
}
