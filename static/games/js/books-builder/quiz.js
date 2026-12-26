// Hỏi nhanh đáp gọn: Thử thách hôm nay, Đèn Dầu, Phân kệ, Ôn cuốn hay nhầm.
import {
  h, BOOKS, SECTIONS, book, sectionOf, testamentName, shuffle, pick, seeded, dayKey, save, persist,
  record, award, mastery, weakBooks,
} from './core.js';
import { sound } from './audio.js';
import { sparks, calm } from './fx.js';
import { bookEl, heading, announce, focusSoft, lamp, headerHeight, tabHeight } from './parts.js';

const name = (b) => h('strong', { class: 'bbq-name', style: `--bbq-c:${sectionOf(b).color}` }, b.vi);

/* Lấy ngẫu nhiên không lặp, ưu tiên những cuốn hay nhầm. */
function weighted(count, rand = Math.random, useHistory = true) {
  const pool = BOOKS.map((b) => {
    const e = save.books[b.order];
    const w = useHistory ? Math.max(0.3, 1 + Math.min(4, e ? e.w : 0) * 1.5 - mastery(b.order) * 0.2) : 1;
    return { b, key: Math.pow(rand(), 1 / w) };
  });
  return pool.sort((a, z) => z.key - a.key).slice(0, count).map((x) => x.b);
}

function nearby(target, exclude, count, rand) {
  const close = BOOKS.filter((b) => b !== target && !exclude.includes(b)
    && b.testament === target.testament && Math.abs(b.order - target.order) <= 5);
  return shuffle(close, rand).slice(0, count);
}

export function makeQuestion(kind, t, rand = Math.random) {
  if ((kind === 'next' && t.order === 1) || (kind === 'prev' && t.order === 66)) kind = 'earlier';
  if (kind === 'between' && (t.order === 1 || t.order === 66)) kind = t.order === 1 ? 'prev' : 'next';
  const q = { kind, book: t.order, answer: t.order, around: t };
  const books = (list) => shuffle(list, rand).map((b) => ({ value: b.order, b }));
  if (kind === 'next' || kind === 'prev') {
    const anchor = book(t.order + (kind === 'next' ? -1 : 1));
    q.prompt = ['Cuốn nào đứng ngay ', h('em', {}, kind === 'next' ? 'sau' : 'trước'), ' ', name(anchor), '?'];
    q.options = books([t, ...nearby(t, [anchor], 3, rand)]);
  } else if (kind === 'between') {
    const a = book(t.order - 1);
    const z = book(t.order + 1);
    q.prompt = ['Cuốn nào đứng giữa ', name(a), ' và ', name(z), '?'];
    q.options = books([t, ...nearby(t, [a, z], 3, rand)]);
  } else if (kind === 'earlier') {
    const others = BOOKS.filter((b) => b !== t && Math.abs(b.order - t.order) <= 7);
    const other = pick(others, rand);
    const first = other.order < t.order ? other : t;
    q.book = q.answer = first.order;
    q.around = first;
    q.prompt = ['Trong hai cuốn này, cuốn nào đứng ', h('em', {}, 'trước'), '?'];
    q.options = books([t, other]);
  } else {
    const mine = sectionOf(t);
    const others = shuffle(SECTIONS.filter((s) => s !== mine && s.testament === t.testament), rand).slice(0, 3);
    const list = kind === 'shelve' ? SECTIONS : SECTIONS.filter((s) => s === mine || others.includes(s));
    q.answer = mine.key;
    q.prompt = [name(t), kind === 'shelve' ? ' nằm trên kệ nào?' : ' thuộc phần nào?'];
    q.options = list.map((s) => ({ value: s.key, s }));
  }
  return q;
}

const shelfName = (s) => `${s.name} (${testamentName(s.testament)})`;

/* Vài cuốn chung quanh đáp án: nhìn lại để nhớ. */
function around(b) {
  const start = Math.max(1, Math.min(64, b.order - 1));
  return h('ol', { class: 'bbq-shelf mini', 'aria-label': 'Vị trí trên kệ' },
    [0, 1, 2].map((k) => {
      const x = book(start + k);
      return h('li', { class: `bbq-slot${x === b ? ' now' : ''}` },
        h('span', { class: 'bbq-pos' }, x.order), bookEl(x, { number: false }));
    }));
}

const TITLES = { daily: 'Thử thách hôm nay', lamp: 'Đèn Dầu', shelve: 'Phân kệ', weak: 'Ôn cuốn hay nhầm' };

