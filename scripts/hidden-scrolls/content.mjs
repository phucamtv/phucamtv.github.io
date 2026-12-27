/*
 * Reads and validates the Hidden Scrolls question bank (data/hidden-scrolls/).
 * Used by build.mjs and the tests. No dependencies.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, basename } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { words, exactKey, foldKey } from '../../static/games/js/hidden-scrolls/text.js';
import { namesOf } from '../../static/games/js/hidden-scrolls/match.js';

export const ROOT = join(fileURLToPath(import.meta.url), '..', '..', '..');
export const SOURCE = join(ROOT, 'data', 'hidden-scrolls');

export const ENTITY_TYPES = ['people', 'women', 'kings', 'places', 'geography', 'animals', 'plants', 'objects', 'miracles', 'parables', 'events', 'books', 'faith', 'revelation'];
export const CATEGORIES = ['people', 'women', 'kings', 'places', 'geography', 'animals', 'plants', 'miracles', 'parables', 'objects', 'relationships', 'events', 'books', 'faith', 'revelation', 'disciples'];
export const MIN_ANSWERS = 6;
const LIST_KEYS = ['alt', 'kw', 'ev', 'een', 'endiff', 'amb'];

const lines = file => readFileSync(file, 'utf8').split('\n');
const textFiles = dir => readdirSync(dir).filter(f => f.endsWith('.txt')).sort();

/* id | Tên | Name | Book 1:2 | mô tả | description | alt=a; b | ev=… | een=… | endiff=Book 1:2 | kw=… | amb=… | status=draft */
export function parseEntities(dir = join(SOURCE, 'entities')) {
  const out = [], errors = [];
  for (const file of textFiles(dir)) {
    const type = basename(file, '.txt');
    if (!ENTITY_TYPES.includes(type)) errors.push(`${file}: unknown entity type`);
    lines(join(dir, file)).forEach((line, i) => {
      if (!line.trim() || line.startsWith('#')) return;
      const at = `entities/${file}:${i + 1}`;
      const [id, vi, en, ref, dvi, den, ...rest] = line.split('|').map(s => s.trim());
      const e = { id, type, vi, en, ref, dvi, den, alt: [], kw: [], ev: [], een: [], endiff: [], amb: [], status: 'checked', at };
      for (const part of rest) {
        const eq = part.indexOf('=');
        const key = part.slice(0, eq), value = part.slice(eq + 1);
        if (LIST_KEYS.includes(key)) e[key] = value.split(';').map(s => s.trim()).filter(Boolean);
        else if (key === 'status') e.status = value;
        else errors.push(`${at}: unknown field "${part}"`);
      }
      out.push(e);
    });
  }
  return { entities: out, errors };
}

/* [id] diff=1 ver=1 / vi: … / en: … / 1: a, b@Book 1:2 … 6: … */
export function parseQuestions(dir = join(SOURCE, 'questions')) {
  const out = [], errors = [];
  for (const file of textFiles(dir)) {
    const cat = basename(file, '.txt');
    if (!CATEGORIES.includes(cat)) errors.push(`${file}: unknown category`);
    let q = null;
    lines(join(dir, file)).forEach((line, i) => {
      const at = `questions/${file}:${i + 1}`;
      if (!line.trim() || line.startsWith('#')) return;
      const head = line.match(/^\[([a-z0-9-]+)\](.*)$/);
      if (head) {
        q = { id: head[1], cat, vi: '', en: '', diff: 2, ver: 1, status: 'checked', answers: [], at };
        for (const pair of head[2].trim().split(/\s+/).filter(Boolean)) {
          const [k, v] = pair.split('=');
          if (k === 'diff' || k === 'ver') q[k] = Number(v);
          else if (k === 'status') q.status = v;
          else errors.push(`${at}: unknown setting "${pair}"`);
        }
        out.push(q);
        return;
      }
      const field = line.match(/^(vi|en|[1-6]):\s*(.*)$/);
      if (!q || !field) { errors.push(`${at}: cannot read "${line}"`); return; }
      const [, key, value] = field;
      if (key === 'vi' || key === 'en') { q[key] = value.trim(); return; }
      /* a reference may itself hold no comma, so commas separate answers */
      for (const item of value.split(',').map(s => s.trim()).filter(Boolean)) {
        const [id, ref] = item.split('@');
        q.answers.push({ id: id.trim(), tier: Number(key), ref: ref?.trim() || null, at });
      }
    });
  }
  return { questions: out, errors };
}

