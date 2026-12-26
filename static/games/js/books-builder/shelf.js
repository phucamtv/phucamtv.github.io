// Các màn xếp kệ: điền chỗ trống, xếp cả kệ, gỡ rối, và một mạch 66 cuốn.
import {
  h, BOOKS, STATIONS, LEVELS, SECTIONS, range, shuffle, save, persist, record, award, starsOf,
  stationTestament, sectionOf, clock,
} from './core.js';
import { sound } from './audio.js';
import { sparks, flyFrom, calm } from './fx.js';
import { bookEl, heading, announce, focusSoft, headerHeight, tabHeight } from './parts.js';

/* Cuộn sao cho chỗ đang cần đặt nằm trong tầm mắt: dưới đầu trang, trên khay sách. */
function keepInView(el, tray) {
  if (!el || !el.isConnected) return;
  const r = el.getBoundingClientRect();
  const sticky = tray && getComputedStyle(tray).position === 'sticky';
  const floor = window.innerHeight - tabHeight() - (sticky ? tray.offsetHeight : 0) - 6;
  const ceil = headerHeight() + 6;
  if (r.bottom > floor) window.scrollBy(0, Math.min(r.bottom - floor, r.top - ceil));
  else if (r.top < ceil) window.scrollBy(0, r.top - ceil);
}

function popCombo(slot, combo) {
  if (combo < 2) return;
  const tag = h('span', { class: 'bbq-pop', 'aria-hidden': 'true' }, `×${combo}`);
  slot.append(tag);
  setTimeout(() => tag.remove(), 900);
}

function hud(title, sub) {
  const count = h('span', { class: 'bbq-count' });
  const fill = h('span', {});
  const bar = h('div', { class: 'bbq-bar', 'aria-hidden': 'true' }, fill);
  const node = h('div', { class: 'bbq-hud' },
    heading(title),
    h('p', { class: 'bbq-meta' }, h('span', {}, sub), count),
    bar);
  return { node, count, fill, bar };
}

