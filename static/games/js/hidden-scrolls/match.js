/* Turns what the player typed into one of a question's accepted answers.
   Order: exact → without diacritics → without a leading "vua", "núi", … →
   keywords (events, parables) → one typo. Anything that fits two answers is
   "ambiguous": the game asks for more detail rather than guessing. */
import { words, fold, exactKey, foldKey, hasDiacritics, distance } from './text.js';

export const MAX_INPUT = 80;

/* Words people put in front of a name: "vua Đa-vít", "con sư tử", "the lion". */
const LEADS = [
  'hội thánh', 'nữ tiên tri', 'tiên tri', 'hoàng hậu', 'thầy tế lễ', 'sứ đồ', 'quan xét', 'thành phố', 'đồng vắng',
  'phép lạ', 'ví dụ về', 'ví dụ', 'dụ ngôn về', 'dụ ngôn', 'người', 'vua', 'ông', 'bà', 'nàng', 'cô', 'con', 'cây',
  'trái', 'quả', 'hoa', 'thung lũng', 'khe', 'làng', 'giếng', 'vườn', 'ao', 'núi', 'sông', 'biển', 'hồ', 'trũng', 'thành', 'xứ', 'nước', 'đảo', 'sách', 'thư', 'đá',
  'king', 'queen', 'prophet', 'apostle', 'mount', 'mountain', 'river', 'city of', 'city', 'the book of', 'book of',
  'parable of the', 'parable of', 'the', 'a', 'an',
].map(p => words(p));

/* "cây ô-li-ve" must not score as the Mount of Olives */
const NOT_A = {
  'cây': ['geography', 'places', 'people', 'women', 'kings'],
  'núi': ['plants', 'animals', 'objects', 'people', 'women', 'kings'],
  'sông': ['plants', 'animals', 'objects', 'people', 'women', 'kings'],
  'con': ['geography', 'places', 'plants'],
};

/* The name without its title, or null. A title is a word of its own: the "A"
   of "A-ga" and the "Ba" of "Ba-anh" are not titles. It may be typed without
   diacritics ("tien tri E-sai"). */
function withoutLead(input) {
  const tokens = input.trim().split(/\s+/);
  const typed = tokens.map(words);
  for (const lead of LEADS) {
    if (tokens.length <= lead.length) continue;
    const is = (w, i) => typed[i].length === 1 && (typed[i][0] === w || (!hasDiacritics(typed[i][0]) && typed[i][0] === fold(w)));
    if (!lead.every(is)) continue;
    const rest = words(tokens.slice(lead.length).join(' '));
    if (rest.length) return { list: rest, lead: lead.join(' ') };
  }
  return null;
}

export const namesOf = e => [e.vi, e.en, ...(e.alt || []), ...(e.amb || [])];

/* One lookup table per question. */
export function buildIndex(entities) {
  const exact = new Map();
  const folded = new Map();
  const add = (map, key, id) => { if (key) (map.get(key) || map.set(key, new Set()).get(key)).add(id); };
  for (const e of entities) {
    for (const n of namesOf(e)) {
      add(exact, exactKey(n), e.id);
      add(folded, foldKey(n), e.id);
    }
  }
  const keywords = entities.flatMap(e => (e.kw || []).map(k => ({ id: e.id, words: words(k) })));
  return { exact, folded, keywords, types: new Map(entities.map(e => [e.id, e.type])) };
}

/* `namesakes`: every candidate really goes by the name typed ("Phi-líp"), as
   against two different words that only look alike */
const verdict = (set, how, namesakes = false) => set.size === 1
  ? { status: 'match', id: [...set][0], how }
  : { status: 'ambiguous', ids: [...set], namesakes };

const sameName = (ids, fk, index) => [...index.exact].some(([key, set]) => fold(key) === fk && [...ids].every(id => set.has(id)));

/* "tôi không biết" holds the word "tối" without its accent: it is not an answer */
const GIVING_UP = /(^| )(khong|ko|chang|chua) (biet|nho|ro)( |$)|(^| )(dont know|do not know|no idea|quen roi)( |$)/;
const MAX_EXTRA_WORDS = 8;

