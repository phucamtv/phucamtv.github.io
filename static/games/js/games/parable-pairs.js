/* Ghép Ý Nghĩa: tap an item, then its meaning.
   pa.data is built by layouts/partials/games/parables.html. */
import { shuffle } from '../kit/random.js';
import { recordLine } from '../kit/record.js';
import { h } from '../kit/dom.js';
import { setDrawn } from '../shared/bankinfo.js';

export const PAIRS = { easy: 3, normal: 5, hard: 7 };

/* `count` items at random, never two of one group: their meanings could both fit. */
export function drawPairs(items, count, random = Math.random) {
  const taken = new Set();
  const out = [];
  for (const item of shuffle(items, random)) {
    if (out.length === count) break;
    if (item.group) {
      if (taken.has(item.group)) continue;
      taken.add(item.group);
    }
    out.push(item);
  }
  return out;
}

export const pairScore = (total, wrong) => Math.max(0, total - wrong);

const svg = name => document.createElementNS('http://www.w3.org/2000/svg', name);

export async function mount(el, pa) {
  const items = drawPairs(pa.data, PAIRS[pa.level]);
  const total = items.length;
  const record = recordLine(pa, { mode: 'pairs', unit: 'điểm' });
  setDrawn(total);
  const links = []; // [item card, meaning card] of each right pair
  let selected = null;
  let wrong = 0;

  const pips = items.map(() => h('span', { class: 'pp-pip' }));
  const count = h('span', { class: 'pp-count' }, `0 / ${total}`);
  const status = h('p', { class: 'pp-status', role: 'status' }, 'Chạm một mục, rồi chạm ý nghĩa của nó.');
  const result = h('div', { role: 'status' });

  const card = (kind, text, onclick) => h('button', { type: 'button', class: `pp-card ${kind}`, onclick },
    h('span', { class: 'pp-text' }, text), h('span', { class: 'pp-badge' }));
  const left = items.map(item => {
    const button = card('pp-parable', item.title, () => select(button));
    button.setAttribute('aria-pressed', 'false');
    button.dataset.autofocus = '';
    return button;
  });
  const meaningOf = new Map(left.map((button, i) => [button, items[i].meaning]));
  const right = shuffle(items).map(item => {
    const button = card('pp-meaning', item.meaning, e => match(button, item.meaning, e.detail === 0));
    return button;
  });

  const lines = svg('svg');
  lines.setAttribute('class', 'pp-links');
  lines.setAttribute('aria-hidden', 'true');
  const column = (title, cards) => h('div', {},
    h('h2', {}, title), h('div', { class: 'pp-list' }, ...cards));
  const board = h('div', { class: 'pp-board' }, column('Mục', left), column('Ý nghĩa', right));
  const body = h('div', { class: 'game-round' },
    h('div', { class: 'pp-head' },
      h('div', { class: 'pp-progress' }, h('span', { class: 'pp-pips' }, ...pips), count)),
    status,
    h('div', { class: 'pp-stage' }, lines, board),
    result);
  el.append(body, record.node);

  /* a curve from the item's right edge to the meaning's left edge */
  function drawLink([a, b]) {
    const s = lines.getBoundingClientRect();
    if (!s.width) return; // one column: no connectors
    const ra = a.getBoundingClientRect();
    const rb = b.getBoundingClientRect();
    const x1 = ra.right - s.left;
    const y1 = ra.top - s.top + ra.height / 2;
    const x2 = rb.left - s.left;
    const y2 = rb.top - s.top + rb.height / 2;
    const mx = (x1 + x2) / 2;
    const path = svg('path');
    path.setAttribute('d', `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`);
    lines.append(path);
  }
  /* the cards move with the window and with the reader's text size */
  const watcher = new ResizeObserver(() => {
    lines.replaceChildren();
    links.forEach(drawLink);
  });
  watcher.observe(board);

  function arm(button) {
    selected?.classList.remove('selected');
    selected?.setAttribute('aria-pressed', 'false');
    selected = button;
    selected?.classList.add('selected');
    selected?.setAttribute('aria-pressed', 'true');
    board.classList.toggle('armed', !!selected);
  }

  function select(button) {
    if (button.classList.contains('matched')) return;
    if (button === selected) return arm(null);
    arm(button);
    status.textContent = 'Giờ chạm vào ý nghĩa tương ứng.';
  }

  function match(button, meaning, byKeyboard) {
    if (button.classList.contains('matched')) return;
    if (!selected) {
      status.textContent = 'Chạm một mục trước đã.';
      return;
    }
    if (meaningOf.get(selected) !== meaning) {
      wrong++;
      pa.sound.play('wrong');
      arm(null);
      status.textContent = 'Chưa đúng, thử lại.';
      button.classList.add('shake', 'wrong');
      setTimeout(() => button.classList.remove('shake', 'wrong'), 600);
      return;
    }
    const pair = [selected, button];
    links.push(pair);
    arm(null);
    for (const node of pair) {
      node.classList.add('matched');
      node.setAttribute('aria-disabled', 'true');
      node.querySelector('.pp-badge').textContent = links.length;
    }
    drawLink(pair);
    pa.sound.play('correct');
    pips[links.length - 1].classList.add('filled');
    count.textContent = `${links.length} / ${total}`;
    if (links.length === total) return finish();
    status.textContent = 'Đúng! Tiếp tục.';
    if (byKeyboard) left.find(b => !b.classList.contains('matched')).focus();
  }

  function finish() {
    const score = pairScore(total, wrong);
    const isNew = record.submit(score);
    status.textContent = '';
    result.className = 'pp-finish';
    result.append(
      h('span', { class: 'pp-seal', 'aria-hidden': 'true' }, '✦'),
      h('div', {},
        h('h3', {}, wrong ? 'Đã ghép xong!' : 'Tuyệt, ghép đúng hết!'),
        h('p', {}, `${wrong ? `Sai ${wrong} lần. Điểm: ${score} / ${total}.` : `${total} cặp, không sai lần nào.`}${isNew ? ' Kỷ lục mới!' : ''}`)));
    pa.ui.end(body, { again: 'Chơi lại' })?.focus();
  }

  return {
    pause() {},
    destroy() {
      watcher.disconnect();
      el.replaceChildren();
    },
  };
}
