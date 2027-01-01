/* Choosing a verse, for the kit's verse games. DOM-free. A verse is
   { ref, text, enRef, en } from layouts/partials/games/verse-list.html.

   Each game says which lengths suit its levels, as `ranges`:
   { easy: [fewest, most], normal: […], hard: […] }, counted in Vietnamese words
   whichever language is played. */
export const wordCount = text => text.split(/\s+/).filter(Boolean).length;

const within = (verse, [fewest, most]) => {
  const n = wordCount(verse.text);
  return n >= fewest && n <= most;
};

/* the verses a game can ask, at any level */
export const playable = (verses, ranges) => verses.filter(v => Object.values(ranges).some(r => within(v, r)));

export function pickVerse(verses, ranges, level, random = Math.random) {
  const pool = verses.filter(v => within(v, ranges[level]));
  if (!pool.length) throw new Error(`No verse for difficulty: ${level}`);
  return pool[Math.floor(random() * pool.length)];
}

export const inLanguage = (verse, lang) => (lang === 'en'
  ? { reference: verse.enRef, text: verse.en }
  : { reference: verse.ref, text: verse.text });
