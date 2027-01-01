/* Xáo Trộn Câu Gốc: put the words of a verse back in order, by tapping them.
   pa.data is built by layouts/partials/games/verse-list.html. */
import { splitWord } from '../kit/grade.js';
import { pickVerse, inLanguage } from '../kit/verses.js';
import { createCountdown } from '../kit/clock.js';
import { streakPanel } from '../kit/streak.js';
import { h } from '../kit/dom.js';

export const bibleLangs = ['vi', 'en'];

/* Vietnamese words in a verse: the longer, the harder. Verses over 28 words are
   not asked here: too many chips for a phone. */
export const ranges = { easy: [1, 13], normal: [14, 19], hard: [20, 28] };

/* the clock of the hard level */
export const SECONDS_PER_CHIP = 6;

/* Words that keep a capital wherever they stand. Hyphenated names (Giê-su,
   Cơ-đốc) always do; these are the rest. */
const DIVINE = new Set(['Chúa', 'Trời', 'Ngài', 'Đấng', 'Cha', 'Con', 'Thánh', 'Linh', 'Thần', 'Ngôi']);
/* part of a title only right after one of these: "Đấng Toàn năng", "Ngôi Lời" */
const TITLE = new Set(['Toàn', 'Chí', 'Cao', 'Mưu', 'Lạ', 'Bình', 'Đời', 'Quyền', 'Cứu', 'Lời']);
const BEFORE_TITLE = new Set(['Đấng', 'Chúa', 'Cha', 'Trời', 'Ngôi', 'Chí']);
/* and these only with the word that follows */
const PAIRS = { Tin: ['lành'], Kinh: ['Thánh', 'thánh'], Ác: ['giả'] };

const capital = word => word !== word.toLowerCase();

/* The chips of a verse, in the verse's order. A chip must not say where it
   belongs, so it has no punctuation around it, and a capital only if the capital
   is the word's own (a name or a divine title), never because it opens a verse,
   a sentence or a line of poetry. The verse is shown as written once solved. */
export function chips(text) {
  const tokens = text.split(/\s+/).map(splitWord).filter(([, word]) => word);
  return tokens.map(([lead, word], i) => {
    if (!capital(word)) return word;
    if (word.includes('-') || DIVINE.has(word)) return word;
    /* a neighbour counts only with no punctuation in between */
    const before = !lead && tokens[i - 1]?.[2] === '' ? tokens[i - 1][1] : '';
    const after = !tokens[i][2] && tokens[i + 1]?.[0] === '' ? tokens[i + 1][1] : '';
    const own = (word === 'Đức' && (DIVINE.has(after) || (capital(after) && after.includes('-'))))
      || (TITLE.has(word) && BEFORE_TITLE.has(before))
      || !!PAIRS[word]?.includes(after);
    return own ? word : word.toLowerCase();
  });
}

/* A new order that does not read as the answer (unless every chip is the same). */
export function shuffle(list, random = Math.random) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  if (out.every((word, i) => word === list[i])) {
    const k = out.findIndex(word => word !== out[0]);
    if (k > 0) [out[0], out[k]] = [out[k], out[0]];
  }
  return out;
}

/* Slots that do not read as the answer does; chips that read the same are one. */
export const wrongPlaces = (placed, answer) => answer.flatMap((word, i) => (placed[i] === word ? [] : [i]));

