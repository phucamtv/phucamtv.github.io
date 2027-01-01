/* Grading typed words. Case, punctuation, hyphens, Unicode form and old or new
   tone placement ("hoà" / "hòa") never count against the player; diacritics do. */
import { words, exactKey } from '../hidden-scrolls/text.js';

/* One chunk at a time: text.js reads a leading "I" of a whole line as a Roman numeral. */
const chunks = text => String(text).split(/\s+/).map(words).filter(w => w.length);

/* The keys a word may be typed as: part by part, or run together, where the tone
   of an earlier part ends up elsewhere ("báp-têm" / "báptêm"). */
const keys = parts => [parts.join(''), exactKey(parts.join(''))];

export function sameWord(input, target) {
  const key = exactKey(input);
  return key !== '' && keys(words(target)).includes(key);
}

/* Word by word from the start: how many of the target's words are right, and
   whether the whole input is. "Giê-hô-va", "Giê hô va" and "Giêhôva" all match. */
export function compare(input, target) {
  const typed = chunks(input).flat();
  const wanted = chunks(target);
  let at = 0;
  let matched = 0;
  for (const parts of wanted) {
    const [key, together] = keys(parts);
    let joined = '';
    let n = 0;
    while (joined !== key && n < parts.length && at + n < typed.length) joined += typed[at + n++];
    if (joined !== key) {
      if (typed[at] !== together) break;
      n = 1;
    }
    at += n;
    matched++;
  }
  return { matched, total: wanted.length, correct: matched > 0 && matched === wanted.length && at === typed.length };
}

/* "(Giê-hô-va!" → ["(", "Giê-hô-va", "!"] */
export function splitWord(token) {
  return String(token).match(/^([^\p{L}\p{M}\p{N}]*)(.*?)([^\p{L}\p{M}\p{N}]*)$/su).slice(1);
}

/* Which words to leave out: about one in five, never fewer than 2 or more than
   MAX_BLANKS, spread over the verse, longer words first. Returns indexes. */
export const MAX_BLANKS = 6;

export function pickBlanks(tokens, random = Math.random) {
  const usable = tokens.map((_, i) => i).filter(i => exactKey(tokens[i]) !== '');
  const count = Math.min(usable.length, MAX_BLANKS, Math.max(2, Math.round(usable.length / 5)));
  return Array.from({ length: count }, (_, n) => {
    const part = usable.slice(Math.floor(n * usable.length / count), Math.floor((n + 1) * usable.length / count));
    const long = part.filter(i => exactKey(tokens[i]).length >= 3);
    const from = long.length ? long : part;
    return from[Math.floor(random() * from.length)];
  });
}
