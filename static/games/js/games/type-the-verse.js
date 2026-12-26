import { saveScore, signalFinished, replayButton } from '../shared/scoring.js';
import { playSound } from '../shared/sound.js';
const versesData = window.GAME_DATA;

export function normalize(text) {
  // punctuation the reader types is not held against them
  return String(text).toLowerCase().replace(/’/g, "'").replace(/[^\p{L}\p{N}'\s-]/gu, '').trim().replace(/\s+/g, ' ');
}

export function blankOut(words) {
  const display = words.map((w, i) => (i > 0 && i % 2 === 1 ? null : w));
  const blanks = display.map((w, i) => (w === null ? i : -1)).filter((i) => i >= 0);
  return { display, blanks };
}

export function isCorrect(input, target) {
  return normalize(input) === normalize(target);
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
  const words = verse.words;

  if (difficulty === 'easy') return runWordByWord(container, verse, words);
  if (difficulty === 'normal') return runFillBlank(container, verse, words);
  return runFromMemory(container, verse, words);
}

function makeFinish() {
  let finished = false;
  return function finish(container, label, solved) {
    if (finished) return;
    finished = true;
    if (solved) saveScore('type-the-verse', 1);
    if (label) container.insertAdjacentHTML('beforeend', `<p class="ttv-result" role="status">${label}</p>`);
    container.querySelectorAll('button, input, textarea').forEach((el) => (el.disabled = true));
    replayButton(container, 'Câu khác');
    signalFinished(container);
  };
}

// ---- easy: word by word ----
function runWordByWord(container, verse, words) {
  const finish = makeFinish();
  let index = 0;

  function render() {
    container.innerHTML = `
      <p class="ttv-reference" lang="en">${verse.reference}</p>
      <p class="ttv-prompt">Gõ từ này: <strong lang="en">${words[index]}</strong></p>
      <p class="ttv-so-far" lang="en"></p>
      <div class="ttv-line">
        <input type="text" class="ttv-input" aria-label="Gõ từ" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" />
        <button type="button" class="btn fill ttv-next">Tiếp</button>
      </div>
      <p class="ttv-status" role="status"></p>
    `;
    const input = container.querySelector('.ttv-input');
    input.focus();
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submit();
    });
    container.querySelector('.ttv-next').addEventListener('click', submit);
    container.querySelector('.ttv-status').textContent = `Từ ${index + 1} / ${words.length}`;
  }

  function submit() {
    const input = container.querySelector('.ttv-input');
    const status = container.querySelector('.ttv-status');
    if (isCorrect(input.value, words[index])) {
      playSound('correct');
      index++;
      if (index >= words.length) {
        container.innerHTML = `
          <p class="ttv-reference" lang="en">${verse.reference}</p>
          <p class="ttv-verse" lang="en">${words.join(' ')}</p>
        `;
        finish(container, 'Bạn đã gõ trọn câu!', true);
        return;
      }
      render();
      container.querySelector('.ttv-so-far').textContent = words.slice(0, index).join(' ');
    } else {
      playSound('wrong');
      const statusEl = container.querySelector('.ttv-status');
      statusEl.textContent = `Chưa đúng, từ cần gõ là “${words[index]}”. Thử lại.`;
      input.value = '';
      input.focus();
    }
  }

  render();
  return function cleanup() { container.innerHTML = ''; };
}

// ---- normal: fill in the blank ----
function runFillBlank(container, verse, words) {
  const finish = makeFinish();
  const { display, blanks } = blankOut(words);
  const answers = blanks.map((i) => words[i]);

  container.innerHTML = `
    <p class="ttv-reference" lang="en">${verse.reference}</p>
    <p class="ttv-verse" lang="en">${
      display.map((w) => (w === null ? '_____' : w)).join(' ')
    }</p>
    <div class="ttv-blanks"></div>
    <button type="button" class="btn fill ttv-check">Kiểm tra</button>
    <p class="ttv-status" role="status"></p>
  `;

  const blanksEl = container.querySelector('.ttv-blanks');
  blanks.forEach((i, n) => {
    const label = document.createElement('label');
    label.className = 'ttv-blank';
    label.textContent = `Chỗ trống ${n + 1}: `;
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'ttv-blank-input';
    input.autocomplete = 'off';
    input.autocapitalize = 'off';
    input.spellcheck = false;
    label.appendChild(input);
    // correction hint shown next to the input (never mutates input.value)
    const hint = document.createElement('span');
    hint.className = 'ttv-hint';
    label.appendChild(hint);
    blanksEl.appendChild(label);
  });

  container.querySelector('.ttv-check').addEventListener('click', () => {
    const inputs = [...container.querySelectorAll('.ttv-blank-input')];
    const hints = [...container.querySelectorAll('.ttv-hint')];
    let correctCount = 0;
    inputs.forEach((input, n) => {
      const ok = isCorrect(input.value, answers[n]);
      input.classList.remove('correct', 'wrong');
      input.classList.add(ok ? 'correct' : 'wrong');
      if (ok) {
        correctCount++;
        hints[n].textContent = '';
      } else {
        hints[n].textContent = `→ ${answers[n]}`;
      }
    });
    playSound(correctCount === inputs.length ? 'correct' : 'wrong');
    const status = container.querySelector('.ttv-status');
    const allCorrect = correctCount === inputs.length;
    if (allCorrect) {
      status.textContent = `Đúng cả ${inputs.length} chỗ trống!`;
      finish(container, '', true);
    } else {
      status.textContent = `Đúng ${correctCount} / ${inputs.length} chỗ. Có gợi ý bên cạnh, sửa rồi bấm Kiểm tra.`;
    }
  });

  return function cleanup() { container.innerHTML = ''; };
}

// ---- hard: from memory ----
function runFromMemory(container, verse, words) {
  const finish = makeFinish();
  container.innerHTML = `
    <p class="ttv-reference">Gõ theo trí nhớ: <span lang="en">${verse.reference}</span></p>
    <textarea class="ttv-memory" rows="4" aria-label="Gõ cả câu" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" lang="en"></textarea>
    <div class="btns">
      <button type="button" class="btn fill ttv-check">Kiểm tra</button>
      <button type="button" class="btn quiet ttv-reveal">Hiện đáp án</button>
    </div>
    <p class="ttv-status" role="status"></p>
  `;

  const check = () => {
    const text = container.querySelector('.ttv-memory').value;
    const target = words.join(' ');
    const status = container.querySelector('.ttv-status');
    if (isCorrect(text, target)) {
      playSound('correct');
      status.textContent = 'Đúng từng chữ!';
      finish(container, '', true);
    } else {
      playSound('wrong');
      status.textContent = 'Chưa khớp. Sửa rồi bấm Kiểm tra, hoặc xem đáp án.';
    }
  };

  container.querySelector('.ttv-check').addEventListener('click', check);
  container.querySelector('.ttv-reveal').addEventListener('click', () => {
    container.querySelector('.ttv-memory').value = words.join(' ');
    container.querySelector('.ttv-status').textContent = 'Đã hiện đáp án, lần này không tính điểm.';
    playSound('wrong');
    finish(container, '', false);
  });

  return function cleanup() { container.innerHTML = ''; };
}