/* English book name → Vietnamese name and /kt/ address. */
export function loadBooks() {
  const vi = new Map(JSON.parse(readFileSync(join(ROOT, 'data/games/books.json'), 'utf8')).map(b => [b.name, b]));
  const books = new Map();
  const dir = join(ROOT, 'content/kt');
  for (const file of readdirSync(dir)) {
    if (!file.endsWith('.md') || file === '_index.md') continue;
    const front = readFileSync(join(dir, file), 'utf8').split('---')[1] || '';
    const get = key => front.match(new RegExp(`^${key}:\\s*"?([^"\\n]*?)"?\\s*$`, 'm'))?.[1];
    const en = get('titleEn');
    if (!en) continue;
    books.set(en, { en, vi: get('title') || vi.get(en)?.vi || en, slug: get('slug'), chapters: get('hasChapters') === 'true' });
  }
  return books;
}

export const loadBible = () => JSON.parse(readFileSync(join(ROOT, 'data/bible/vi1934.json'), 'utf8'));

const chapterOf = ref => ref.slice(0, ref.lastIndexOf(':'));
const lastVerses = refs => refs.reduce((m, ref) => m.set(chapterOf(ref), Math.max(m.get(chapterOf(ref)) || 0, Number(ref.slice(ref.lastIndexOf(':') + 1)))), new Map());

/* The World English Bible British Edition, read by the Vietnamese Bible's
   references. `shifted` holds the chapters the two number differently, where
   en-verses.txt has to say which English verse is meant. */
export function loadEnglish(bible) {
  const text = new Map(gunzipSync(readFileSync(join(SOURCE, 'webbe.txt.gz'))).toString().split('\n').filter(Boolean).map(l => l.split('\t')));
  const map = new Map(lines(join(SOURCE, 'en-verses.txt')).filter(l => l.trim() && !l.startsWith('#')).map(l => l.split('=').map(s => s.trim())));
  const vi = lastVerses(Object.keys(bible));
  const shifted = new Set([...lastVerses([...text.keys()])].filter(([ch, last]) => vi.get(ch) !== last).map(([ch]) => ch));
  return { text, map, shifted };
}

/* "Galatians 5:22" or a range, "Galatians 5:22-23" */
function verses(text, ref) {
  const [, chapter, from, to] = ref.match(/^(.+:)(\d+)(?:-(\d+))?$/) || [];
  const out = [];
  for (let v = Number(from); v <= Number(to || from); v++) out.push(text.get(`${chapter}${v}`));
  return out.length && out.every(Boolean) ? out.join(' ') : null;
}

export function splitRef(ref) {
  const m = String(ref).match(/^(.+) (\d+):(\d+)$/);
  return m ? { book: m[1], chapter: Number(m[2]), verse: Number(m[3]) } : null;
}

export function refInfo(ref, bible, books, english) {
  const p = splitRef(ref);
  const book = p && books.get(p.book);
  if (!p || !book || !bible[ref]) return null;
  const enRef = english.map.get(ref) || ref;
  return {
    vi: `${book.vi} ${p.chapter}:${p.verse}`,
    en: enRef,
    textEn: verses(english.text, enRef),
    unmapped: english.shifted.has(chapterOf(ref)) && !english.map.has(ref),
    url: book.chapters ? `/kt/${book.slug}/${p.chapter}/#c${p.chapter}-${p.verse}` : `/kt/${book.slug}/`,
    /* some verses carry editors' markup, which the game would print as text */
    text: bible[ref].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(),
  };
}

