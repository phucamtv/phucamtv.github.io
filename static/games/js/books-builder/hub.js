// Thư viện (trang chính), màn chặng và màn kết quả.
import {
  h, BOOKS, STATIONS, LEVELS, SECTIONS, BADGES, book, range, sectionOf, testamentName, stationTestament,
  save, prefs, mastery, knownCount, weakBooks, starsOf, totalStars, unlocked, nextStationIndex, rank,
  takeFreshBadges, resetAll, dayKey,
} from './core.js';
import { sound } from './audio.js';
import { celebrate, sparks, calm } from './fx.js';
import { bookEl, stars, lamp, heading, announce, focusSoft, headerHeight, tabHeight } from './parts.js';
import { mode } from './quiz.js';

let tab = 'journey';

const dailyStreak = () => (save.daily.last === dayKey() || save.daily.last === dayKey(-1) ? save.daily.streak : 0);

/* 66 gáy sách nhỏ: càng học, kệ càng sáng. */
function skyline() {
  return h('div', { class: 'bbq-skyline', role: 'img', 'aria-label': `Đã thuộc ${knownCount()} trên 66 cuốn` },
    ['OT', 'NT'].map((t) => h('div', { class: 'bbq-row' }, BOOKS.filter((b) => b.testament === t).map((b) => h('i', {
      class: `m${mastery(b.order)}`,
      style: `--bbq-c:${sectionOf(b).color};--bbq-h:${70 + ((b.order * 37) % 31)}%`,
    })))));
}

export function hubScreen(root, params, app) {
  if (params.tab) tab = params.tab;
  const next = nextStationIndex();
  const st = STATIONS[next];
  const r = rank();
  const started = totalStars() > 0;
  const all33 = totalStars() === 33;
  const hero = h('div', { class: 'bbq-night bbq-hero' },
    h('div', { class: 'bbq-herotop' },
      lamp(),
      h('div', {},
        heading('Thư viện của bạn'),
        h('p', { class: 'bbq-rank' }, r.name),
        h('p', { class: 'bbq-rankhint' }, r.next ? `Thêm ${r.next[0] - r.stars} sao để thành “${r.next[1]}”` : 'Bạn đã đạt cấp cao nhất!'))),
    skyline(),
    h('dl', { class: 'bbq-stats' },
      [['★', `${totalStars()}/33`, 'sao'], ['📚', `${knownCount()}/66`, 'cuốn thuộc'], ['🌱', dailyStreak(), 'ngày liền'], ['✦', save.points, 'điểm']]
        .map(([icon, value, label]) => h('div', {}, h('dt', {}, label), h('dd', {}, h('span', { 'aria-hidden': 'true' }, `${icon} `), value)))),
    h('button', { type: 'button', class: 'bbq-cta', onclick: () => app.go('station', { station: next }) },
      h('span', {}, all33 ? 'Ôn lại hành trình' : started ? 'Đi tiếp' : 'Bắt đầu chơi'),
      h('small', {}, `Chặng ${next + 1}: ${st.name}`)));

  const panel = h('div', { class: 'bbq-panel', id: 'bbq-panel', role: 'tabpanel' });
  const tabs = [['journey', '🗺️', 'Hành trình'], ['play', '🎯', 'Thử tài'], ['books', '📚', 'Tủ sách']];
  const tablist = h('div', { class: 'bbq-tabs', role: 'tablist', 'aria-label': 'Khu vực trong thư viện' },
    tabs.map(([id, icon, label]) => h('button', {
      type: 'button', role: 'tab', id: `bbq-tab-${id}`, 'aria-controls': 'bbq-panel',
      onclick: () => { show(id); sound.page(); },
      onkeydown: (e) => {
        const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!dir) return;
        e.preventDefault();
        const to = tabs[(tabs.findIndex((t) => t[0] === id) + dir + tabs.length) % tabs.length][0];
        show(to);
        focusSoft(tablist.querySelector(`#bbq-tab-${to}`));
      },
    }, h('span', { 'aria-hidden': 'true' }, icon), label)));

  function show(id) {
    tab = id;
    for (const b of tablist.children) {
      const on = b.id === `bbq-tab-${id}`;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
    }
    panel.setAttribute('aria-labelledby', `bbq-tab-${id}`);
    panel.textContent = '';
    ({ journey, play, books })[id](panel, app);
  }
  root.append(hero, tablist, panel);
  show(tab);
  return {};
}