export function quizScreen(root, { mode, timed = true }, app) {
  const today = dayKey();
  const rand = mode === 'daily' ? seeded(`bbq ${today}`) : Math.random;
  let queue = [];
  if (mode === 'daily') {
    const kinds = ['earlier', 'next', 'section', 'prev', 'next', 'between', 'earlier', 'prev', 'between', 'next'];
    queue = weighted(10, rand, false).map((t, i) => makeQuestion(kinds[i], t, rand));
  } else if (mode === 'shelve') {
    queue = weighted(12).map((t) => makeQuestion('shelve', t));
  } else if (mode === 'weak') {
    const weak = weakBooks().slice(0, 8);
    const list = weak.length ? shuffle(weak) : weighted(8);
    // mỗi cuốn được hỏi hai kiểu khác nhau
    queue = [...list.map((t) => makeQuestion(pick(['next', 'prev']), t)),
      ...shuffle(list).map((t) => makeQuestion(pick(['section', 'between']), t))];
  }

  let index = 0;
  let right = 0;
  let streak = 0;
  let bestStreak = 0;
  let wrongs = 0;
  let q = null;
  let answered = false;
  let over = false;
  let oil = 45;
  let beatAt = 0;
  let lastBook = 0;
  const marks = [];
  const timers = [];
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));

  const meta = h('p', { class: 'bbq-meta' });
  const fill = h('span', {});
  const bar = h('div', { class: 'bbq-bar', 'aria-hidden': 'true' }, fill);
  const art = mode === 'lamp' ? lamp() : null;
  const gauge = mode === 'lamp' ? h('div', { class: 'bbq-oil' }, art, h('div', { class: 'bbq-oilinfo' }, meta, bar)) : null;
  const prompt = h('p', { class: 'bbq-prompt', id: 'bbq-prompt' });
  const options = h('div', { class: 'bbq-options', role: 'group', 'aria-labelledby': 'bbq-prompt' });
  const after = h('div', { class: 'bbq-after' });
  const card = h('div', { class: 'bbq-card' }, prompt, options, after);
  root.append(h('div', { class: 'bbq-play quiz' },
    h('div', { class: 'bbq-hud' }, heading(TITLES[mode]), gauge || [meta, bar]),
    card));

  function status() {
    if (mode === 'lamp') {
      const left = timed ? `dầu còn ${Math.ceil(oil)} giây` : `còn ${3 - wrongs} lần được sai`;
      meta.textContent = `Đúng ${right} · ${left}`;
      const level = timed ? oil / 60 : (3 - wrongs) / 3;
      fill.style.width = `${Math.max(0, level) * 100}%`;
      art.style.setProperty('--oil', Math.max(0.15, Math.min(1, level * 1.3)));
      const low = timed ? oil < 10 : wrongs === 2;
      gauge.classList.toggle('low', low);
    } else {
      meta.textContent = `Câu ${Math.min(index + 1, queue.length)}/${queue.length} · đúng ${right}${streak > 1 ? ` · liền ${streak}` : ''}`;
      fill.style.width = `${(index / queue.length) * 100}%`;
    }
  }

  /* Cho mọi lựa chọn hiện đủ trên màn hình mà không đẩy thanh dầu/điểm ra khỏi tầm mắt. */
  function fit() {
    if (over || !options.isConnected) return;
    const top = (gauge || meta).getBoundingClientRect().top - headerHeight() - 4;
    const hidden = options.getBoundingClientRect().bottom - (window.innerHeight - tabHeight() - 6);
    if (top < 0) window.scrollBy(0, top);
    else if (hidden > 0) window.scrollBy(0, Math.min(hidden, top));
  }

  function nextQuestion(first = false) {
    if (over) return;
    if (mode === 'lamp') {
      const kinds = right < 4 ? ['earlier', 'next'] : right < 10 ? ['next', 'prev', 'section'] : ['next', 'prev', 'between', 'section', 'earlier'];
      let t;
      do { [t] = weighted(1); } while (t.order === lastBook);
      lastBook = t.order;
      q = makeQuestion(pick(kinds), t);
    } else {
      if (index >= queue.length) { finish(); return; }
      q = queue[index];
    }
    answered = false;
    prompt.textContent = '';
    prompt.append(...q.prompt.map((p) => (p.nodeType ? p : document.createTextNode(p))));
    options.textContent = '';
    after.textContent = '';
    options.className = `bbq-options${q.kind === 'shelve' ? ' shelves' : ''}`;
    const button = (o) => {
      const el = o.b
        ? bookEl(o.b, { tag: 'button', number: false, cls: 'bbq-choice', onclick: () => answer(o.value, el) })
        : h('button', { type: 'button', class: 'bbq-shelfbtn', style: `--bbq-c:${o.s.color}`, onclick: () => answer(o.value, el) }, o.s.name);
      el.dataset.value = o.value;
      return el;
    };
    if (q.kind === 'shelve') {
      for (const t of ['OT', 'NT']) {
        options.append(h('h3', { class: 'bbq-sub' }, testamentName(t)),
          h('div', { class: 'bbq-shelfset' }, q.options.filter((o) => o.s.testament === t).map(button)));
      }
    } else options.append(...q.options.map(button));
    status();
    card.classList.remove('in');
    void card.offsetWidth;
    card.classList.add('in');
    announce(prompt.textContent);
    later(fit, 30);
    if (!first) {
      focusSoft(options.querySelector('button'));
      sound.page();
    }
  }

  function answer(value, el) {
    if (answered || over) return;
    answered = true;
    const ok = String(value) === String(q.answer);
    marks.push(ok);
    record(q.book, ok);
    index++;
    for (const b of options.querySelectorAll('button')) {
      b.setAttribute('aria-disabled', 'true');
      if (b.dataset.value === String(q.answer)) {
        b.classList.add('right');
        b.append(h('span', { class: 'bbq-mark' }, '✓', h('span', { class: 'bbq-sr' }, ' đáp án đúng')));
      } else b.classList.add('dim');
    }
    if (ok) {
      right++;
      streak++;
      bestStreak = Math.max(bestStreak, streak);
      if (streak >= 10) award('combo');
      sound.place(streak);
      sparks(el, 14);
      if (mode === 'lamp') {
        oil = Math.min(60, oil + 4);
        if (right >= 20) award('lamp');
      }
      save.points += 10;
    } else {
      streak = 0;
      wrongs++;
      sound.wrong();
      el.classList.remove('dim');
      el.classList.add('wrong', 'shake');
      el.append(h('span', { class: 'bbq-mark' }, '✗', h('span', { class: 'bbq-sr' }, ' bạn chọn')));
      if (mode === 'lamp') oil = Math.max(0, oil - 6);
    }
    persist();
    status();
    const answerText = q.kind === 'shelve' || q.kind === 'section'
      ? shelfName(sectionOf(q.around)) : q.around.vi;
    const dead = mode === 'lamp' && (timed ? oil <= 0 : wrongs >= 3);
    if (ok) {
      announce('Đúng rồi!');
      after.append(h('p', { class: 'bbq-feedback good' }, 'Đúng rồi!'));
      later(() => nextQuestion(), calm() ? 700 : 950);
    } else {
      announce(`Chưa đúng. Đáp án: ${answerText}.`);
      const go = h('button', { type: 'button', class: 'btn fill bbq-next', onclick: () => { if (dead) finish(); else nextQuestion(); } },
        dead ? 'Xem kết quả' : 'Tiếp tục');
      after.append(h('p', { class: 'bbq-feedback bad' }, `Chưa đúng. Đáp án: ${answerText}.`), around(q.around), go);
      focusSoft(go);
      const hidden = go.getBoundingClientRect().bottom - (window.innerHeight - tabHeight() - 8);
      if (hidden > 0) window.scrollBy({ top: hidden, behavior: calm() ? 'auto' : 'smooth' });
    }
  }

  let last = performance.now();
  const tick = mode === 'lamp' && timed ? setInterval(() => {
    const now = performance.now();
    const dt = Math.min(0.5, (now - last) / 1000);
    last = now;
    if (document.hidden || answered || over) return;
    oil = Math.max(0, oil - dt);
    status();
    if (oil < 10 && now - beatAt > 1100) { beatAt = now; sound.low(); }
    if (oil <= 0) { announce('Đèn đã tắt.'); finish(); }
  }, 200) : null;

  function finish() {
    if (over) return;
    over = true;
    clearInterval(tick);
    const result = { actions: [], lines: [] };
    if (mode === 'daily') {
      const first = save.daily.last !== today;
      if (first) {
        save.daily.streak = save.daily.last === dayKey(-1) ? save.daily.streak + 1 : 1;
        save.daily.last = today;
        save.daily.score = right;
        save.daily.marks = marks;
        persist();
        if (save.daily.streak >= 3) award('day3');
        if (save.daily.streak >= 7) award('day7');
      }
      const [y, m, d] = today.split('-');
      const squares = marks.map((x) => (x ? '🟩' : '🟥')).join('');
      result.title = `${right}/${queue.length} câu đúng`;
      result.stars = right >= 9 ? 3 : right >= 7 ? 2 : right >= 4 ? 1 : 0;
      result.lines = [`Chuỗi ngày: ${save.daily.streak} 🌱`, first ? 'Mai có bộ câu hỏi mới. Hẹn gặp lại!' : 'Lượt chơi lại để ôn: không tính vào kết quả hôm nay.'];
      result.marks = squares;
      result.copy = `Xếp Sách Kinh Thánh · Thử thách ${d}/${m}/${y}: ${right}/${queue.length}\n${squares}\nhttps://phucam.tv/games/books-builder/`;
      result.actions = [['Về thư viện', 'hub', { tab: 'play' }, true], ['Đốt Đèn Dầu', 'lamp']];
    } else if (mode === 'lamp') {
      const key = timed ? 'fire' : 'calm';
      const record_ = right > save.lamp[key];
      if (record_) { save.lamp[key] = right; persist(); }
      result.title = record_ && right > 0 ? 'Kỷ lục mới!' : 'Đèn đã tắt';
      result.mood = record_ && right > 0 ? 'win' : 'over';
      result.lines = [`Bạn trả lời đúng ${right} câu.`, `Liền tay dài nhất: ${bestStreak}`, `Kỷ lục: ${save.lamp[key]}`];
      result.actions = [['Thắp đèn lại', 'quiz', { mode, timed }, true], ['Về thư viện', 'hub', { tab: 'play' }]];
    } else {
      const all = right === queue.length;
      if (mode === 'shelve' && all) award('sorter');
      result.title = all ? 'Không sai câu nào!' : `${right}/${queue.length} câu đúng`;
      result.stars = right === queue.length ? 3 : right >= queue.length * 0.75 ? 2 : right >= queue.length * 0.4 ? 1 : 0;
      result.lines = [all ? 'Trí nhớ của bạn thật vững.' : 'Mỗi lần ôn là một lần nhớ lâu hơn.', `Liền tay dài nhất: ${bestStreak}`];
      result.actions = [['Chơi lượt nữa', 'quiz', { mode }, true], ['Về thư viện', 'hub', { tab: 'play' }]];
    }
    app.go('result', result);
  }

  nextQuestion(true);
  return {
    back: ['hub', { tab: 'play' }],
    keys: (digit) => {
      const el = options.querySelectorAll('button')[digit - 1];
      if (el && !answered) el.click();
    },
    cleanup: () => { over = true; timers.forEach(clearTimeout); clearInterval(tick); },
  };
}

