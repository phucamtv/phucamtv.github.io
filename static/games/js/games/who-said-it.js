/* Ai Đã Nói?: pick who said these words of the Bible.
   pa.data is built by layouts/partials/games/quotes.html. */
import { shuffle } from '../kit/random.js';
import { createCountdown } from '../kit/clock.js';
import { recordLine } from '../kit/record.js';
import { h } from '../kit/dom.js';

export const ROUNDS = { easy: 5, normal: 8, hard: 8 };

/* the clock of the hard level, for one quote: time to read it and four names */
export const SECONDS = 30;

export function drawQuiz(quotes, level, random = Math.random) {
  return shuffle(quotes, random).slice(0, ROUNDS[level])
    .map(q => ({ ...q, options: shuffle(q.options, random) }));
}

export async function mount(el, pa) {
  const quiz = drawQuiz(pa.data, pa.level);
  const record = recordLine(pa, { mode: 'quiz', unit: 'câu đúng' });
  const hard = pa.level === 'hard';
  let index = 0;
  let right = 0;
  let answered = false;
  let countdown = null;
  let ticking = null;

  const progress = h('p', { class: 'note' });
  const time = h('span');
  const timer = hard ? h('p', { class: 'wsi-timer', role: 'timer' }, 'Còn lại: ', time, ' giây') : null;
  const quote = h('blockquote', { tabindex: '-1', 'data-autofocus': '' });
  const options = h('div', { class: 'wsi-options', role: 'group', 'aria-label': 'Người nói' });
  const feedback = h('div', { class: 'wsi-feedback', role: 'status' });
  const next = h('button', { type: 'button', class: 'btn fill wsi-next', hidden: '', onclick: () => advance() });
  const resumeButton = h('button', { type: 'button', class: 'btn fill wsi-resume', onclick: () => resume() }, 'Tiếp tục');
  const pausedPanel = h('div', { class: 'panel wsi-paused', hidden: '' },
    h('p', {}, 'Đồng hồ đã dừng và câu hỏi được che lại.'), resumeButton);
  const body = h('div', { class: 'game-round' },
    progress, timer, pausedPanel, quote, options, feedback, next);
  el.append(body, record.node);

  function show() {
    const item = quiz[index];
    answered = false;
    progress.textContent = `Câu ${index + 1} / ${quiz.length}`;
    quote.textContent = `“${item.quote}”`;
    options.replaceChildren(...item.options.map(name => h('button', {
      type: 'button', onclick: e => answer(e.currentTarget),
    }, name)));
    feedback.replaceChildren();
    next.hidden = true;
    if (!hard) return;
    countdown = createCountdown(SECONDS * 1000);
    tick();
    ticking = setInterval(tick, 250);
  }

  /* the interval may be late: every move asks the clock first */
  function expired() {
    if (answered || !hard || countdown.left() > 0) return answered;
    reveal(null, 'Hết giờ!');
    return true;
  }

  function tick() {
    time.textContent = Math.ceil(countdown.left() / 1000);
    expired();
  }

  function answer(button) {
    if (expired()) return;
    const correct = button.textContent === quiz[index].answer;
    if (correct) right++;
    reveal(button, correct ? 'Đúng rồi!' : 'Chưa đúng.');
  }

  function reveal(chosen, verdict) {
    const item = quiz[index];
    const correct = chosen?.textContent === item.answer;
    answered = true;
    clearInterval(ticking);
    pa.sound.play(correct ? 'correct' : 'wrong');
    next.textContent = index + 1 < quiz.length ? 'Câu tiếp' : 'Xem kết quả';
    next.hidden = false;
    next.focus(); // before the options lock, so the focus is never dropped
    for (const button of options.children) {
      if (button.textContent === item.answer) button.classList.add('correct');
      else if (button === chosen) button.classList.add('wrong');
      button.disabled = true;
    }
    feedback.replaceChildren(
      h('p', { class: 'wsi-verdict' }, correct ? verdict : `${verdict} Người nói: ${item.answer}.`),
      h('p', { class: 'wsi-reference' }, item.reference));
  }

  function advance() {
    index++;
    if (index < quiz.length) {
      show();
      quote.focus();
    } else {
      finish();
    }
  }

  function finish() {
    const isNew = record.submit(right);
    for (const node of [progress, timer, pausedPanel, quote, options, next]) node?.remove();
    feedback.replaceChildren(h('p', { class: 'quote' },
      `Bạn đúng ${right} / ${quiz.length} câu.${isNew ? ' Kỷ lục mới!' : ''}`));
    pa.ui.end(body, { again: 'Chơi lại' })?.focus();
  }

  /* stopped, the question is covered too, so the clock cannot be cheated */
  const cover = on => {
    for (const node of [quote, options]) node.hidden = on;
    pausedPanel.hidden = !on;
  };

  function resume() {
    countdown.resume();
    cover(false);
    options.querySelector('button')?.focus({ preventScroll: true });
  }

  show();

  return {
    pause() {
      if (!hard || expired()) return;
      const hadFocus = body.contains(document.activeElement);
      countdown.pause();
      cover(true);
      if (hadFocus) resumeButton.focus({ preventScroll: true });
    },
    destroy() {
      answered = true;
      clearInterval(ticking);
      el.replaceChildren();
    },
  };
}