function journey(panel, app) {
  const next = nextStationIndex();
  for (const t of ['OT', 'NT']) {
    const list = h('ol', { class: 'bbq-path' });
    STATIONS.forEach((s, i) => {
      if (stationTestament(s) !== t) return;
      const open = unlocked(i);
      const got = starsOf(s.id);
      const color = sectionOf(book(s.from)).color;
      list.append(h('li', { class: `bbq-stop${got ? ' won' : ''}${got === 3 ? ' gold' : ''}${i === next && got < 3 ? ' next' : ''}${open ? '' : ' shut'}`, style: `--bbq-c:${color}` },
        h('button', {
          type: 'button', 'aria-disabled': open ? null : 'true',
          onclick: () => {
            if (open) { app.go('station', { station: i }); return; }
            sound.wrong();
            announce(`Chặng này còn khoá. Hãy giành một sao ở chặng “${STATIONS[i - 1].name}” trước.`, true);
            app.toast(`🔒 Giành 1 sao ở chặng “${STATIONS[i - 1].name}” để mở.`);
          },
        },
        h('span', { class: 'bbq-node', 'aria-hidden': 'true' }, open ? (got === 3 ? '🍇' : i + 1) : '🔒'),
        h('span', { class: 'bbq-stoptext' },
          h('span', { class: 'bbq-stopname' }, s.name),
          h('span', { class: 'bbq-stoprange' }, `${book(s.from).vi} → ${book(s.to).vi}`),
          h('span', { class: 'bbq-stopfoot' }, stars(got), i === next && got < 3 ? h('span', { class: 'bbq-flag' }, 'Tiếp theo') : null,
            open ? null : h('span', { class: 'bbq-sr' }, 'Còn khoá'))))));
    });
    panel.append(h('h3', { class: 'bbq-sub' }, `${testamentName(t)} · ${t === 'OT' ? 39 : 27} cuốn`), list);
  }
}

function play(panel, app) {
  const done = save.daily.last === dayKey();
  const weak = weakBooks().length;
  panel.append(h('div', { class: 'bbq-modes' },
    mode('📅', 'Thử thách hôm nay', done ? `Đã xong: ${save.daily.score}/10 · mai có câu mới` : '10 câu hỏi mới mỗi ngày. Giữ chuỗi ngày của bạn!',
      () => app.go('quiz', { mode: 'daily' }), { 'data-hot': done ? null : 'Mới' }),
    mode('🪔', 'Đèn Dầu', `Trả lời nhanh trước khi đèn tắt. Kỷ lục: ${Math.max(save.lamp.fire, save.lamp.calm)}`, () => app.go('lamp')),
    mode('🗂️', 'Phân kệ', '12 cuốn sách. Mỗi cuốn nằm trên kệ nào?', () => app.go('quiz', { mode: 'shelve' })),
    mode('🩹', 'Ôn cuốn hay nhầm', weak ? `${weak} cuốn đang chờ bạn ôn lại.` : 'Chưa có cuốn nào bị nhầm. Sẽ chọn những cuốn bạn chưa thuộc.',
      () => app.go('quiz', { mode: 'weak' })),
    mode('🏆', 'Một mạch 66', save.all.time ? `Kỷ lục ${Math.floor(save.all.time / 60000)} phút ${Math.round(save.all.time / 1000) % 60} giây. Phá được không?` : 'Thử thách lớn: xếp liền từ Sáng-thế Ký đến Khải-huyền.',
      () => app.go('place', { level: 'all' }))));
}

