/*
 * Original line art drawn for Hidden Scrolls: one engraved emblem per category
 * and one gemstone per rarity tier. Returned as SVG strings.
 */

const EMBLEMS = {
  people: 'M25 20a5 5 0 1 0 10 0a5 5 0 1 0-10 0M30 26c-7 2-9 14-11 24h21c-1-11-3-22-10-24M27 36v14M33 37v13M46 16v34M46 17c0-5-7-5-7 0M32 32l14-3',
  women: 'M22 24a5 5 0 1 0 10 0a5 5 0 1 0-10 0M20 36c-2-24 17-25 15-4M27 30c-6 2-8 11-10 20h21c-2-9-4-18-11-20M40 16h8M42 16v4c-6 3-6 13 2 13s8-10 2-13v-4M32 37l9-6',
  kings: 'M17 42l-3-21 11 10 7-15 7 15 11-10-3 21zM17 47h30M14 21a2 2 0 1 0 0-.1M32 15a2 2 0 1 0 0-.1M50 21a2 2 0 1 0 0-.1M24 37h.1M32 36h.1M40 37h.1',
  places: 'M11 50h42M16 50V28h3v4h4v-4h3v12h3v-6h3v6h3v-6h3v6h3V28h3v4h4v-4h3v22M27 50v-6a5 5 0 0 1 10 0v6M21 39v4M43 39v4',
  geography: 'M10 45l15-25 10 17 6-9 13 17M20 28l5 3 5-3M29 45c10 3-9 5 2 10M45 17a4 4 0 1 0 8 0a4 4 0 1 0-8 0M10 45h44',
  animals: 'M14 36c8 1 13-3 16-8 2-7 10-9 14-3l8 2-8 3c-1 11-10 18-20 16l-10 5 3-9zM25 34c3-10 13-15 18-15-1 8-6 14-14 17M44 27h.1M50 29c4 4 3 8 1 11M51 33l5-2',
  plants: 'M15 51C27 42 38 29 49 13M23 44c-9 1-10-5-9-8 6 0 10 3 9 8M26 40c8 4 12 0 13-3-5-3-11-2-13 3M32 34c-9-1-9-7-8-10 6 1 9 5 8 10M37 28c8 4 12 0 14-3-5-3-11-2-14 3M42 21c-7-3-6-8-4-10 4 2 6 6 4 10M31 45a3 3 0 1 0 .1 0M45 33a3 3 0 1 0 .1 0',
  miracles: 'M12 52c-2-18 3-35 18-36-6 5-4 11-1 17-6-1-6 7-1 19M52 52c2-18-3-35-18-36 6 5 4 11 1 17 6-1 6 7 1 19M29 52l2-17M35 52l-2-17M32 8v10M27 13h10M28.500 9.500l7 7M35.500 9.500l-7 7',
  parables: 'M13 37c6-7 22-8 31-2l10-5-6 12c-7 9-27 9-35-5M14 37c-8-3-6-11 4-6M22 52h18M26 47l-2 5M36 47l2 5M51 26c-5-4-2-9 1-14 3 6 4 11-1 14',
  objects: 'M25 12h14M27 12v7c-12 6-12 27-3 33h16c9-6 9-27-3-33v-7M27 19c-9-2-10 8-5 11M37 19c9-2 10 8 5 11M19 36h26M20 41l4-3 4 3 4-3 4 3 4-3 4 3',
  relationships: 'M18 20a5 5 0 1 0 10 0a5 5 0 1 0-10 0M38 23a4.500 4.500 0 1 0 9 0a4.500 4.500 0 1 0-9 0M23 27c-7 2-9 13-10 24h20c-1-11-3-22-10-24M42 29c-6 2-7 11-8 22h17c-1-11-3-20-9-22M28 34l9 4',
  events: 'M12 22c1 17 14 27 30 22l11-3 1-16c-7 10-16 14-25 11-6-2-9-7-9-14zM12 22c2-3 6-3 8 0M24 37l5-5M34 45l3-10M45 43l-1-11M46 17l3-6M52 20l6-3M39 16v-6',
  books: 'M17 17h31v30H17M17 13a4 4 0 0 0-4 4v32a4 4 0 0 0 8 0V17a4 4 0 0 0-4-4M48 13a4 4 0 0 1 4 4v32a4 4 0 0 1-8 0M27 25h16M27 31h16M27 37h11',
  faith: 'M28 14a4 4 0 1 0 8 0a4 4 0 1 0-8 0M32 18v35M23 25h18M13 37c2 11 10 16 19 16s17-5 19-16M13 37l-3 7M13 37l7 3M51 37l3 7M51 37l-7 3',
  revelation: 'M32 24v27M22 52h20M13 24c0 26 38 26 38 0M19.500 24c0 17 25 17 25 0M26 24c0 8 12 8 12 0M13 20c-2-3 0-5 0-8 2 3 3 6 0 8M19.500 20c-2-3 0-5 0-8 2 3 3 6 0 8M26 20c-2-3 0-5 0-8 2 3 3 6 0 8M32 20c-2-3 0-5 0-8 2 3 3 6 0 8M38 20c-2-3 0-5 0-8 2 3 3 6 0 8M44.500 20c-2-3 0-5 0-8 2 3 3 6 0 8M51 20c-2-3 0-5 0-8 2 3 3 6 0 8',
  disciples: 'M10 39h44l-8 10H19zM29 39V11M31 14c10 4 14 12 14 20H31M27 17c-7 4-10 10-11 17h11M8 55c4-4 8 3 12 0s8 3 12 0 8 3 12 0 8 3 12 0',
};

