/* Tủ Sách chapter: remember the paragraph reached, keyed by book and chapter. */
(() => {
'use strict';
const page = document.getElementById('reading'); if (!page || !window.PA) return;
const { $, get, set, act, reduce } = window.PA;
const prose = $('.prose', page), blocks = [...prose.children];
const { book, name, next } = page.dataset, n = +page.dataset.n, nextN = +page.dataset.nextN;
const key = `${book}|${n}`;
const toBlock = (p, smooth) => { const el = blocks[p]; if (el) el.scrollIntoView({ block: 'start', behavior: smooth && !reduce() ? 'smooth' : 'auto' }); };

const saved = get('pa-read', {})[key];
const resume = $('#resume');
if (saved && saved.p > 0 && blocks[saved.p] && !location.hash) {
  $('p', resume).textContent = `Lần trước bạn đọc đến khoảng ${saved.pct}%.`;
  resume.hidden = false;
}
act['resume-read'] = () => {
  resume.hidden = true;            // first: it sits above the text and moves it
  toBlock(saved.p, true);
  blocks[saved.p].tabIndex = -1; blocks[saved.p].focus({ preventScroll: true });
};
/* links from the "continue reading" cards: …/chuong-01/#p12 */
const hash = /^#p(\d+)$/.exec(location.hash);
if (hash) addEventListener('load', () => document.fonts.ready.then(() => toBlock(+hash[1])));

/* only remember a position once the reader has scrolled by hand */
let touched = false, t;
['wheel', 'touchmove', 'keydown', 'pointerdown'].forEach(e => addEventListener(e, () => { touched = true; }, { passive: true }));
function save() {
  if (!touched) return;
  const top = $('.top').offsetHeight + 40;
  const i = blocks.findIndex(x => x.getBoundingClientRect().bottom > top);
  const done = prose.getBoundingClientRect().bottom < innerHeight;
  const all = get('pa-read', {}), books = get('pa-books', {});
  const at = Date.now();
  if (done) {                                   // end of the chapter: continue with the next one
    delete all[key];
    if (next) books[book] = { url: next, n: nextN, p: 0, pct: 0, at, name }; else delete books[book];
  } else if (i > 0) {
    const pct = Math.max(1, Math.round(i / blocks.length * 100));
    all[key] = { p: i, pct };
    books[book] = { url: location.pathname, n, p: i, pct, at, name };
  } else return;
  set('pa-read', all); set('pa-books', books);
}
addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(save, 400); }, { passive: true });
addEventListener('pagehide', save);
})();
