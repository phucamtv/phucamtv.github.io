/* Six tiers. Editorial ranks today; anonymous answer counts can refine them
   later, but a published challenge keeps the tiers it was published with. */

export const TIERS = [
  { tier: 1, key: 'common', points: 50, mark: '🟢', vi: 'Phổ biến', en: 'Common' },
  { tier: 2, key: 'uncommon', points: 100, mark: '🟡', vi: 'Ít gặp', en: 'Uncommon' },
  { tier: 3, key: 'rare', points: 200, mark: '🔵', vi: 'Hiếm', en: 'Rare' },
  { tier: 4, key: 'epic', points: 300, mark: '🟣', vi: 'Rất hiếm', en: 'Epic' },
  { tier: 5, key: 'legendary', points: 500, mark: '🟠', vi: 'Cực hiếm', en: 'Legendary' },
  { tier: 6, key: 'treasure', points: 800, mark: '💎', vi: 'Kho báu ẩn', en: 'Hidden Treasure' },
];
export const MISS_MARK = '🔴';
export const tierInfo = tier => TIERS[tier - 1] || null;
export const pointsFor = tier => tierInfo(tier)?.points || 0;

export const MIN_SAMPLE = 200;
const PRIOR_WEIGHT = 100;
/* how often an answer of each editorial tier is expected, relative to the others */
const EXPECTED = [32, 16, 8, 4, 2, 1];

/* Phase 2. `editorial` is {id: tier}; `counts` is {id: times chosen} for one
   question in one language. Below MIN_SAMPLE the editorial ranking stands.
   Otherwise answers are ordered by their smoothed share and dealt the same
   number of places in each tier as the editors gave. */
export function empiricalTiers(editorial, counts = {}, minSample = MIN_SAMPLE) {
  const ids = Object.keys(editorial);
  const total = ids.reduce((n, id) => n + (counts[id] || 0), 0);
  if (total < minSample) return { ...editorial };
  const mass = ids.reduce((n, id) => n + EXPECTED[editorial[id] - 1], 0);
  const share = id => ((counts[id] || 0) + PRIOR_WEIGHT * EXPECTED[editorial[id] - 1] / mass) / (total + PRIOR_WEIGHT);
  const ranked = [...ids].sort((a, b) => share(b) - share(a) || editorial[a] - editorial[b] || a.localeCompare(b));
  const places = ids.map(id => editorial[id]).sort((a, b) => a - b);
  return Object.fromEntries(ranked.map((id, i) => [id, places[i]]));
}