/* ───── Đặt từng cuốn vào đúng chỗ (điền trống, xếp cả kệ, 66 cuốn) ───── */
export function placeScreen(root, { station = null, level }, app) {
  const all = level === 'all';
  const st = all ? null : STATIONS[station];
  const books = all ? BOOKS : range(st.from, st.to);
  const n = books.length;
  const filled = new Array(n).fill(false);
  if (level === 'gaps') {
    const given = shuffle(books.map((_, i) => i)).slice(0, Math.floor(n / 2));
    given.forEach((i) => { filled[i] = true; });
  }
  const need = () => filled.indexOf(false);
  let target = need();
  let combo = 0;
  let mistakes = 0;
  let hints = 0;
  let slotErrors = 0;
  let hinted = false;
  let done = false;
  let elapsed = 0;
  let last = performance.now();
  const timers = [];
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));

  // khay sách: giữ nguyên vị trí từng ô để mắt (và bàn phím) không bị lạc
  const queue = books.filter((_, i) => !filled[i]);
  const HAND = 6;
  const hand = shuffle(queue.slice(0, HAND));
  let fed = Math.min(HAND, queue.length);
  if (hand.length > 1 && hand[0] === queue[0]) hand.push(hand.shift());

  const title = all ? 'Một mạch 66 cuốn' : st.name;
  const bar = hud(title, all ? 'Từ Sáng-thế Ký đến Khải-huyền' : LEVELS.find((l) => l.id === level).name);
  if (all) {
    bar.bar.classList.add('seg');
    bar.fill.remove();
    bar.bar.append(...BOOKS.map((b) => h('i', { style: `--bbq-c:${sectionOf(b).color}` })));
  }
  const shelf = h('ol', { class: 'bbq-shelf', 'aria-label': 'Kệ sách' });
  const ask = h('p', { class: 'bbq-ask' });
  const feedback = h('p', { class: 'bbq-feedback' });
  const choices = h('div', { class: 'bbq-choices', role: 'group', 'aria-label': 'Sách để chọn' });
  const hintBtn = h('button', { class: 'btn quiet bbq-hint', type: 'button', onclick: useHint }, '💡 Gợi ý');
  const tray = h('div', { class: 'bbq-tray' }, ask, choices, h('div', { class: 'bbq-traybar' }, feedback, hintBtn));
  root.append(h('div', { class: 'bbq-play' }, bar.node, shelf, tray));

  function slot(i) {
    const b = books[i];
    let body;
    if (filled[i]) body = bookEl(b, { number: false });
    else if (i === target) {
      body = h('div', { class: 'bbq-gap now' }, 'Đặt vào đây');
    } else if (level === 'gaps') {
      body = h('button', {
        class: 'bbq-gap', type: 'button', 'aria-label': `Chọn chỗ số ${b.order}`,
        onclick: () => { target = i; slotErrors = 0; hinted = false; sound.tap(); paint(); focusSoft(choices.querySelector('button')); announce(`Đang xếp chỗ số ${books[i].order}.`); },
      }, 'Còn trống');
    } else body = h('div', { class: 'bbq-gap' }, ' ');
    return h('li', { class: `bbq-slot${i === target ? ' now' : ''}`, 'data-i': i },
      h('span', { class: 'bbq-pos' }, b.order), body);
  }

  function paint() {
    shelf.textContent = '';
    if (all) {
      const at = target < 0 ? n - 1 : target;
      const from = Math.max(0, at - 3);
      for (let i = from; i <= at; i++) shelf.append(slot(i));
    } else for (let i = 0; i < n; i++) shelf.append(slot(i));
    const placed = filled.filter(Boolean).length;
    if (all) bar.bar.querySelectorAll('i').forEach((seg, i) => seg.classList.toggle('on', filled[i]));
    else bar.fill.style.width = `${(placed / n) * 100}%`;
    meter();
    ask.textContent = target < 0 ? 'Đầy kệ rồi!'
      : all && target === 0 ? 'Cuốn đầu tiên của Kinh Thánh là…'
        : target > 0 && filled[target - 1] ? `Cuốn nào đứng sau ${books[target - 1].vi}?`
          : `Cuốn số ${books[target].order} là…`;
    hintBtn.hidden = done;
  }
  function meter() {
    const placed = filled.filter(Boolean).length;
    bar.count.textContent = `${placed}/${n} cuốn · sai ${mistakes}${all ? ` · ${clock(elapsed)}` : ''}`;
  }

  function card(b) {
    const el = bookEl(b, { tag: 'button', number: false, cls: 'bbq-choice', onclick: () => choose(b, el) });
    el.dataset.order = b.order;
    return el;
  }
  choices.append(...hand.map(card));

  function choose(b, el) {
    if (done || el.disabled) return;
    const want = books[target];
    if (b !== want) {
      mistakes++;
      slotErrors++;
      combo = 0;
      if (slotErrors === 1 && !hinted) record(want.order, false);
      sound.wrong();
      el.classList.remove('shake');
      void el.offsetWidth;
      el.classList.add('shake');
      const why = b.order > 1 ? `${b.vi} đứng sau ${BOOKS[b.order - 2].vi}.` : `${b.vi} là cuốn đầu tiên.`;
      feedback.textContent = `Chưa đúng. ${why}`;
      feedback.className = 'bbq-feedback bad';
      announce(feedback.textContent);
      if (slotErrors >= 2) glow();
      meter();
      return;
    }
    const from = el.getBoundingClientRect();
    const clean = slotErrors === 0 && !hinted;
    filled[target] = true;
    combo = clean ? combo + 1 : 0;
    if (clean) record(b.order, true);
    if (combo >= 10) award('combo');
    const placedAt = target;
    // đổi cuốn vừa dùng bằng cuốn kế tiếp, đúng tại vị trí đó
    const pos = [...choices.children].indexOf(el);
    let nextFocus;
    if (fed < queue.length) {
      nextFocus = card(queue[fed++]);
      nextFocus.classList.add('fresh');
      el.replaceWith(nextFocus);
    } else {
      el.remove();
      nextFocus = choices.children[Math.min(pos, choices.children.length - 1)];
    }
    // chỗ trống kế tiếp (trong kệ điền trống có thể quay lại từ đầu)
    target = need();
    if (level === 'gaps') {
      const after = filled.indexOf(false, placedAt + 1);
      if (after >= 0) target = after;
    }
    slotErrors = 0;
    hinted = false;
    feedback.textContent = clean && combo >= 3 ? ['Hay quá!', 'Rất chắc!', 'Tuyệt vời!', 'Đúng liền tay!'][combo % 4] : 'Đúng rồi!';
    feedback.className = 'bbq-feedback good';
    paint();
    const li = shelf.querySelector(`[data-i="${placedAt}"]`);
    sound.place(Math.max(1, combo));
    announce(`Đúng: ${b.vi} là cuốn số ${b.order}.`);
    if (nextFocus) focusSoft(nextFocus);
    keepInView(shelf.querySelector('.bbq-slot.now') || li, tray);
    if (li) {
      const bk = li.querySelector('.bbq-book');
      flyFrom(bk, from);
      later(() => { sparks(bk, combo >= 5 ? 26 : 14); popCombo(li, combo); }, calm() ? 0 : 340);
    }
    if (target < 0) win();
  }

  function glow() {
    const el = choices.querySelector(`[data-order="${books[target].order}"]`);
    if (el) el.classList.add('glow');
  }
  function useHint() {
    if (done) return;
    if (!hinted) { hinted = true; hints++; combo = 0; }
    glow();
    sound.hint();
    feedback.textContent = `Gợi ý: ${books[target].vi}`;
    feedback.className = 'bbq-feedback';
    announce(feedback.textContent);
  }

  const tick = all ? setInterval(() => {
    const now = performance.now();
    if (!document.hidden && !done) elapsed += Math.min(1500, now - last);
    last = now;
    meter();
  }, 500) : null;

  function win() {
    done = true;
    paint();
    focusSoft(bar.node.querySelector('.bbq-h')); // khay đã trống: giữ tiêu điểm lại
    tray.classList.add('done');
    const perfect = mistakes === 0 && hints === 0;
    const points = n * (level === 'gaps' ? 5 : 10) + (perfect ? 50 : 0);
    save.points += points;
    const before = all ? 0 : starsOf(st.id);
    if (all) {
      if (!save.all.time || elapsed < save.all.time) save.all.time = elapsed;
      if (save.all.mistakes === null || mistakes < save.all.mistakes) save.all.mistakes = mistakes;
      persist();
      award('marathon');
    } else finishLevel(st, level, perfect);
    if (perfect) award('perfect');
    shelf.classList.add('wave');
    [...shelf.children].forEach((li, i) => li.style.setProperty('--i', i));
    later(() => app.go('result', all ? {
      title: 'Trọn bộ 66 cuốn!',
      lines: [`Thời gian: ${clock(elapsed)} · sai ${mistakes} lần`, `Kỷ lục: ${clock(save.all.time)}`, `+${points} điểm`],
      actions: [['Xếp lại cả 66', 'place', { level: 'all' }, true], ['Về thư viện', 'hub']],
    } : stationResult(station, level, { perfect, mistakes, points, gained: starsOf(st.id) > before })), 1300);
  }

  paint();
  later(() => keepInView(shelf.querySelector('.bbq-slot.now'), tray), 30);
  return {
    back: all ? ['hub'] : ['station', { station }],
    keys: (digit) => { const el = choices.children[digit - 1]; if (el) el.click(); },
    cleanup: () => { timers.forEach(clearTimeout); clearInterval(tick); },
  };
}