function books(panel, app) {
  const detail = h('div', { class: 'bbq-detail', tabindex: '-1' });
  let openBtn = null;
  function open(b, btn) {
    openBtn?.setAttribute('aria-expanded', 'false');
    openBtn = btn;
    btn.setAttribute('aria-expanded', 'true');
    const s = sectionOf(b);
    const e = save.books[b.order];
    detail.textContent = '';
    detail.append(
      bookEl(b),
      h('p', {}, `Cuốn thứ ${b.order} trong 66 · ${testamentName(b.testament)} · ${s.name}`),
      h('p', { class: 'bbq-en', lang: 'en' }, b.name),
      h('dl', {},
        b.order > 1 ? [h('dt', {}, 'Đứng sau'), h('dd', {}, book(b.order - 1).vi)] : null,
        b.order < 66 ? [h('dt', {}, 'Đứng trước'), h('dd', {}, book(b.order + 1).vi)] : null,
        h('dt', {}, 'Độ thuộc'), h('dd', {}, ['Mới', 'Đang nhớ', 'Gần thuộc', 'Đã thuộc ✨'][mastery(b.order)]),
        e ? [h('dt', {}, 'Đúng / sai'), h('dd', {}, `${e.r} / ${e.w}`)] : null),
      h('button', { type: 'button', class: 'btn quiet', onclick: () => { detail.remove(); btn.setAttribute('aria-expanded', 'false'); focusSoft(btn); } }, 'Đóng'));
    btn.closest('.bbq-section').append(detail);
    sound.page();
    focusSoft(detail);
    detail.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' });
  }

  panel.append(h('p', { class: 'bbq-lead' }, 'Trả lời đúng một cuốn 3 lần liền để cuốn đó được mạ vàng. Chạm vào sách để xem vị trí.'),
    h('button', {
      type: 'button', class: 'bbq-switch', 'aria-pressed': String(prefs.english),
      onclick: (e) => { prefs.english = !prefs.english; e.currentTarget.setAttribute('aria-pressed', String(prefs.english)); sound.tap(); },
    }, 'Hiện tên tiếng Anh khi chơi'));
  for (const s of SECTIONS) {
    panel.append(h('section', { class: 'bbq-section' },
      h('h3', { class: 'bbq-sub' }, `${s.name}`, h('small', {}, testamentName(s.testament))),
      h('div', { class: 'bbq-grid' }, BOOKS.filter((b) => sectionOf(b) === s).map((b) => {
        const m = mastery(b.order);
        const btn = h('button', {
          type: 'button', class: `bbq-mini m${m}`, style: `--bbq-c:${s.color}`, 'aria-expanded': 'false',
          onclick: () => open(b, btn),
        },
        h('span', { class: 'bbq-mininum' }, b.order),
        h('span', {}, b.vi),
        h('span', { class: 'bbq-pips', role: 'img', 'aria-label': `độ thuộc ${m}/3` }, [1, 2, 3].map((k) => h('i', { class: k <= m ? 'on' : '' }))));
        return btn;
      }))));
  }
  panel.append(h('h3', { class: 'bbq-sub' }, `Huy hiệu · ${Object.keys(save.badges).length}/${BADGES.length}`),
    h('ul', { class: 'bbq-badges' }, BADGES.map((b) => h('li', { class: save.badges[b.id] ? 'on' : '' },
      h('span', { class: 'bbq-icon', 'aria-hidden': 'true' }, b.icon),
      h('strong', {}, b.name),
      h('span', {}, b.desc),
      h('span', { class: 'bbq-state' }, save.badges[b.id] ? '✓ Đã đạt' : 'Chưa đạt')))));
  let armed = false;
  panel.append(h('button', {
    type: 'button', class: 'btn quiet bbq-reset',
    onclick: (e) => {
      if (!armed) { armed = true; e.currentTarget.textContent = 'Bấm lần nữa để xoá hết tiến trình'; announce('Bấm lần nữa để xoá hết tiến trình.'); return; }
      resetAll();
      app.go('hub', { tab: 'journey' });
    },
  }, 'Chơi lại từ đầu'));
}

/* ───── Màn của một chặng: xem kệ, ghi nhớ, chọn thử thách ───── */
export function stationScreen(root, { station }, app) {
  const s = STATIONS[station];
  const list = range(s.from, s.to);
  const done = save.stations[s.id] || {};
  const suggested = LEVELS.find((l) => !done[l.id]) || LEVELS[2];
  const start = (level) => app.go(level === 'sort' ? 'sort' : 'place', { station, level });
  let covered = false;
  let chanting = [];
  const shelf = h('ol', { class: 'bbq-shelf' });

  function paint() {
    shelf.textContent = '';
    list.forEach((b) => {
      let item;
      if (covered) {
        item = bookEl(b, {
          tag: 'button', number: false, hidden: true, 'aria-label': `Cuốn số ${b.order}, đang che. Chạm để xem.`,
          onclick: () => {
            const shown = bookEl(b, { number: false, tabindex: '-1' });
            item.replaceWith(shown);
            sound.chant(b.order - s.from);
            sparks(shown, 8);
            announce(b.vi);
            focusSoft(shown);
          },
        });
      } else item = bookEl(b, { number: false });
      shelf.append(h('li', { class: 'bbq-slot' }, h('span', { class: 'bbq-pos' }, b.order), item));
    });
  }

  function stopChant() {
    chanting.forEach(clearTimeout);
    chanting = [];
    chantBtn.textContent = '🎵 Nghe và nhớ';
    shelf.querySelectorAll('.lit').forEach((e) => e.classList.remove('lit'));
  }
  function chant() {
    if (chanting.length) { stopChant(); return; }
    if (covered) toggleCover();
    chantBtn.textContent = '⏹ Dừng';
    list.forEach((b, i) => chanting.push(setTimeout(() => {
      const li = shelf.children[i];
      shelf.querySelectorAll('.lit').forEach((e) => e.classList.remove('lit'));
      li.classList.add('lit');
      sound.chant(i);
      announce(`${b.order}. ${b.vi}`);
      const rect = li.getBoundingClientRect();
      if (rect.bottom > window.innerHeight - tabHeight() || rect.top < headerHeight()) li.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' });
    }, 200 + i * 900)));
    chanting.push(setTimeout(stopChant, 400 + list.length * 900));
  }
  function toggleCover() {
    covered = !covered;
    coverBtn.textContent = covered ? '👀 Mở tên sách' : '🙈 Che tên để nhẩm';
    paint();
  }

  const chantBtn = h('button', { type: 'button', class: 'btn', onclick: chant }, '🎵 Nghe và nhớ');
  const coverBtn = h('button', { type: 'button', class: 'btn', onclick: () => { stopChant(); toggleCover(); sound.page(); } }, '🙈 Che tên để nhẩm');

  root.append(h('div', { class: 'bbq-station', style: `--bbq-c:${sectionOf(list[0]).color}` },
    h('div', { class: 'bbq-banner' },
      h('p', {}, `Chặng ${station + 1}/${STATIONS.length} · ${testamentName(stationTestament(s))}`),
      heading(s.name),
      stars(starsOf(s.id), 3, true),
      h('p', {}, s.note)),
    h('button', { type: 'button', class: 'bbq-cta', onclick: () => start(suggested.id) },
      h('span', {}, '▶ Chơi ngay'), h('small', {}, suggested.name)),
    h('h3', { class: 'bbq-sub' }, 'Ghi nhớ thứ tự'),
    h('div', { class: 'bbq-tools' }, chantBtn, coverBtn),
    shelf,
    h('h3', { class: 'bbq-sub' }, 'Ba thử thách, ba ngôi sao'),
    h('div', { class: 'bbq-modes' }, LEVELS.map((l, i) => mode(
      done[l.id] ? '★' : '☆', `${i + 1}. ${l.name}`,
      done[l.id] === 'perfect' ? `${l.desc} · Đã hoàn hảo 💎` : done[l.id] ? `${l.desc} · Đã có sao` : l.desc,
      () => start(l.id), { 'data-won': done[l.id] ? 'yes' : null })))));
  paint();
  return { back: ['hub', { tab: 'journey' }], cleanup: () => chanting.forEach(clearTimeout) };
}

