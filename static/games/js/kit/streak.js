/* The streak as a game shows it: the tally and the line that explains it. */
import { createStreak } from './scores.js';
import { h } from './dom.js';

/* Make one per round. `nodes` go under the game; miss() and solve() as in createStreak. */
export function streakPanel(pa, options) {
  const streak = createStreak(pa, options);
  const tally = h('p', { class: 'game-streak' });
  const render = () => {
    tally.textContent = `Chuỗi đang có: ${streak.current()} ${options.unit} · Dài nhất: ${streak.best()} ${options.unit}`;
  };
  render();
  return {
    nodes: [tally, h('p', { class: 'note' },
      'Chuỗi tăng khi bạn giải một câu mà không sai lần nào và không xem đáp án. Tính riêng cho mỗi độ khó và ngôn ngữ.')],
    miss() {
      streak.miss();
      render();
    },
    solve() {
      streak.solve();
      render();
    },
  };
}