const clockText = ms => {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export async function mount(el, pa) {
  const lang = pa.prefs.bibleLang;
  const verse = inLanguage(pickVerse(pa.data, ranges, pa.level), lang);
  const en = lang === 'en' ? 'en' : undefined;
  const answer = chips(verse.text);
  const placed = answer.map(() => null); // the pool button whose word is in each slot
  const streak = streakPanel(pa, { level: pa.level, lang, unit: 'câu' });
  const countdown = pa.level === 'hard' ? createCountdown(answer.length * SECONDS_PER_CHIP * 1000) : null;
  let ticking = null;
  let done = false;

  const focus = node => node?.focus({ preventScroll: true });
  const status = h('p', { class: 'ss-status', role: 'status' });
  const time = h('span');
  const timer = countdown && h('p', { class: 'ss-timer', role: 'timer' }, 'Còn lại: ', time);
  const help = h('p', { class: 'note' }, 'Chạm các từ theo đúng thứ tự. Chạm từ đã đặt để trả lại.');
  const wrongHint = h('span', { id: 'ss-wrong', hidden: '' }, 'sai chỗ');

  const slots = answer.map((_, i) => h('button', { type: 'button', class: 'ss-slot', onclick: () => takeBack(i) }));
  const fill = (i, word) => {
    const slot = slots[i];
    slot.textContent = word ?? '';
    slot.disabled = word === null;
    slot.classList.toggle('filled', word !== null);
    slot.classList.remove('wrong');
    slot.removeAttribute('aria-describedby');
    if (word !== null && en) slot.lang = en;
    else slot.removeAttribute('lang');
    if (word === null) slot.setAttribute('aria-label', `Ô trống ${i + 1}`);
    else slot.removeAttribute('aria-label');
  };
  slots.forEach((_, i) => fill(i, null));

  const pool = h('div', { class: 'ss-pool', role: 'group', 'aria-label': 'Các từ chưa đặt' },
    ...shuffle(answer).map(word => h('button', {
      type: 'button', class: 'ss-word', lang: en, onclick: e => place(e.currentTarget),
    }, word)));

  const board = h('div', { class: 'ss-slots', role: 'group', 'aria-label': 'Câu đang xếp' }, ...slots);
  const revealButton = h('button', {
    type: 'button', class: 'btn quiet ss-reveal',
    onclick: () => lose('Đã hiện đáp án, lần này không tính điểm.'),
  }, 'Hiện đáp án');
  const resumeButton = h('button', { type: 'button', class: 'btn fill ss-resume', onclick: () => resume() }, 'Tiếp tục');
  const pausedPanel = h('div', { class: 'panel ss-paused', hidden: '' },
    h('p', {}, 'Đồng hồ đã dừng và các từ được che lại.'), resumeButton);

  function finish(message) {
    done = true;
    clearInterval(ticking);
    for (const node of [help, timer, board, pool, revealButton, pausedPanel, wrongHint]) node?.remove();
    status.before(h('p', { class: 'ss-verse', lang: en }, verse.text));
    status.textContent = message;
    focus(pa.ui.end(body, { again: 'Câu khác' }));
  }

  function lose(message) {
    streak.miss();
    pa.sound.play('wrong');
    finish(message);
  }

  /* the interval may be late: every move asks the clock first */
  function expired() {
    if (done || !countdown || countdown.left() > 0) return done;
    lose('Hết giờ! Đây là đáp án.');
    return true;
  }

  function check() {
    const wrong = wrongPlaces(slots.map(s => s.textContent), answer);
    if (!wrong.length) {
      streak.solve();
      pa.sound.play('correct');
      return finish('Đúng rồi!');
    }
    for (const i of wrong) {
      slots[i].classList.add('wrong');
      slots[i].setAttribute('aria-describedby', wrongHint.id);
    }
    streak.miss();
    pa.sound.play('wrong');
    status.textContent = `Chưa đúng: ${wrong.length} từ đặt sai chỗ. Chạm vào từ có dấu ✕ để trả lại rồi thử tiếp.`;
    focus(slots[wrong[0]]);
  }

  function place(chip) {
    const i = placed.indexOf(null);
    if (expired() || i < 0 || chip.hidden) return;
    const open = [...pool.children].filter(c => !c.hidden);
    const at = open.indexOf(chip);
    const next = open[at + 1] ?? open[at - 1];
    placed[i] = chip;
    fill(i, chip.textContent);
    focus(next); // before the chip goes, so the focus is never dropped
    chip.hidden = true;
    if (!next) return check();
    pa.sound.play('correct');
  }

  function takeBack(i) {
    const chip = placed[i];
    if (expired() || !chip) return;
    placed[i] = null;
    chip.hidden = false;
    pool.append(chip);
    focus(chip);
    fill(i, null);
    status.textContent = '';
  }

  /* stopped, the words are covered too, so the clock cannot be cheated */
  const cover = on => {
    for (const node of [board, status, pool, revealButton]) node.hidden = on;
    pausedPanel.hidden = !on;
  };

  function resume() {
    countdown.resume();
    cover(false);
    focus(pool.querySelector('button:not([hidden])') ?? slots.find(s => !s.disabled));
  }

  const body = h('div', { class: 'game-round' },
    h('p', { class: 'ss-reference', lang: en }, verse.reference),
    help, timer, pausedPanel, board, status, pool, revealButton, wrongHint);
  el.append(body, ...streak.nodes);

  if (countdown) {
    const tick = () => {
      time.textContent = clockText(countdown.left());
      expired();
    };
    tick();
    ticking = setInterval(tick, 250);
  }

  return {
    pause() {
      if (done || !countdown) return;
      const hadFocus = body.contains(document.activeElement);
      countdown.pause();
      cover(true);
      if (hadFocus) focus(resumeButton);
    },
    destroy() {
      done = true;
      clearInterval(ticking);
      el.replaceChildren();
    },
  };
}
