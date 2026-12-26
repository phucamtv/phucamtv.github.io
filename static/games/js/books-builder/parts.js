// Các mảnh giao diện dùng chung: cuốn sách, sao, đèn dầu, lời thông báo.
import { h, prefs, sectionOf } from './core.js';

export function bookFace(b, { number = true, hidden = false } = {}) {
  return [
    h('span', { class: 'bbq-no', 'aria-hidden': !number || null }, number ? b.order : '✦'),
    h('span', { class: 'bbq-title' },
      hidden ? h('span', { class: 'bbq-veil' }, '· · ·') : [
        h('span', { class: 'bbq-vi' }, b.vi),
        prefs.english ? h('span', { class: 'bbq-en', lang: 'en' }, b.name) : null,
      ]),
  ];
}

/* Một cuốn sách nằm ngang, gáy quay ra ngoài. */
export function bookEl(b, { tag = 'div', number = true, plain = false, hidden = false, cls = '', ...props } = {}) {
  const color = plain ? '#5d4433' : sectionOf(b).color;
  return h(tag, {
    class: `bbq-book ${cls}`, style: `--bbq-c:${color}`, type: tag === 'button' ? 'button' : null, ...props,
  }, bookFace(b, { number, hidden }));
}

export function stars(n, max = 3, big = false) {
  return h('span', { class: `bbq-stars${big ? ' big' : ''}`, role: 'img', 'aria-label': `${n} trên ${max} sao` },
    Array.from({ length: max }, (_, i) => h('span', {
      class: i < n ? 'on' : '', 'aria-hidden': 'true', style: `--i:${i}`,
    }, '★')));
}

export function lamp(label = '') {
  return h('div', {
    class: 'bbq-lamp', 'aria-hidden': 'true', 'data-label': label,
    html: `<svg viewBox="0 0 120 110" focusable="false">
      <circle class="glow" cx="92" cy="38" r="34"/>
      <g class="flame"><path class="f1" d="M92 14C104 32 104 44 100 50C96 57 87 57 84 50C80 41 86 30 92 14Z"/>
      <path class="f2" d="M92 32C98 41 98 47 95.500 50.500C93 53.500 90 53 88.500 50C87 45 89 40 92 32Z"/></g>
      <path class="clay" d="M10 68C10 58 30 56 52 58C66 59 78 58 88 52C94 49 102 52 98 58C90 70 84 90 54 92C30 94 10 84 10 68Z"/>
      <path class="clay2" d="M12 66C4 58 6 46 16 46C24 46 28 52 28 58L22 60C22 55 20 52 16 52C12 52 12 58 18 63Z"/>
      <ellipse class="rim" cx="46" cy="64" rx="24" ry="6"/>
      <path class="band" d="M20 78C36 86 66 86 82 74"/>
      <path class="clay2" d="M34 90h40l6 10H28z"/>
    </svg>`,
  });
}

let region = null;
export function setRegion(el) { region = el; }
export function announce(text) {
  if (!region) return;
  region.textContent = '';
  requestAnimationFrame(() => { region.textContent = text; });
}

/* Phần đầu trang dính ở trên cùng: nội dung không được nằm khuất sau nó. */
export function headerHeight() {
  const el = document.querySelector('header');
  if (!el) return 0;
  const pos = getComputedStyle(el).position;
  return pos === 'sticky' || pos === 'fixed' ? el.offsetHeight : 0;
}

/* Chiều cao thanh tab dưới đáy (chỉ có trên màn hình hẹp). */
export function tabHeight() {
  const root = document.getElementById('bb-root');
  if (!root || window.innerWidth >= 900) return 0;
  const probe = h('div', { style: 'position:absolute;visibility:hidden;height:var(--bbq-tab)' });
  root.append(probe);
  const px = probe.offsetHeight;
  probe.remove();
  return px;
}

export function focusSoft(el) {
  if (el && el.isConnected) el.focus({ preventScroll: true });
}

export function heading(text, props = {}) {
  return h('h2', { class: 'bbq-h', tabindex: '-1', ...props }, text);
}