/* ───── Màn kết quả ───── */
export function resultScreen(root, r, app) {
  const badges = takeFreshBadges();
  const win = r.mood !== 'over';
  const timers = [];
  const actions = (r.actions || [['Về thư viện', 'hub']]).map(([label, to, params, fill]) => h('button', {
    type: 'button', class: `btn${fill ? ' fill' : ''}`, onclick: () => app.go(to, params),
  }, label));
  const copy = r.copy ? h('button', {
    type: 'button', class: 'btn',
    onclick: async (e) => {
      const btn = e.currentTarget;
      try { await navigator.clipboard.writeText(r.copy); btn.textContent = '✓ Đã chép, gửi cho bạn bè nhé'; }
      catch { btn.textContent = 'Máy này không cho chép'; }
      announce(btn.textContent);
    },
  }, '📋 Chép kết quả để khoe') : null;
  const medal = r.stars === undefined
    ? h('div', { class: 'bbq-medal', 'aria-hidden': 'true' }, win ? '🏆' : '🪔')
    : stars(r.stars, 3, true);
  root.append(h('div', { class: 'bbq-result' },
    h('div', { class: `bbq-night bbq-resultcard${win ? '' : ' over'}` },
      h('div', { class: 'bbq-rays', 'aria-hidden': 'true' }),
      medal,
      heading(r.title),
      (r.lines || []).map((l) => h('p', {}, l)),
      r.marks ? h('p', { class: 'bbq-marks', 'aria-hidden': 'true' }, r.marks) : null),
    badges.length ? h('ul', { class: 'bbq-badges new' }, badges.map((b) => h('li', { class: 'on' },
      h('span', { class: 'bbq-icon', 'aria-hidden': 'true' }, b.icon),
      h('strong', {}, `Huy hiệu mới: ${b.name}`),
      h('span', {}, b.desc)))) : null,
    h('div', { class: 'bbq-actions' }, actions, copy),
    r.shelf ? h('ol', { class: 'bbq-shelf' }, r.shelf.map((b) => h('li', { class: 'bbq-slot' },
      h('span', { class: 'bbq-pos' }, b.order), bookEl(b, { number: false })))) : null));
  if (win) {
    sound.win();
    celebrate(r.stars === 0 ? 30 : 110);
  } else sound.over();
  for (let i = 0; i < (r.stars || 0); i++) timers.push(setTimeout(() => sound.star(i), 800 + i * 320));
  if (badges.length) timers.push(setTimeout(() => sound.badge(), 1900));
  announce(`${r.title}. ${(r.lines || []).join('. ')}${badges.length ? `. Huy hiệu mới: ${badges.map((b) => b.name).join(', ')}` : ''}`);
  return { back: ['hub'], cleanup: () => timers.forEach(clearTimeout) };
}