const flat = s => ` ${words(s).join(' ')} `;
export const supports = (verse, e) => {
  const hay = flat(verse);
  const needles = [e.vi, ...e.alt, ...e.ev];
  return needles.some(n => hay.includes(flat(n)));
};

/* the English verse has to show the subject too; plurals count */
export const supportsEn = (verse, e) => {
  const hay = flat(verse);
  return [e.en, ...e.alt, ...e.een].some(n => {
    const needle = words(n.replace(/^(the|a|an) /i, '')).join(' ');
    return needle && ['', 's', 'es'].some(end => hay.includes(` ${needle}${end} `));
  });
};

/* The site's writing rules (CLAUDE.md), checked on every Vietnamese string. */
const STYLE = [
  [/Cơ Đốc/, 'viết "Cơ-đốc"'], [/Sabát/i, 'viết "Sa-bát"'], [/\.\.\./, 'dùng "…"'], [/,(?=\p{L})/u, 'thiếu khoảng trắng sau dấu phẩy'],
  [/(?<!Đức )Chúa Giê-su|Giê-xu|\bJesus\b|Jêsus/, 'viết "Đức Chúa Giê-su"'], [/Đức chúa trời|Đức thánh linh|Kinh thánh|[Hh]ội thánh(?<=hội thánh)/, 'viết hoa đúng danh xưng'],
  [/[Gg]iu-đa-izt/, 'viết "Do Thái Giáo"'], [/Hạt-ma-ghê-đôn/, 'viết "Ha-ma-ghê-đôn"'],
];
export const styleProblems = s => STYLE.filter(([re]) => re.test(s)).map(([, why]) => why);

export function load() {
  const e = parseEntities(), q = parseQuestions();
  const bible = loadBible();
  return { entities: e.entities, questions: q.questions, errors: [...e.errors, ...q.errors], bible, books: loadBooks(), english: loadEnglish(bible) };
}

