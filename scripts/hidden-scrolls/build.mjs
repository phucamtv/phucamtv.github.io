#!/usr/bin/env node
/*
 * Validates data/hidden-scrolls/ and writes what the browser loads into
 * static/games/hidden-scrolls/data/.
 *
 *   node scripts/hidden-scrolls/build.mjs                        # validate and write
 *   node scripts/hidden-scrolls/build.mjs --check                # validate; fail if the output is stale
 *   node scripts/hidden-scrolls/build.mjs --until 2028-12-31     # schedule further ahead
 *   node scripts/hidden-scrolls/build.mjs --refresh 2027-03-01   # from that day, take current answers and tiers
 *   node scripts/hidden-scrolls/build.mjs --reshuffle 2027-03-01 # from that day, pick the questions again
 *
 * A day already in the schedule never changes unless --refresh or --reshuffle
 * names it, and neither reaches today or the next few days.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, load, validate, refInfo, bibleNames } from './content.mjs';
import { extend, behind, PER_DAY } from './schedule.mjs';
import { START, utcDate, addDays, isDate } from '../../static/games/js/hidden-scrolls/challenge.js';
import { namesOf } from '../../static/games/js/hidden-scrolls/match.js';

export const OUT = join(ROOT, 'static/games/hidden-scrolls/data');
const DEFAULT_END = '2027-12-31';
/* days this close to today cannot be redone: a change takes a while to deploy */
const FREEZE_AHEAD = 3;

export function readSchedule(dir = join(OUT, 'schedule')) {
  if (!existsSync(dir)) return {};
  return Object.assign({}, ...readdirSync(dir).sort().map(f => JSON.parse(readFileSync(join(dir, f), 'utf8'))));
}

/* every output file as {relative path: text} */
export function render(content, published, end, refreshFrom = null) {
  const byId = new Map(content.entities.map(e => [e.id, e]));
  const live = content.questions.filter(q => q.status !== 'draft');
  const days = extend(published, live, START, end, refreshFrom);
  const files = {};
  const line = (key, value) => `${JSON.stringify(key)}:${JSON.stringify(value)}`;

  const months = {};
  for (const [date, day] of Object.entries(days)) (months[date.slice(0, 7)] ||= []).push(line(date, day));
  for (const [month, list] of Object.entries(months)) files[`schedule/${month}.json`] = `{\n${list.join(',\n')}\n}\n`;

  const card = (e, ref) => {
    const info = refInfo(ref, content.bible, content.books, content.english);
    /* `differs`: the English translation words this verse another way */
    return { refVi: info.vi, refEn: info.en, url: info.url, verse: info.text, verseEn: info.textEn, ...(e.endiff.includes(ref) && { differs: true }) };
  };
  const short = e => Object.fromEntries(Object.entries({ id: e.id, type: e.type, vi: e.vi, en: e.en, alt: e.alt, amb: e.amb, kw: e.kw, dvi: e.dvi, den: e.den, ev: e.ev, een: e.een }).filter(([, v]) => !Array.isArray(v) || v.length));

  /* every answer a published day still needs, even if since removed from its question */
  const needed = new Map(live.map(q => [q.id, new Map(q.answers.map(a => [a.id, a.ref]))]));
  const problems = [];
  for (const [date, day] of Object.entries(days)) {
    if (day.length !== PER_DAY) problems.push(`${date}: ${day.length} questions`);
    for (const [qid, tiers] of day) {
      if (!needed.has(qid)) { problems.push(`${date}: published question "${qid}" no longer exists (mark it status=retired instead of removing it)`); continue; }
      for (const id of Object.keys(tiers)) {
        if (!byId.has(id)) problems.push(`${date}: published answer "${id}" no longer exists`);
        else if (!needed.get(qid).has(id)) needed.get(qid).set(id, null);
      }
    }
  }
  if (problems.length) throw new Error(`The published schedule is broken:\n  ${problems.slice(0, 20).join('\n  ')}`);

  for (const q of live) {
    const entities = [...needed.get(q.id)].map(([id, ref]) => {
      const e = byId.get(id);
      return { ...short(e), ...card(e, ref || e.ref) };
    });
    files[`q/${q.id}.json`] = `${JSON.stringify({ id: q.id, cat: q.cat, ver: q.ver, vi: q.vi, en: q.en, entities })}\n`;
  }

  const answers = new Set(live.flatMap(q => q.answers.map(a => a.id)));
  const collection = content.entities.filter(e => answers.has(e.id)).map(e => {
    const { verse, verseEn, differs, ...c } = card(e, e.ref);
    return line(e.id, { type: e.type, vi: e.vi, en: e.en, dvi: e.dvi, den: e.den, ...c });
  });
  files['entities.json'] = `{\n${collection.join(',\n')}\n}\n`;
  files['vocabulary.json'] = `${JSON.stringify([...new Set([...content.entities.flatMap(namesOf), ...bibleNames(content.bible, content.english)])].sort())}\n`;
  const dates = Object.keys(days);
  files['index.json'] = `${JSON.stringify({ first: dates[0], last: dates.at(-1), questions: live.filter(q => q.status !== 'retired').length, answers: collection.length })}\n`;
  return { files, days };
}

