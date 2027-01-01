/* The best score of the level being played, as a game shows it. */
import { h } from './dom.js';

/* Make one per round. `node` goes under the game; submit(value) keeps a finished
   round and says whether it is a new record. */
export function recordLine(pa, { mode, unit }) {
  const query = { mode, level: pa.level, lang: 'vi', rules: 1 };
  const node = h('p', { class: 'game-record' });
  const render = best => {
    node.textContent = best ? `Kỷ lục mức này: ${best.value} ${unit}` : 'Mức này chưa có kỷ lục.';
  };
  render(pa.scores.best(query));
  return {
    node,
    submit(value) {
      if (!value) return false; // nothing right is no record
      const { best, isNew } = pa.scores.submit({ ...query, value, unit, better: 'high' });
      render(best);
      return isNew;
    },
  };
}
