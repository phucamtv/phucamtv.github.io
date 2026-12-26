import { getHighScore, saveScore, signalFinished } from '../shared/scoring.js';
import { playSound } from '../shared/sound.js';
import { setBest, setDrawn } from '../shared/bankinfo.js';
const booksData = window.GAME_DATA;

export function pickBooks(books, difficulty) {
  const t = difficulty === 'easy' ? 'OT' : difficulty === 'normal' ? 'NT' : null;
  const filtered = t ? books.filter((b) => b.testament === t) : books.slice();
  return filtered.sort((a, b) => a.order - b.order);
}

export function scorePlacement(correctOrder, placed) {
  let score = 0;
  for (let i = 0; i < correctOrder.length; i++) {
    if (placed[i] && placed[i].order === correctOrder[i].order) score++;
  }
  return score;
}

export function init(container, difficulty) {
  const correct = pickBooks(booksData, difficulty);
  const N = correct.length;

  // Fisher–Yates shuffle of the books for the pool.
  const shuffled = correct.slice();
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  // book.order -> book, so a chip's data-order attribute can be resolved back.
  const byOrder = new Map(correct.map((b) => [b.order, b]));

  let best = getHighScore('books-builder');
  let dragged = null;

  container.innerHTML = `
    <p class="bb-help">Chạm vào tên sách theo đúng thứ tự: sách sẽ vào ô trống đầu tiên. Chạm sách đã đặt để trả lại. Trên máy tính còn có thể kéo thả.</p>
    <p class="note">Mức dễ: 39 sách Cựu Ước · vừa: 27 sách Tân Ước · khó: cả 66 sách.</p>
    <div class="bb-board">
      <div>
        <h2 class="bb-col-label">Còn lại</h2>
        <div class="bb-pool" id="bb-pool"></div>
      </div>
      <div>
        <h2 class="bb-col-label">Thứ tự của bạn</h2>
        <div class="bb-slots" id="bb-slots"></div>
      </div>
    </div>
    <div class="bb-controls">
      <button type="button" class="btn fill bb-check" id="bb-check">Kiểm tra thứ tự</button>
      <button type="button" class="btn quiet" id="bb-reset">Xếp lại</button>
      <p class="bb-result" id="bb-result" role="status"></p>
    </div>
    <div class="bb-finish" id="bb-finish">
      <div class="bb-seal" aria-hidden="true">✓</div>
      <div>
        <h3>Đúng thứ tự!</h3>
        <p>Bạn đã xếp đúng tất cả. Máy đã lưu kết quả.</p>
      </div>
    </div>
  `;

  const pool = container.querySelector('#bb-pool');
  const slotsEl = container.querySelector('#bb-slots');
  const checkBtn = container.querySelector('#bb-check');
  const resetBtn = container.querySelector('#bb-reset');
  const resultEl = container.querySelector('#bb-result');
  const finishEl = container.querySelector('#bb-finish');

  function makeChip(book) {
    // a div, not a button: some browsers cannot drag buttons
    const chip = document.createElement('div');
    chip.className = 'bb-chip';
    chip.setAttribute('role', 'button');
    chip.tabIndex = 0;
    chip.lang = 'en';
    chip.draggable = true;
    chip.dataset.order = book.order;
    chip.innerHTML =
      `<span class="bb-grip" aria-hidden="true">⠿</span><span class="bb-name"></span>`;
    chip.querySelector('.bb-name').textContent = book.name;
    chip.addEventListener('dragstart', (e) => {
      dragged = chip;
      chip.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', book.name);
    });
    chip.addEventListener('click', () => move(chip));
    chip.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      move(chip);
    });
    chip.addEventListener('dragend', () => {
      chip.classList.remove('dragging');
      dragged = null;
    });
    return chip;
  }

  function clearMarks() {
    slotsEl.querySelectorAll('.bb-slot').forEach((s) => {
      s.classList.remove('correct', 'wrong', 'shake');
      const m = s.querySelector('.bb-mark');
      if (m) m.textContent = '';
      const h = s.querySelector('.bb-hint');
      if (h) h.remove();
    });
    resultEl.textContent = '';
    finishEl.classList.remove('show');
  }

  function refreshDropStates() {
    slotsEl.querySelectorAll('.bb-drop').forEach((d) => {
      const has = !!d.querySelector('.bb-chip');
      d.classList.toggle('filled', has);
      d.classList.toggle('empty', !has);
      const ph = d.querySelector('.bb-ph');
      if (ph) ph.style.display = has ? 'none' : '';
    });
  }

  // Tap or Enter: into the first empty slot, or back to the pool.
  function move(chip) {
    const placedAlready = chip.parentElement !== pool;
    const empty = [...slotsEl.querySelectorAll('.bb-drop')].find((d) => !d.querySelector('.bb-chip'));
    if (!placedAlready && !empty) return;
    const next = chip.nextElementSibling || chip.previousElementSibling;
    clearMarks();
    (placedAlready ? pool : empty).appendChild(chip);
    refreshDropStates();
    const slotNo = [...slotsEl.querySelectorAll('.bb-drop')].indexOf(empty) + 1;
    resultEl.textContent = placedAlready ? `Đã trả lại ${chip.querySelector('.bb-name').textContent}.` : `Ô ${slotNo}: ${chip.querySelector('.bb-name').textContent}`;
    if (document.activeElement === document.body) (placedAlready ? chip : next || chip).focus({ preventScroll: true });
  }

  function makeDropTarget(el, isPool) {
    el.addEventListener('dragover', (e) => {
      e.preventDefault();
      el.classList.add('dragover');
    });
    el.addEventListener('dragleave', () => el.classList.remove('dragover'));
    el.addEventListener('drop', (e) => {
      e.preventDefault();
      el.classList.remove('dragover');
      if (!dragged) return;
      clearMarks();
      if (isPool) {
        pool.appendChild(dragged);
      } else {
        // dropping onto an occupied slot returns the resident chip to the pool
        const existing = el.querySelector('.bb-chip');
        if (existing && existing !== dragged) pool.appendChild(existing);
        el.appendChild(dragged);
      }
      refreshDropStates();
    });
  }

  // Build the pool.
  shuffled.forEach((b) => pool.appendChild(makeChip(b)));
  makeDropTarget(pool, true);

  // Build N numbered slots.
  for (let i = 0; i < N; i++) {
    const slot = document.createElement('div');
    slot.className = 'bb-slot';
    slot.innerHTML = `
      <div class="bb-slot-num">${i + 1}</div>
      <div class="bb-drop empty">
        <span class="bb-ph">ô trống</span>
        <span class="bb-mark"></span>
      </div>`;
    const drop = slot.querySelector('.bb-drop');
    makeDropTarget(drop, false);
    slotsEl.appendChild(slot);
  }

  // Read the current placement as an array aligned to slot index.
  function readPlaced() {
    const drops = [...slotsEl.querySelectorAll('.bb-drop')];
    return drops.map((d) => {
      const chip = d.querySelector('.bb-chip');
      return chip ? byOrder.get(Number(chip.dataset.order)) : null;
    });
  }

  function check() {
    const placed = readPlaced();
    const slots = [...slotsEl.querySelectorAll('.bb-slot')];
    slots.forEach((slot, i) => {
      const drop = slot.querySelector('.bb-drop');
      const mark = slot.querySelector('.bb-mark');
      const oldHint = slot.querySelector('.bb-hint');
      if (oldHint) oldHint.remove();
      slot.classList.remove('correct', 'wrong', 'shake');
      if (placed[i] && placed[i].order === correct[i].order) {
        slot.classList.add('correct');
        mark.textContent = '✓';
      } else {
        slot.classList.add('wrong', 'shake');
        mark.textContent = '✕';
        setTimeout(() => slot.classList.remove('shake'), 300);
        const hint = document.createElement('span');
        hint.className = 'bb-hint';
        hint.textContent = `đúng là ${correct[i].name}`;
        drop.appendChild(hint);
      }
    });

    const score = scorePlacement(correct, placed);
    resultEl.innerHTML =
      `Đúng chỗ <b>${score}/${N}</b> sách. ` +
      (score === N ? 'Chính xác!' : 'Sửa các ô có dấu ✕ rồi kiểm tra lại.');

    if (score > best) {
      best = score;
      saveScore('books-builder', score);
      setBest(best);
    }

    if (score === N) {
      playSound('correct');
      finishEl.classList.add('show');
      signalFinished(container);
    } else {
      playSound('wrong');
    }
  }

  function reset() {
    clearMarks();
    // collect every chip (in pool or slots) and re-shuffle back into the pool
    const chips = [...container.querySelectorAll('.bb-chip')];
    for (let i = chips.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [chips[i], chips[j]] = [chips[j], chips[i]];
    }
    chips.forEach((c) => pool.appendChild(c));
    refreshDropStates();
  }

  checkBtn.addEventListener('click', check);
  resetBtn.addEventListener('click', reset);

  setDrawn(N);
  setBest(best);
  refreshDropStates();

  return function cleanup() {
    container.innerHTML = '';
  };
}
