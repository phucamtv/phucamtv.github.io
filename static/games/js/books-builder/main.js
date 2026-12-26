// Xếp Sách Kinh Thánh: khung trang, chuyển màn, âm thanh và bàn phím.
import { h, prefs, BOOKS, setAwardListener } from './core.js';
import { unlock, quiet, syncMusic, sound } from './audio.js';
import { clearFx } from './fx.js';
import { setRegion, announce, focusSoft, headerHeight } from './parts.js';
import { hubScreen, stationScreen, resultScreen } from './hub.js';
import { placeScreen, sortScreen } from './shelf.js';
import { quizScreen, lampScreen } from './quiz.js';

const SCREENS = {
  hub: hubScreen, station: stationScreen, result: resultScreen,
  place: placeScreen, sort: sortScreen, quiz: quizScreen, lamp: lampScreen,
};

function start(mount) {
  const live = h('p', { class: 'bbq-sr', role: 'status', 'aria-live': 'polite' });
  const toasts = h('div', { class: 'bbq-toasts', 'aria-hidden': 'true' });
  const screen = h('div', { class: 'bbq-screen' });
  const backBtn = h('button', { type: 'button', class: 'bbq-tool bbq-back', onclick: goBack }, h('span', { 'aria-hidden': 'true' }, '←'), 'Trở lại');
  const soundBtn = h('button', {
    type: 'button', class: 'bbq-tool',
    onclick: () => {
      prefs.muted = !prefs.muted;
      if (prefs.muted) quiet(); else { unlock(); sound.hint(); }
      paintToggles();
    },
  });
  const musicBtn = h('button', {
    type: 'button', class: 'bbq-tool',
    onclick: () => {
      // bật nhạc khi đang tắt tiếng thì mở tiếng luôn
      prefs.music = !(prefs.music && !prefs.muted);
      if (prefs.music) prefs.muted = false;
      unlock();
      syncMusic();
      paintToggles();
    },
  });
  function toggle(btn, on, icon, label) {
    btn.textContent = '';
    btn.append(h('span', { 'aria-hidden': 'true' }, icon), label, h('span', { class: 'bbq-onoff' }, on ? 'bật' : 'tắt'));
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-label', label);
  }
  function paintToggles() {
    toggle(soundBtn, !prefs.muted, prefs.muted ? '🔇' : '🔊', 'Tiếng');
    toggle(musicBtn, prefs.music && !prefs.muted, '🎶', 'Nhạc');
  }
  const app = {
    go,
    toast(text) {
      const t = h('div', { class: 'bbq-toast' }, text);
      toasts.append(t);
      setTimeout(() => t.remove(), 3200);
    },
  };
  setAwardListener((badge) => { sound.badge(); app.toast(`${badge.icon} Huy hiệu mới: ${badge.name}`); });

  const wrap = h('div', { class: 'bbq' }, h('div', { class: 'bbq-top' }, backBtn, h('span', { class: 'bbq-space' }), soundBtn, musicBtn), screen, toasts, live);
  mount.append(wrap);
  setRegion(live);
  paintToggles();

  let current = null;
  let view = {};
  let pushed = false;
  let ignorePop = false;

  function render(name, params, first = false) {
    view.cleanup?.();
    clearFx();
    screen.textContent = '';
    if (name === 'result') toasts.textContent = ''; // màn kết quả đã liệt kê huy hiệu
    current = name;
    wrap.dataset.screen = name;
    view = SCREENS[name](screen, params || {}, app) || {};
    backBtn.hidden = name === 'hub';
    if (!first) {
      focusSoft(screen.querySelector('.bbq-h'));
      const top = wrap.getBoundingClientRect().top - headerHeight() - 6;
      if (top < 0 || name !== 'hub') window.scrollBy(0, top);
    }
  }
  function go(name, params) {
    if (name !== 'hub' && !pushed) { history.pushState({ bbq: true }, ''); pushed = true; }
    if (name === 'hub' && pushed) { pushed = false; ignorePop = true; history.back(); }
    if (name !== 'result') sound.page();
    render(name, params);
  }
  function goBack() {
    const [name, params] = view.back || ['hub'];
    go(name, params);
  }
  // nút quay lại của điện thoại đưa về thư viện thay vì rời trang
  window.addEventListener('popstate', () => {
    if (ignorePop) { ignorePop = false; return; }
    if (pushed) { pushed = false; render('hub'); }
  });

  wrap.addEventListener('pointerdown', unlock, true);
  wrap.addEventListener('click', unlock, true);
  wrap.addEventListener('keydown', (e) => {
    unlock();
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape' && current !== 'hub') { e.preventDefault(); goBack(); return; }
    // phím số 1–9 chọn nhanh khi đang chơi (chỉ khi tiêu điểm ở trong trò chơi)
    if (/^[1-9]$/.test(e.key) && view.keys) { e.preventDefault(); view.keys(Number(e.key)); }
  });

  render('hub', {}, true);
  announce('Trò chơi đã sẵn sàng.');
}

const mount = document.getElementById('bb-root');
if (mount && BOOKS.length === 66) start(mount);
