/* Chapter page: verse actions and reading position, keyed by book and chapter. */
(() => {
'use strict';
const list = document.querySelector('.verses'); if (!list || !window.PA) return;
const { $, $$, esc, get, set, act, openSheet, closeAll, toast, reduce } = window.PA;
const slug = list.dataset.slug, c = +list.dataset.c, book = list.dataset.book, ref = `${book} ${c}`;
const key = v => `${slug}.${c}.${v}`;
const verse = v => $(`#c${c}-${v}`, list);
const text = v => $('.vtext', verse(v)).textContent.trim();

const hl = new Set(get('pa-hl', [])), bm = new Set(get('pa-bm', []));
$$('li[data-v]', list).forEach(li => { li.classList.toggle('hl', hl.has(key(li.dataset.v))); li.classList.toggle('saved', bm.has(key(li.dataset.v))); li.dataset.act = 'verse'; });

/* one-time hint */
const tip = $('#tip'); if (tip && !get('pa-tip', false)) tip.hidden = false;

/* where the reader stopped */
const at = get('pa-pos', {})[`${slug}.${c}`];
const resume = $('#resume');
const toVerse = (v, smooth) => { const li = verse(v); if (li) li.scrollIntoView({ block: 'center', behavior: smooth && !reduce() ? 'smooth' : 'auto' }); };
if (resume && at > 1 && !location.hash && verse(at)) {
  $('p', resume).textContent = `Lần trước bạn đọc đến câu ${at}.`;
  const b = $('button', resume); b.textContent = `Đến câu ${at}`; b.dataset.v = at; resume.hidden = false;
}
act.jump = el => { toVerse(+el.dataset.v, true); $('.vnum', verse(el.dataset.v)).focus({ preventScroll: true }); el.closest('.resume').hidden = true; };

function sheetFor(v) {
  if (!get('pa-tip', false)) { set('pa-tip', true); if (tip) tip.hidden = true; }
  const isHl = new Set(get('pa-hl', [])).has(key(v)), isBm = new Set(get('pa-bm', [])).has(key(v));
  const btn = (a, label, on) => `<button class="btn ${on ? 'fill' : 'quiet'}" data-act="${a}" data-v="${v}"${on === undefined ? '' : ` aria-pressed="${on}"`}>${label}</button>`;
  openSheet(`${ref}:${v}`, `<p class="quote">${esc(text(v))}</p>
    <div style="display:grid;gap:var(--space-2)">${btn('mark-hl', isHl ? 'Bỏ tô sáng' : 'Tô sáng', isHl)}${btn('mark-bm', isBm ? 'Bỏ đánh dấu' : 'Đánh dấu', isBm)}${btn('copy', 'Chép câu')}</div>`);
}
const back = v => { closeAll(); $('.vnum', verse(v)).focus({ preventScroll: true }); };
act.verse = el => { if (String(getSelection()).length > 3) return; sheetFor(+el.dataset.v); };
function toggle(store, cls, v, on, off) {
  const s = new Set(get(store, [])), k = key(v);
  s.has(k) ? s.delete(k) : s.add(k); set(store, [...s]);
  verse(v).classList.toggle(cls, s.has(k)); back(v); toast(s.has(k) ? on : off);
}
act['mark-hl'] = el => toggle('pa-hl', 'hl', el.dataset.v, 'Đã tô sáng', 'Đã bỏ tô sáng');
act['mark-bm'] = el => toggle('pa-bm', 'saved', el.dataset.v, 'Đã đánh dấu. Xem lại trong Mục lục.', 'Đã bỏ đánh dấu');
act.copy = el => {
  const v = el.dataset.v, done = ok => { back(v); toast(ok ? 'Đã chép câu Kinh Thánh' : 'Máy không cho chép'); };
  if (navigator.clipboard) navigator.clipboard.writeText(`“${text(v)}” (${ref}:${v})`).then(() => done(true), () => done(false)); else done(false);
};
/* links like /kt/nt04/3/#c3-16 */
if (location.hash) addEventListener('load', () => { const li = document.getElementById(location.hash.slice(1)); if (li) li.scrollIntoView({ block: 'center' }); });

/* only remember a position once the reader has scrolled by hand */
let touched = false, t;
['wheel', 'touchmove', 'keydown', 'pointerdown'].forEach(e => addEventListener(e, () => { touched = true; }, { passive: true }));
function save() {
  if (!touched) return;
  const top = $('.top').offsetHeight + 20;
  const first = $$('li[data-v]', list).find(x => x.getBoundingClientRect().bottom > top + 40);
  if (!first) return;
  const v = +first.dataset.v, all = get('pa-pos', {}), k = `${slug}.${c}`;
  if (v > 1) { all[k] = v; set('pa-pos', all); set('pa-last', { s: slug, c, at: Date.now() }); }
  else if (all[k]) { delete all[k]; set('pa-pos', all); }
}
addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(save, 500); }, { passive: true });
})();
