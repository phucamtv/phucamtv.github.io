/* Ghép Ý Nghĩa: tap an item, then its meaning.
   The rules (the draw, the order, right or wrong, the score) are WebAssembly, written in Blood:
   tools/blood/parable-pairs/. This file shows them.
   pa.data is built by layouts/partials/games/parables.html. */
import { loadWasm } from '../kit/wasm.js';
import { recordLine } from '../kit/record.js';
import { h } from '../kit/dom.js';
import { setDrawn } from '../shared/bankinfo.js';
import rules from '../wasm/parable-pairs.js';

export const PAIRS = { easy: 3, normal: 5, hard: 7 };

/* what a tap did: the numbers of pairs.blood */
export const TAP = { IGNORED: 0, PICKED: 1, DROPPED: 2, NO_ITEM: 3, WRONG: 4, RIGHT: 5, FINISHED: 6 };

const randomSeed = () => crypto.getRandomValues(new BigUint64Array(1))[0];

/* A round of up to `want` of these items. `items` holds the drawn ones in the order of their
   cards; meaning card n belongs to item card meanings[n]. */
export async function createRound(list, want, seed = randomSeed()) {
  const wasm = await loadWasm(rules);
  const names = [...new Set(list.map(x => x.group).filter(Boolean))];
  const groups = list.map(x => names.indexOf(x.group) + 1); // 0: no group
  const alloc = numbers => {
    const at = wasm.blood_alloc(Math.max(4, numbers * 4), 16) >>> 0;
    if (!at) throw new Error('out of WebAssembly memory');
    return at;
  };
  const numbers = (at, length) => new Uint32Array(wasm.memory.buffer, at, length); // a new view: memory may have grown
  const input = alloc(groups.length);
  const round = alloc(25); // struct Round
  numbers(input, groups.length).set(groups);
  wasm.pairs_start(input, groups.length, want, seed, round);
  const [total] = numbers(round, 1);
  const field = at => Array.from(numbers(round + at * 4, total));
  return {
    items: field(4).map(i => list[i]),
    meanings: field(11),
    tapItem: card => wasm.pairs_tap_item(round, card),
    tapMeaning: card => wasm.pairs_tap_meaning(round, card),
    wrong: () => numbers(round, 2)[1],
    score: () => wasm.pairs_score(round),
  };
}

const svg = name => document.createElementNS('http://www.w3.org/2000/svg', name);

export async function mount(el, pa) {
  const round = await createRound(pa.data, PAIRS[pa.level]);
  const { items } = round;
  const total = items.length;
  const record = recordLine(pa, { mode: 'pairs', unit: 'điểm' });
  setDrawn(total);
  const links = []; // [item card, meaning card] of each right pair
  let selected = null;

  const pips = items.map(() => h('span', { class: 'pp-pip' }));
  const count = h('span', { class: 'pp-count' }, `0 / ${total}`);
  const status = h('p', { class: 'pp-status', role: 'status' }, 'Chạm một mục, rồi chạm ý nghĩa của nó.');
  const result = h('div', { role: 'status' });

  const card = (kind, text, onclick) => h('button', { type: 'button', class: `pp-card ${kind}`, onclick },
    h('span', { class: 'pp-text' }, text), h('span', { class: 'pp-badge' }));
  const left = items.map((item, i) => {
    const button = card('pp-parable', item.title, () => select(button, i));
    button.setAttribute('aria-pressed', 'false');
    button.dataset.autofocus = '';
    return button;
  });
  const right = round.meanings.map((item, i) => {
    const button = card('pp-meaning', items[item].meaning, e => match(button, i, e.detail === 0));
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

  function select(button, i) {
    const did = round.tapItem(i);
    if (did === TAP.DROPPED) arm(null);
    if (did !== TAP.PICKED) return;
    arm(button);
    status.textContent = 'Giờ chạm vào ý nghĩa tương ứng.';
  }

  function match(button, i, byKeyboard) {
    const did = round.tapMeaning(i);
    if (did === TAP.IGNORED) return;
    if (did === TAP.NO_ITEM) {
      status.textContent = 'Chạm một mục trước đã.';
      return;
    }
    if (did === TAP.WRONG) {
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
    if (did === TAP.FINISHED) return finish();
    status.textContent = 'Đúng! Tiếp tục.';
    if (byKeyboard) left.find(b => !b.classList.contains('matched')).focus();
  }

  function finish() {
    const score = round.score();
    const wrong = round.wrong();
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
