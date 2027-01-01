/* Gõ Nhanh Kinh Thánh: type verses word by word against the clock.
   pa.data is built by layouts/partials/games/verse-list.html.

   Words are read from the input box, never from key presses: phone keyboards send
   no useful keydown, Telex and VNI compose a word in place, and UniKey or EVKey
   replace letters with Backspace. A space or Enter ends a word. */
import { sameWord } from '../kit/grade.js';
import { words, exactKey } from '../hidden-scrolls/text.js';
import { inLanguage } from '../kit/verses.js';
import { shuffle } from '../kit/random.js';
import { createCountdown } from '../kit/clock.js';
import { h, onEnter } from '../kit/dom.js';

export const bibleLangs = ['vi', 'en'];

/* seconds */
export const DURATION = { easy: 30, normal: 60, hard: 120 };

/* Speed is right words per minute, a word being what stands between two spaces
   ("Giê-hô-va" is one). Bump when the counting changes: records are only compared
   within one version. */
export const RULES = 1;

/* bq:speed-typer:highscore is from the English-only game */
export const oldRecord = value => `${value} từ/phút (tiếng Anh)`;

const isWord = token => exactKey(token) !== '';

/* also right with a name's hyphens left out, wherever its tone marks sit */
const same = (typed, target) => sameWord(typed, target) || sameWord(typed, words(target).join(''));

/* "Giê" or "Giê hô" for "Giê-hô-va": the rest of the name is still coming */
const opensName = (typed, target) => {
  const got = words(typed);
  const parts = words(target);
  return got.length < parts.length && got.every((part, i) => part === parts[i]);
};

/* The words to type, without end: every verse in a random order, then again.
   at(i) → { word, ref } */
export function createStream(verses, lang, random = Math.random) {
  const list = [];
  let order = [];
  return {
    at(i) {
      while (i >= list.length) {
        if (!order.length) order = shuffle(verses, random);
        const { reference, text } = inLanguage(order.pop(), lang);
        const start = list.length;
        for (const token of text.split(/\s+/)) {
          if (isWord(token)) list.push({ word: token, ref: reference });
          else if (token && list.length > start) list[list.length - 1].word += ` ${token}`;
        }
      }
      return list[i];
    },
  };
}

/* What the player has sent, graded. `marks` has true or false for each word. */
export function createTyping(stream) {
  const marks = [];
  /* words at the start of the box already graded, while it may not be rewritten */
  let used = 0;
  const target = () => stream.at(marks.length).word;
  const grade = typed => marks.push(same(typed, target()));

  /* Grades the words of the box that a space has ended, or all of them on Enter.
     `rest` is what is left for the box to hold. */
  function take(value, enter = false) {
    const parts = String(value).split(/\s+/);
    const tail = enter ? '' : parts.pop();
    const ended = parts.filter(isWord);
    const from = marks.length;
    let held = []; // the first parts of a hyphenated name, typed with spaces
    for (let i = used; i < ended.length; i++) {
      const joined = [...held, ended[i]].join(' ');
      if (held.length && !same(joined, target()) && !opensName(joined, target())) {
        grade(held.join(' ')); // not that name after all
        held = [];
        used = i;
      }
      held.push(ended[i]);
      if (opensName(held.join(' '), target())) continue;
      grade(held.join(' '));
      held = [];
      used = i + 1;
    }
    if (enter && held.length) {
      grade(held.join(' '));
      held = [];
      used = ended.length;
    }
    return { graded: marks.slice(from), rest: [...held, tail].join(' ') };
  }

  return {
    marks,
    get index() { return marks.length; },
    take,
    /* the box now holds `rest` only */
    trimmed() { used = 0; },
    /* Time is up. A last word with no space after it counts if it is right;
       unfinished, it is not held against the player. */
    finish(value) {
      const { rest } = take(value);
      if (isWord(rest) && same(rest, target())) grade(rest);
    },
  };
}

export function summary(marks, seconds) {
  const right = marks.filter(Boolean).length;
  return {
    right,
    wrong: marks.length - right,
    wpm: Math.round(right * 60 / seconds),
    accuracy: marks.length ? Math.round(right * 100 / marks.length) : 0,
  };
}

