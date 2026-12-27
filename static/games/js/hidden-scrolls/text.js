/* Vietnamese-aware text normalisation. Shared by the game and the content
   build script, so both agree on what counts as the same word. */

const TONES = /[\u0300\u0301\u0303\u0309\u0323]/g;
const ROMAN = { i: '1', ii: '2', iii: '3' };

/* Old and new tone placement ("hoà" / "hòa") must compare equal: pull every
   tone mark to the end of its syllable. */
const moveTone = word => {
  const d = word.normalize('NFD');
  const tones = d.match(TONES);
  return tones ? (d.replace(TONES, '') + tones.join('')).normalize('NFC') : word.normalize('NFC');
};

/* Lower case, hyphens and punctuation as spaces, "II Phi-e-rơ" as "2 phi e rơ". */
export function words(input) {
  const list = String(input)
    .normalize('NFC')
    .toLowerCase()
    .replace(/['’‘`]/g, '')
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean)
    .map(moveTone);
  if (list.length > 1 && Object.hasOwn(ROMAN, list[0])) list[0] = ROMAN[list[0]];
  return list;
}

export const fold = s => String(s).normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase();

/* Spacing and hyphens never matter: "Môi-se", "Môi se" and "môise" are one key. */
export const exactKey = input => words(input).join('');
export const foldKey = input => fold(exactKey(input));

export const hasDiacritics = input => {
  const k = exactKey(input);
  return k !== fold(k);
};

/* Damerau–Levenshtein (adjacent swaps count once), giving up past `max`. */
export function distance(a, b, max = 2) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2 = null;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      row[j] = v;
      if (v < best) best = v;
    }
    if (best > max) return max + 1;
    prev2 = prev;
    prev = row;
  }
  return Math.min(prev[b.length], max + 1);
}