function existing(dir, base = '') {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap(d => d.isDirectory() ? existing(join(dir, d.name), `${base}${d.name}/`) : [`${base}${d.name}`]);
}

function main() {
  const args = process.argv.slice(2);
  const opt = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
  const content = load();
  const { errors, warnings } = validate(content);
  if (args.includes('--warnings')) warnings.forEach(w => console.log(`warning: ${w}`));
  if (errors.length) {
    console.error(errors.join('\n'));
    console.error(`\n${errors.length} problem(s). Nothing written.`);
    process.exit(1);
  }

  const date = n => {
    const value = opt(n);
    if (args.includes(n) && !isDate(value)) { console.error(`${n} needs a date as YYYY-MM-DD.`); process.exit(1); }
    return value;
  };
  const until = date('--until'), refresh = date('--refresh'), reshuffle = date('--reshuffle');
  const earliest = addDays(utcDate(), FREEZE_AHEAD + 1);
  if ([refresh, reshuffle].some(d => d && d < earliest)) {
    console.error(`--refresh and --reshuffle need ${earliest} or later: earlier days are frozen.`);
    process.exit(1);
  }
  let published = readSchedule();
  const end = [until, Object.keys(published).sort().at(-1), DEFAULT_END].filter(Boolean).sort().at(-1);
  if (reshuffle) published = Object.fromEntries(Object.entries(published).filter(([d]) => d < reshuffle));
  const { files, days } = render(content, published, end, refresh);
  const old = behind(days, content.questions, utcDate());
  if (old.length) console.log(`Note: ${old.length} coming day(s) keep older answers or tiers (first ${old[0]}). --refresh ${old[0] > earliest ? old[0] : earliest} brings them up to date.`);

  const stale = Object.entries(files).filter(([f, text]) => !existsSync(join(OUT, f)) || readFileSync(join(OUT, f), 'utf8') !== text).map(([f]) => f);
  const extra = existing(OUT).filter(f => !(f in files));
  const summary = `${content.entities.length} entities, ${content.questions.length} questions, ${Object.keys(days).length} days (to ${end}), ${warnings.length} warning(s)`;

  if (args.includes('--check')) {
    if (stale.length || extra.length) {
      console.error(`Output is stale (${[...stale, ...extra].slice(0, 5).join(', ')}…). Run: node scripts/hidden-scrolls/build.mjs`);
      process.exit(1);
    }
    console.log(`OK: ${summary}`);
    return;
  }
  for (const f of extra) rmSync(join(OUT, f));
  for (const f of stale) {
    mkdirSync(join(OUT, f, '..'), { recursive: true });
    writeFileSync(join(OUT, f), files[f]);
  }
  const left = Math.round((Date.parse(end) - Date.now()) / 86400000);
  if (left < 60) console.log(`Note: the schedule runs out in ${left} days; pass --until to extend it.`);
  console.log(`Wrote ${stale.length} file(s): ${summary}`);
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').slice(-2).join('/'))) main();
