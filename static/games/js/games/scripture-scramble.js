import { saveScore, signalFinished, replayButton } from '../shared/scoring.js';
import { playSound } from '../shared/sound.js';
const versesData = window.GAME_DATA;

export function shuffle(words) {
  const out = words.slice();
  if (new Set(out).size <= 1) return out;
  // Fisher-Yates, re-rolling until the order actually changes.
  do {
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
  } while (JSON.stringify(out) === JSON.stringify(words));
  return out;
}

export function isSolved(placed, correct) {
  if (placed.length !== correct.length) return false;
  return placed.every((w, i) => w !== null && w === correct[i]);
}

export function pickVerse(verses, difficulty) {
  const matching = verses.filter((v) => v.difficulty === difficulty);
  if (matching.length === 0) {
    throw new Error(`No verse for difficulty: ${difficulty}`);
  }
  return matching[Math.floor(Math.random() * matching.length)];
}

export function init(container, difficulty) {
  const verse = pickVerse(versesData, difficulty);
  const correct = verse.words;
  const hard = difficulty === 'hard';
  const TIME_LIMIT_MS = 90000;
  let timerHandle = null;
  let timerRemaining = TIME_LIMIT_MS;
  let finished = false;

  // placed[i] is the word in slot i, or null when empty.
  const placed = correct.map(() => null);
  // pool is the set of words not yet placed (with their pool-button index).
  let pool = shuffle(correct);

  render();

  function render() {
    container.innerHTML = `
      <p class="ss-reference" lang="en">${verse.reference}</p>
      <p class="note">Chạm các từ theo đúng thứ tự. Chạm từ đã đặt để trả lại.</p>
      <div class="ss-timer" role="timer" style="${hard ? '' : 'display:none'}">Còn lại: <span>${Math.max(0, timerRemaining / 1000)}</span> giây</div>
      <div class="ss-slots" lang="en"></div>
      <p class="ss-status" role="status"></p>
      <div class="ss-pool" lang="en"></div>
      <button type="button" class="btn quiet ss-reveal">Hiện đáp án</button>
    `;

    const slotsEl = container.querySelector('.ss-slots');
    placed.forEach((word, i) => {
      const slot = document.createElement('button');
      slot.type = 'button';
      slot.className = 'ss-slot' + (word ? ' filled' : '');
      slot.dataset.index = String(i);
      slot.textContent = word !== null ? word : '\u00a0'; // nbsp keeps empty slots sized
      slot.setAttribute('aria-label', word !== null ? word : `Ô trống ${i + 1}`);
      slot.addEventListener('click', () => removeFromSlot(i));
      slotsEl.appendChild(slot);
    });

    const poolEl = container.querySelector('.ss-pool');
    pool.forEach((word, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ss-word';
      btn.dataset.poolIndex = String(idx);
      btn.textContent = word;
      btn.addEventListener('click', () => placeWord(idx, btn));
      poolEl.appendChild(btn);
    });

    container.querySelector('.ss-reveal').addEventListener('click', reveal);

    if (hard && !timerHandle) startTimer();
  }

  function startTimer() {
    if (finished) return;
    timerHandle = setInterval(() => {
      timerRemaining -= 1000;
      const span = container.querySelector('.ss-timer span');
      if (span) span.textContent = String(Math.max(0, timerRemaining / 1000));
      if (timerRemaining <= 0) {
        clearInterval(timerHandle);
        timerHandle = null;
        timeUp();
      }
    }, 1000);
  }

  function placeWord(poolIndex, btn) {
    if (btn && btn.disabled) return; // guard against double-click before re-render
    if (btn) btn.disabled = true;
    const word = pool[poolIndex];
    if (word === undefined) return; // already consumed
    const emptyIndex = placed.indexOf(null);
    if (emptyIndex === -1) return; // no empty slot
    placed[emptyIndex] = word;
    pool = pool.filter((_, i) => i !== poolIndex);
    playSound('correct');
    render();
    if (pool.length === 0) checkSolution(false);
  }

  function removeFromSlot(slotIndex) {
    const word = placed[slotIndex];
    if (word === null) return;
    placed[slotIndex] = null;
    pool = [...pool, word];
    render();
  }

  function checkSolution(wasReveal) {
    if (isSolved(placed, correct)) {
      if (timerHandle) clearInterval(timerHandle);
      const status = container.querySelector('.ss-status');
      status.textContent = wasReveal ? 'Đã hiện đáp án, lần này không tính điểm.' : 'Đúng rồi!';
      playSound('correct');
      if (!wasReveal) saveScore('scripture-scramble', 1);
      finish();
    } else if (pool.length === 0) {
      // all slots filled but wrong: mark wrong slots, let player fix
      markWrongSlots();
      playSound('wrong');
      const status = container.querySelector('.ss-status');
      status.textContent = 'Chưa đúng. Chạm vào từ có dấu ✕ để trả lại rồi thử tiếp.';
    }
  }

  function markWrongSlots() {
    const slots = container.querySelectorAll('.ss-slot');
    correct.forEach((w, i) => {
      if (placed[i] !== w) slots[i].classList.add('wrong');
    });
  }

  function timeUp() {
    const status = container.querySelector('.ss-status');
    reveal();
    container.querySelector('.ss-status').textContent = 'Hết giờ! Đây là đáp án.';
  }

  function reveal() {
    finished = true;
    if (timerHandle) clearInterval(timerHandle);
    // fill correct answers into all slots
    for (let i = 0; i < correct.length; i++) placed[i] = correct[i];
    pool = [];
    render();
    checkSolution(true);
  }

  function finish() {
    // lock interaction
    container.querySelectorAll('button').forEach((b) => (b.disabled = true));
    replayButton(container, 'Câu khác');
    signalFinished(container);
  }

  return function cleanup() {
    if (timerHandle) clearInterval(timerHandle);
    container.innerHTML = '';
  };
}