/* the engraved medallion every emblem sits in */
const hatching = Array.from({ length: 60 }, (_, i) => {
  const a = (i / 60) * Math.PI * 2;
  const p = r => `${(32 + Math.cos(a) * r).toFixed(1)} ${(32 + Math.sin(a) * r).toFixed(1)}`;
  return `M${p(33.5)}L${p(i % 2 ? 36 : 37.5)}`;
}).join('');

export function emblem(category) {
  const d = EMBLEMS[category] || EMBLEMS.books;
  return `<svg class="hs-emblem" viewBox="-7 -7 78 78" aria-hidden="true" focusable="false">
<circle class="hs-medal" cx="32" cy="32" r="31"/><path class="hs-rays" d="${hatching}"/><circle class="hs-ring" cx="32" cy="32" r="27.5"/>
<path class="hs-line" d="${d}"/></svg>`;
}

/* [outline, facets]; a different shape for every tier so colour is not the only clue */
const GEMS = {
  0: ['M24 9a15 15 0 1 0 0 30a15 15 0 1 0 0-30z', 'M18 18l12 12M30 18L18 30'],
  1: ['M24 9a15 15 0 1 0 0 30a15 15 0 1 0 0-30z', 'M17 20c2-4 6-6 10-6M19 32l10 0 6-9'],
  2: ['M24 5c8 11 13 17 13 25a13 13 0 0 1-26 0c0-8 5-14 13-25z', 'M24 5l-6 23 6 15 6-15zM11 30l7-2M37 30l-7-2'],
  3: ['M24 4l17 20-17 20L7 24z', 'M7 24h34M24 4l-7 20 7 20 7-20z'],
  4: ['M14 7h20l10 17-10 17H14L4 24z', 'M18 15h12l6 9-6 9H18l-6-9zM14 7l4 8M34 7l-4 8M44 24h-8M34 41l-4-8M14 41l4-8M4 24h8'],
  5: ['M24 2l6 12 12-4-4 12 8 8-12 4 0 12-10-8-10 8 0-12L2 30l8-8L6 10l12 4z', 'M24 14l9 9-9 12-9-12zM24 2v12M42 10l-9 13M6 10l9 13M24 35v3'],
  6: ['M13 8h22l11 13-22 25L2 21z', 'M2 21h44M13 8l4 13 7 25 7-25 4-13M17 21l7-13 7 13'],
};

export function gem(tier) {
  const [outline, facets] = GEMS[tier] || GEMS[0];
  return `<svg class="hs-gem hs-gem-${tier}" viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path class="hs-stone" d="${outline}"/><path class="hs-facet" d="${facets}"/></svg>`;
}