function finishLevel(st, level, perfect) {
  const e = save.stations[st.id] || (save.stations[st.id] = {});
  e[level] = e[level] === 'perfect' || perfect ? 'perfect' : 'done';
  persist();
  if (starsOf(st.id) === 3) award('station');
  for (const [t, id] of [['OT', 'ot'], ['NT', 'nt']]) {
    if (STATIONS.filter((s) => stationTestament(s) === t).every((s) => starsOf(s.id) > 0)) award(id);
  }
}

function stationResult(i, level, { perfect, mistakes, points, gained, moves = null }) {
  const st = STATIONS[i];
  const nextLevel = LEVELS.find((l) => !(save.stations[st.id] || {})[l.id]);
  const actions = [];
  if (nextLevel) actions.push([`Giành thêm sao: ${nextLevel.name}`, nextLevel.id === 'sort' ? 'sort' : 'place', { station: i, level: nextLevel.id }, true]);
  if (STATIONS[i + 1]) actions.push(['Sang chặng tiếp theo', 'station', { station: i + 1 }, !nextLevel]);
  actions.push(['Chơi lại màn này', level === 'sort' ? 'sort' : 'place', { station: i, level }]);
  actions.push(['Về thư viện', 'hub']);
  return {
    title: perfect ? 'Hoàn hảo!' : 'Đầy kệ rồi!',
    stars: starsOf(st.id),
    newStar: gained,
    lines: [
      st.name,
      moves !== null ? `${moves} lượt đổi chỗ${perfect ? ' · đúng ngay lần kiểm tra đầu' : ''}`
        : perfect ? 'Không sai, không cần gợi ý.' : `Sai ${mistakes} lần. Chơi lại cho nhớ sâu hơn nhé.`,
      `+${points} điểm`,
    ],
    shelf: range(st.from, st.to),
    actions,
  };
}