export function validate({ entities, questions, errors: parseErrors = [], bible, books, english }) {
  const errors = [...parseErrors], warnings = [];
  const byId = new Map();
  for (const e of entities) {
    if (!/^[a-z0-9-]+$/.test(e.id || '')) errors.push(`${e.at}: bad id "${e.id}"`);
    if (byId.has(e.id)) errors.push(`${e.at}: duplicate id "${e.id}" (also ${byId.get(e.id).at})`);
    byId.set(e.id, e);
    for (const key of ['vi', 'en', 'ref', 'dvi', 'den']) if (!e[key]) errors.push(`${e.at}: ${e.id} is missing ${key}`);
    if (!['checked', 'approved', 'draft'].includes(e.status)) errors.push(`${e.at}: unknown status "${e.status}"`);
    for (const s of [e.vi, e.dvi]) for (const why of styleProblems(s || '')) errors.push(`${e.at}: ${e.id}: ${why}`);
  }

  const used = new Set();
  const checkRef = (e, ref, at) => {
    const info = refInfo(ref, bible, books, english);
    if (!info) { errors.push(`${at}: ${e.id}: no such verse "${ref}"`); return; }
    if (info.unmapped) errors.push(`${at}: ${e.id}: ${ref} is in a chapter the English Bible numbers differently; add it to en-verses.txt`);
    else if (!info.textEn) errors.push(`${at}: ${e.id}: no English verse for ${ref}`);
    else if (e.type !== 'books' && !e.endiff.includes(ref) && !supportsEn(info.textEn, e)) errors.push(`${at}: ${e.id}: ${info.en} (English) does not mention it: ${info.textEn}`);
    /* a book's name is rarely written inside the book itself */
    if (e.type !== 'books' && !supports(info.text, e)) errors.push(`${at}: ${e.id}: ${ref} does not mention it: ${info.text}`);
  };

  const qids = new Set();
  for (const q of questions) {
    if (qids.has(q.id)) errors.push(`${q.at}: duplicate question id "${q.id}"`);
    qids.add(q.id);
    if (!q.vi || !q.en) errors.push(`${q.at}: ${q.id} is missing a translation`);
    for (const why of styleProblems(q.vi)) errors.push(`${q.at}: ${q.id}: ${why}`);
    if (![1, 2, 3].includes(q.diff)) errors.push(`${q.at}: ${q.id}: difficulty must be 1, 2 or 3`);
    if (!['checked', 'approved', 'draft', 'retired'].includes(q.status)) errors.push(`${q.at}: ${q.id}: unknown status "${q.status}"`);
    if (q.answers.length < MIN_ANSWERS) errors.push(`${q.at}: ${q.id}: only ${q.answers.length} accepted answers`);
    for (const tier of [1, 6]) if (!q.answers.some(a => a.tier === tier)) errors.push(`${q.at}: ${q.id}: no answer of rarity ${tier}`);

    const seen = new Set(), names = new Map();
    for (const a of q.answers) {
      const e = byId.get(a.id);
      if (!(a.tier >= 1 && a.tier <= 6)) errors.push(`${a.at}: ${q.id}: ${a.id} has no rarity`);
      if (!e) { errors.push(`${a.at}: ${q.id}: unknown answer "${a.id}"`); continue; }
      if (seen.has(a.id)) errors.push(`${a.at}: ${q.id}: "${a.id}" is listed twice`);
      seen.add(a.id);
      used.add(a.id);
      if (e.status === 'draft' && q.status !== 'draft') errors.push(`${a.at}: ${q.id}: "${a.id}" is a draft and would reach players`);
      checkRef(e, a.ref || e.ref, a.at);
      for (const n of new Set(namesOf(e).map(exactKey))) {
        const other = names.get(n);
        if (other && other.id !== e.id) {
          const declared = x => x.amb.some(s => exactKey(s) === n);
          if (!declared(e) || !declared(other)) errors.push(`${a.at}: ${q.id}: "${a.id}" and "${other.id}" share the name "${n}" (declare amb= on both, or rename)`);
        } else names.set(n, e);
      }
    }
    const loose = new Map();
    for (const id of seen) for (const n of new Set([byId.get(id).vi, byId.get(id).en].map(foldKey))) {
      if (loose.has(n) && loose.get(n) !== id) warnings.push(`${q.id}: "${id}" and "${loose.get(n)}" differ only by diacritics`);
      loose.set(n, id);
    }
  }
  /* an entity's own verse is what the collection shows, so it is always checked */
  for (const e of entities) {
    if (!used.has(e.id)) warnings.push(`${e.at}: ${e.id} is not an answer to any question`);
    if (e.ref) checkRef(e, e.ref, e.at);
  }
  return { errors, warnings };
}

/* every name in either Bible: hyphenated ones in Vietnamese ("Giê-hu",
   "Bết-lê-hem"), words never written without a capital in English ("Jesse").
   The matcher will not treat one of these as a misspelling of something else */
export function bibleNames(bible, english) {
  const names = new Set();
  for (const verse of Object.values(bible)) {
    for (const [name] of String(verse).normalize('NFC').matchAll(/\p{Lu}[\p{L}\p{M}]*(?:-[\p{L}\p{M}]+)+/gu)) names.add(name);
  }
  if (english) {
    const all = [...english.text.values()].join('\n');
    const common = new Set(all.match(/(?<![\p{L}-])\p{Ll}+(?![\p{L}-])/gu));
    for (const [name] of all.matchAll(/(?<![\p{L}-])\p{Lu}\p{Ll}+(?:-\p{L}+)*(?![\p{L}-])/gu)) if (!common.has(name.toLowerCase())) names.add(name);
  }
  return [...names];
}
