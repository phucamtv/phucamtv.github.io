/* Which challenge is today's. Days are UTC so everyone plays the same one. */

export const START = '2026-12-27';
const DAY = 86400000;

export const utcDate = (ms = Date.now()) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (date, n) => utcDate(Date.parse(`${date}T00:00:00Z`) + n * DAY);
export const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);
export const challengeNumber = date => daysBetween(START, date) + 1;
export const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !Number.isNaN(Date.parse(s)) && utcDate(Date.parse(s)) === s;
export const msToNext = (ms = Date.now()) => DAY - (ms % DAY);

/* Which stored day to play. Past the end of the schedule (nobody has extended
   it yet) the days repeat rather than leaving players with nothing. */
export function scheduleDate(date, first, last) {
  if (date >= first && date <= last) return date;
  const span = daysBetween(first, last) + 1;
  return addDays(first, ((daysBetween(first, date) % span) + span) % span);
}