/* One best per level and Bible language. Nothing right is no record. */
export function saveRecord(scores, { level, lang }, { right, wpm }) {
  const record = { mode: 'timed', level, lang, value: wpm, unit: 'từ/phút', better: 'high', rules: RULES };
  return right ? scores.submit(record) : { best: scores.best(record), isNew: false };
}

let mountedBefore = false;

export async function mount(el, pa) {
  const lang = pa.prefs.bibleLang;
  const en = lang === 'en' ? 'en' : undefined;
  const seconds = DURATION[pa.level];
  const stream = createStream(pa.data, lang);
  const typing = createTyping(stream);
  const old = pa.scores.best({ mode: 'timed', level: pa.level, lang, rules: RULES });

  let countdown = null; // made at the first input
  let ticking = null;
  let trimming = null;
  let settling = null;
  let composing = false;
  let paused = false;
  let done = false;

  const reference = h('p', { class: 'sp-ref', lang: en });
  const tally = h('p', { class: 'sp-tally' });
  const time = h('span', {}, String(seconds));
  const timer = h('p', { class: 'sp-timer', role: 'timer' }, time, ' giây');
  const text = h('div', { class: 'sp-text', lang: en });
  const box = h('div', { class: 'sp-box' }, text);
  const field = h('input', {
    type: 'text', class: 'sp-field', lang: en, enterkeyhint: 'send',
    autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false',
  });
  const entry = h('label', { class: 'sp-entry' }, 'Gõ từ đang tô sáng, rồi bấm dấu cách', field);
  const warning = h('p', { class: 'sp-warning' });
  const help = h('p', { class: 'note' },
    'Bắt đầu gõ thì tính giờ. Từ đã gửi không sửa lại được. Không cần viết hoa hay dấu câu',
    lang === 'en' ? '.' : ', nhưng cần đủ dấu tiếng Việt. Tên có gạch nối như “Giê-su” tính là một từ.');
  const bestLine = old && h('p', { class: 'note' }, `Kỷ lục mức này: ${old.value} từ/phút`);
  const resumeButton = h('button', { type: 'button', class: 'btn fill sp-resume', onclick: () => resume() }, 'Tiếp tục');
  const pausedPanel = h('div', { class: 'panel sp-paused', hidden: '' },
    h('p', {}, 'Đồng hồ đã dừng và chữ được che lại.'), resumeButton);
  const result = h('div', { class: 'sp-result', role: 'status' });

  const top = h('div', { class: 'sp-top' }, reference, tally, timer);
  const body = h('div', { class: 'game-round sp-game' },
    top, box, entry, warning, pausedPanel, help, bestLine, result);
  el.append(body);

  const spans = [];
  const scroll = () => {
    const word = spans[typing.index];
    const line = parseFloat(getComputedStyle(text).lineHeight);
    /* keep the line before in view, if there is room for three */
    text.scrollTop = word.offsetTop - (text.clientHeight >= line * 2.5 ? line : 0);
  };
  const show = (graded = []) => {
    const first = typing.index - graded.length;
    graded.forEach((right, i) => {
      spans[first + i].classList.remove('current');
      spans[first + i].removeAttribute('aria-current');
      spans[first + i].classList.add(right ? 'sp-right' : 'sp-miss');
    });
    while (spans.length < typing.index + 40) {
      const span = h('span', { class: 'sp-word' }, stream.at(spans.length).word);
      spans.push(span);
      text.append(span, ' ');
    }
    spans[typing.index].classList.add('current');
    spans[typing.index].setAttribute('aria-current', 'true');
    reference.textContent = stream.at(typing.index).ref;
    const { right, wrong } = summary(typing.marks, seconds);
    tally.textContent = `Đúng ${right} · Sai ${wrong}`;
    if (graded.includes(false)) pa.sound.play('wrong');
    scroll();
  };

  const stopTimers = () => {
    clearInterval(ticking);
    clearTimeout(trimming);
    clearTimeout(settling);
    window.removeEventListener('resize', scroll);
  };

  function finish() {
    done = true;
    stopTimers();
    typing.finish(field.value);
    const stats = summary(typing.marks, seconds);
    const { best, isNew } = saveRecord(pa.scores, { level: pa.level, lang }, stats);
    pa.sound.play(stats.right ? 'correct' : 'wrong');

    for (const node of [top, box, entry, warning, pausedPanel, help, bestLine]) node?.remove();
    const headline = h('p', { class: 'sp-big', tabindex: '-1' }, String(stats.wpm), h('small', {}, ' từ/phút'));
    /* a space typed just after the end must not scroll the result away */
    headline.addEventListener('keydown', e => { if (e.key === ' ') e.preventDefault(); });
    const stat = (value, name) => h('p', {}, h('b', {}, value), ` ${name}`);
    result.append(
      h('p', {}, 'Hết giờ!'),
      headline,
      h('div', { class: 'sp-stats' },
        stat(`${stats.accuracy}%`, 'chính xác'), stat(String(stats.right), 'từ đúng'), stat(String(stats.wrong), 'từ sai')),
      h('p', { class: 'sp-best' }, !best ? 'Chưa có kỷ lục ở mức này.'
        : isNew ? 'Kỷ lục mới ở mức này!' : `Kỷ lục mức này: ${best.value} từ/phút`));
    pa.ui.end(body, { again: 'Chơi lại' });
    headline.focus();
  }

  /* the interval may be late: every input asks the clock first */
  const expired = () => {
    if (!done && countdown && countdown.left() <= 0) finish();
    return done;
  };
  const tick = () => {
    const left = Math.ceil(countdown.left() / 1000);
    time.textContent = left;
    timer.classList.toggle('warn', left <= 10);
    expired();
  };
  const begin = () => {
    if (countdown) return;
    countdown = createCountdown(seconds * 1000);
    ticking = setInterval(tick, 200);
  };

  /* `busy`: a word is still being composed, so the box must be left alone */
  function read(busy) {
    if (done || paused || expired()) return;
    const { graded, rest } = typing.take(field.value);
    if (!busy && rest !== field.value) {
      field.value = rest;
      typing.trimmed();
    }
    show(graded);
  }

  field.addEventListener('input', e => {
    if (done || paused) return;
    begin();
    warning.textContent = '';
    read(e.isComposing || composing);
  });
  field.addEventListener('compositionstart', () => { composing = true; });
  field.addEventListener('compositionend', () => {
    composing = false;
    /* not in the event itself: some keyboards then repeat the word */
    trimming = setTimeout(() => read(composing), 0);
  });
  onEnter(field, () => {
    if (done || paused || expired() || !field.value.trim()) return;
    begin();
    const { graded } = typing.take(field.value, true);
    field.value = '';
    typing.trimmed();
    show(graded);
  });
  /* A pasted passage would not be typing. One word may come by the clipboard:
     UniKey can be set to type that way. */
  field.addEventListener('paste', e => {
    if (!/\s/.test((e.clipboardData?.getData('text') ?? '').trim())) return;
    e.preventDefault();
    warning.textContent = 'Không dán được cả đoạn: bạn hãy tự gõ nhé.';
  });
  field.addEventListener('drop', e => e.preventDefault());
  /* on a phone, once the keyboard is up, bring the words and the box to the top */
  field.addEventListener('focus', () => {
    if (!matchMedia('(pointer: coarse)').matches) return;
    clearTimeout(settling);
    settling = setTimeout(() => top.scrollIntoView({ block: 'start' }), 300);
  });
  window.addEventListener('resize', scroll);

  const cover = on => {
    for (const node of [box, entry]) node.hidden = on;
    pausedPanel.hidden = !on;
  };

  function resume() {
    paused = false;
    composing = false;
    countdown.resume();
    cover(false);
    field.focus({ preventScroll: true });
    scroll();
  }

  show();
  /* Ready to type on a computer, and after "Chơi lại"; never taking the focus from
     a button, and not opening a phone's keyboard unasked. */
  if (document.activeElement === document.body && (mountedBefore || matchMedia('(pointer: fine)').matches)) {
    field.focus({ preventScroll: true });
  }
  mountedBefore = true;

  return {
    pause() {
      if (done || paused || !countdown) return;
      const hadFocus = body.contains(document.activeElement);
      paused = true;
      countdown.pause();
      cover(true);
      if (hadFocus) resumeButton.focus({ preventScroll: true });
    },
    destroy() {
      done = true;
      stopTimers();
      el.replaceChildren();
    },
  };
}