export function lampScreen(root, _, app) {
  const art = lamp();
  root.append(h('div', { class: 'bbq-night bbq-lampintro' },
    art,
    heading('Đèn Dầu'),
    h('blockquote', {}, h('p', {}, '“Lời Chúa là ngọn đèn cho chân tôi, Ánh sáng cho đường lối tôi.”'), h('cite', {}, 'Thi-thiên 119:105')),
    h('p', {}, 'Trả lời càng nhiều càng tốt trước khi đèn tắt.')),
  h('div', { class: 'bbq-modes' },
    mode('🔥', 'Đèn cháy dần', `Có tính giờ. Đúng thêm dầu, sai hao dầu. Kỷ lục: ${save.lamp.fire}`, () => app.go('quiz', { mode: 'lamp', timed: true })),
    mode('🌿', 'Thong thả', `Không tính giờ. Sai 3 lần thì đèn tắt. Kỷ lục: ${save.lamp.calm}`, () => app.go('quiz', { mode: 'lamp', timed: false }))));
  return { back: ['hub', { tab: 'play' }] };
}

export function mode(icon, title, desc, onclick, props = {}) {
  return h('button', { type: 'button', class: 'bbq-mode', onclick, ...props },
    h('span', { class: 'bbq-icon', 'aria-hidden': 'true' }, icon),
    h('span', { class: 'bbq-modetext' }, h('span', { class: 'bbq-modename' }, title), h('span', { class: 'bbq-modedesc' }, desc)));
}