/* ───── Gỡ rối: đổi chỗ từng cặp ───── */
export function sortScreen(root, { station }, app) {
  const st = STATIONS[station];
  const books = range(st.from, st.to);
  const n = books.length;
  let order;
  do { order = shuffle(books); } while (order.filter((b, i) => b === books[i]).length > 1);
  const locked = new Array(n).fill(false);
  let picked = null;
  const off = new Set(); // những cuốn vừa kiểm tra là sai chỗ
  let moves = 0;
  let checks = 0;
  let busy = false;
  const timers = [];
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));

  const bar = hud(st.name, 'Gỡ rối');
  const shelf = h('ol', { class: 'bbq-shelf', 'aria-label': 'Kệ sách bị xáo trộn' });
  const ask = h('p', { class: 'bbq-ask' }, 'Chạm hai cuốn để đổi chỗ.');
  const feedback = h('p', { class: 'bbq-feedback' });
  const checkBtn = h('button', { class: 'btn fill bbq-check', type: 'button', onclick: check }, '✔ Kiểm tra kệ');
  const tray = h('div', { class: 'bbq-tray' }, ask, feedback, checkBtn);
  root.append(h('div', { class: 'bbq-play' }, bar.node, shelf, tray));

  const buttons = () => [...shelf.querySelectorAll('button')];
  function paint() {
    shelf.textContent = '';
    order.forEach((b, i) => {
      const el = bookEl(b, {
        tag: 'button', number: false, cls: `${locked[i] ? 'locked' : ''} ${picked === i ? 'picked' : ''} ${off.has(b) ? 'off' : ''}`,
        'aria-pressed': locked[i] ? null : String(picked === i),
        'aria-disabled': locked[i] ? 'true' : null,
        'aria-label': `Chỗ ${books[i].order}: ${b.vi}${locked[i] ? ', đã đúng' : off.has(b) ? ', chưa đúng' : ''}`,
        onclick: () => tap(i),
      });
      shelf.append(h('li', { class: 'bbq-slot' }, h('span', { class: 'bbq-pos' }, books[i].order), el));
    });
    const right = locked.filter(Boolean).length;
    bar.count.textContent = `đúng ${right}/${n} · ${moves} lượt đổi`;
    bar.fill.style.width = `${(right / n) * 100}%`;
  }

  function tap(i) {
    if (busy) return;
    if (locked[i]) { announce(`${order[i].vi} đã đúng chỗ.`); return; }
    if (picked === null) {
      picked = i;
      sound.select();
      ask.textContent = `Đổi ${order[i].vi} với cuốn nào?`;
      announce(`Đã chọn ${order[i].vi}.`);
      paint();
      focusSoft(buttons()[i]);
      return;
    }
    if (picked === i) {
      picked = null;
      sound.tap();
      ask.textContent = 'Chạm hai cuốn để đổi chỗ.';
      paint();
      focusSoft(buttons()[i]);
      return;
    }
    const j = picked;
    const rects = buttons().map((el) => el.getBoundingClientRect());
    [order[i], order[j]] = [order[j], order[i]];
    picked = null;
    off.delete(order[i]);
    off.delete(order[j]);
    moves++;
    paint();
    sound.swap();
    flyFrom(buttons()[i], rects[j]);
    flyFrom(buttons()[j], rects[i]);
    ask.textContent = 'Chạm hai cuốn để đổi chỗ.';
    feedback.textContent = '';
    announce(`Đã đổi: ${order[i].vi} sang chỗ ${books[i].order}, ${order[j].vi} sang chỗ ${books[j].order}.`);
    focusSoft(buttons()[i]);
  }

  function check() {
    if (busy) return;
    busy = true;
    picked = null;
    checks++;
    paint();
    checkBtn.setAttribute('aria-disabled', 'true');
    const open = order.map((_, i) => i).filter((i) => !locked[i]);
    let note = 0;
    open.forEach((i, k) => later(() => {
      const el = buttons()[i];
      const ok = order[i] === books[i];
      if (checks === 1) record(order[i].order, ok);
      if (ok) {
        locked[i] = true;
        el.classList.add('locked');
        sound.check(note++);
        sparks(el, 10);
      } else {
        off.add(order[i]);
        el.classList.add('shake', 'off');
        sound.tap();
      }
    }, 150 + k * (calm() ? 30 : 230)));
    later(() => {
      busy = false;
      checkBtn.removeAttribute('aria-disabled');
      paint();
      const right = locked.filter(Boolean).length;
      if (right === n) { win(); return; }
      sound.wrong();
      feedback.textContent = `Đúng ${right}/${n}. Đổi chỗ những cuốn còn lại nhé.`;
      feedback.className = 'bbq-feedback bad';
      announce(feedback.textContent);
    }, 400 + open.length * (calm() ? 30 : 230));
  }

  function win() {
    busy = true;
    const perfect = checks === 1;
    const points = n * 12 + (perfect ? 60 : 0);
    save.points += points;
    const before = starsOf(st.id);
    finishLevel(st, 'sort', perfect);
    if (perfect) award('perfect');
    checkBtn.hidden = true;
    focusSoft(bar.node.querySelector('.bbq-h'));
    ask.textContent = 'Đúng cả kệ!';
    feedback.textContent = '';
    announce('Đúng cả kệ!');
    shelf.classList.add('wave');
    [...shelf.children].forEach((li, i) => li.style.setProperty('--i', i));
    later(() => app.go('result', stationResult(station, 'sort', { perfect, points, moves, gained: starsOf(st.id) > before })), 1300);
  }

  paint();
  return { back: ['station', { station }], cleanup: () => timers.forEach(clearTimeout) };
}