/* Events and parables are told in many ways, so their telling words are enough.
   Typed with diacritics, those must be right too ("lửa" is not "lừa"). */
function keywordMatch(list, index, marked) {
  const plain = list.map(fold);
  if (GIVING_UP.test(plain.join(' '))) return null;
  const typed = marked ? list : plain;
  const found = new Map();
  for (const k of index.keywords) {
    const need = marked ? k.words : k.words.map(fold);
    const left = [...typed];
    /* each word of the keyword needs its own word of the input */
    const all = need.every(w => { const at = left.indexOf(w); if (at >= 0) left.splice(at, 1); return at >= 0; });
    if (all && left.length <= MAX_EXTRA_WORDS) found.set(k.id, Math.max(found.get(k.id) || 0, need.length));
  }
  if (!found.size) return null;
  /* "bánh" alone may fit two miracles; the longer keyword wins */
  const top = Math.max(...found.values());
  return verdict(new Set([...found].filter(([, n]) => n === top).map(([id]) => id)), 'keywords');
}

/* `vocabulary` holds the exact and folded keys of every name in the whole bank
   and every hyphenated name in the Bible, so a correctly typed name that is not
   an answer here is never "corrected". */
export function match(input, index, vocabulary = { exact: new Set(), folded: new Set() }) {
  const text = String(input).slice(0, MAX_INPUT);
  const list = words(text);
  if (!list.length) return { status: 'empty' };

  const tries = [{ list, lead: null }];
  const short = withoutLead(text);
  if (short) tries.push(short);

  const fits = (ids, lead) => {
    const not = NOT_A[lead];
    const left = not ? [...ids].filter(id => !not.includes(index.types.get(id))) : [...ids];
    return left.length ? new Set(left) : null;
  };

  for (const t of tries) {
    const raw = t.list.join(' ');
    const ek = exactKey(raw);
    const hit = index.exact.get(ek) && fits(index.exact.get(ek), t.lead);
    if (hit) return verdict(hit, 'exact', true);

    const fk = foldKey(raw);
    const loose = index.folded.get(fk) && fits(index.folded.get(fk), t.lead);
    /* With diacritics typed, a short word ("bọ" for "bò") or a real name from
       elsewhere is a different word, not a sloppy one. */
    if (loose && !(hasDiacritics(raw) && (fk.length <= 3 || vocabulary.exact.has(ek)))) return verdict(loose, 'diacritics', sameName(loose, fk, index));
  }

  if (list.length <= 14) {
    const hit = keywordMatch(list, index, hasDiacritics(text));
    if (hit) return hit;
  }

  for (const t of tries) {
    const raw = t.list.join(' ');
    if (vocabulary.exact.has(exactKey(raw)) || vocabulary.folded.has(foldKey(raw))) return { status: 'none', known: true };
  }

  for (const t of tries) {
    const raw = t.list.join(' ');
    const fk = foldKey(raw);
    /* Someone who types the accents is spelling with care, and short Vietnamese
       names are one letter apart ("Giê-su", "Giê-hu"): only long ones bend. */
    const max = hasDiacritics(raw)
      ? (fk.length >= 12 ? 2 : fk.length >= 8 ? 1 : 0)
      : (fk.length >= 10 ? 2 : fk.length >= 5 ? 1 : 0);
    if (!max) continue;
    let best = max + 1;
    const near = new Set();
    for (const [key, ids] of index.folded) {
      if (key[0] !== fk[0]) continue;
      if (/\d/.test(key + fk) && key.replace(/\D/g, '') !== fk.replace(/\D/g, '')) continue;
      const d = distance(fk, key, max);
      if (d > max || d > best || !fits(ids, t.lead)) continue;
      if (d < best) { best = d; near.clear(); }
      fits(ids, t.lead).forEach(id => near.add(id));
    }
    if (near.size) return verdict(near, 'typo');
  }

  return { status: 'none' };
}

export function vocabulary(names) {
  return { exact: new Set(names.map(exactKey)), folded: new Set(names.map(foldKey)) };
}
