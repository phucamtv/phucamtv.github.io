/* Trường Sa-bát: which lesson and day belong to today on the reader's machine. */
(() => {
'use strict';
if (!window.PA) return;
const { $, $$, esc, act } = window.PA;
const DAY = 864e5;
const DAYS = ['Sa-bát', 'Thứ Nhất', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu'];
const SHORT = ['Sa-<br>bát', 'Thứ<br>Nhất', 'Thứ<br>Hai', 'Thứ<br>Ba', 'Thứ<br>Tư', 'Thứ<br>Năm', 'Thứ<br>Sáu'];
const utc = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const now = new Date(), today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
const dayIndex = t => (new Date(t).getUTCDay() + 1) % 7;
const dstr = t => { const d = new Date(t); return `${d.getUTCDate()} tháng ${d.getUTCMonth() + 1}`; };

/* {kind:'in'|'next'|'before', Q, lesson, day} */
function state() {
  const list = (window.PA_SS || []).map(q => ({ ...q, t0: utc(q.start), t1: utc(q.start) + (q.weeks * 7 - 1) * DAY }));
  const cur = list.find(q => today >= q.t0 && today <= q.t1);
  if (cur) { const diff = Math.round((today - cur.t0) / DAY); return { kind: 'in', Q: cur, lesson: Math.floor(diff / 7) + 1, day: diff % 7 }; }
  const past = list.find(q => today > q.t1);                 // list is newest first
  if (past) return { kind: 'next', Q: past };
  return list.length ? { kind: 'before', Q: list[list.length - 1] } : null;
}
const st = state();
const nextName = q => q.q === 4 ? `quý 1, ${q.y + 1}` : `quý ${q.q + 1}, ${q.y}`;

const h1 = $('#today'); if (h1) h1.textContent = `${DAYS[dayIndex(today)]}, ${dstr(today)}`;

/* this week's card (home and /truong-sabat/) */
const panel = $('#ss-panel');
if (panel && st) {
  const Q = st.Q;
  if (st.kind === 'in') {
    const [n, title, url, , days] = Q.l[st.lesson - 1], t0 = Q.t0 + (n - 1) * 7 * DAY;
    panel.innerHTML = `<p class="eyebrow">Trường Sa-bát · bài ${n}</p><h2 id="h-ts">${esc(days[st.day] || title)}</h2>
      <ol class="week" aria-label="Bảy ngày của bài ${n}">${DAYS.map((name, d) => { const date = t0 + d * DAY, on = date === today; return `<li><a href="${url}#d${d}" class="${on ? 'today' : ''}" aria-label="${name}, ${dstr(date)}${on ? ', hôm nay' : ''}"><span aria-hidden="true">${SHORT[d]}</span></a><small aria-hidden="true">${on ? 'Nay' : new Date(date).getUTCDate()}</small></li>`; }).join('')}</ol>
      <a class="btn fill" href="${url}#d${st.day}">Đọc bài ${DAYS[st.day]}</a>`;
  } else {
    const l = Q.l[st.kind === 'next' ? Q.weeks - 1 : 0];
    panel.innerHTML = `<p class="eyebrow">Trường Sa-bát</p><h2 id="h-ts">${st.kind === 'next' ? 'Đã sang quý mới' : 'Quý học chưa bắt đầu'}</h2>
      <p>${st.kind === 'next' ? `${Q.short} kết thúc ngày ${dstr(Q.t1)}. Bài của ${nextName(Q)} chưa có trong thư viện.` : `${Q.short} bắt đầu ngày ${dstr(Q.t0)}.`}</p>
      <div class="btns"><a class="btn fill" href="${l[2]}">${st.kind === 'next' ? `Ôn lại bài ${l[0]}` : 'Xem bài 1'}</a><a class="btn quiet" href="${Q.url}">Cả quý</a></div>`;
  }
}

/* "this week" mark in lesson lists */
if (st && st.kind === 'in') {
  const url = st.Q.l[st.lesson - 1][2];
  [document, ...$$('template').map(t => t.content)].forEach(r => $$('[data-lesson]', r).forEach(a => { if (a.getAttribute('href') === url) { a.classList.add('now'); $('.what', a).insertAdjacentHTML('afterbegin', '<em>Tuần này</em>'); } }));
}

/* grapes: one for each week, ripe once the week is over */
$$('.cluster').forEach(svg => {
  const start = svg.closest('#ts-board') && st ? st.Q.start : svg.dataset.start, week = Math.floor((today - utc(start)) / DAY / 7);
  $$('.grape', svg).forEach((g, i) => { if (i < week) g.classList.add('past'); else if (i === week) g.classList.add('now'); });
});

/* quarter page: where the reader is in the quarter */
const board = $('#quarter');
if (board) {
  const t0 = utc(board.dataset.start), week = Math.floor((today - t0) / DAY / 7), weeks = +board.dataset.weeks;
  const say = $('#q-state'), go = $('#q-go');
  if (week < 0) say.textContent = `Bắt đầu ngày ${dstr(t0)}.`;
  else if (week >= weeks) say.textContent = 'Quý này đã kết thúc, mời ôn lại.';
  else {
    const d = Math.round((today - t0) / DAY) % 7, a = $$('[data-lesson]')[week], card = $$('.flash')[week];
    say.textContent = `Đang học tuần ${week + 1} trong ${weeks} tuần.`;
    if (a) { go.href = `${a.getAttribute('href')}#d${d}`; go.textContent = `Học bài ${DAYS[d]}`; }
    if (card) card.open = true;
  }
  say.hidden = false;
}

/* lesson page: one day at a time */
const art = $('#days'); if (!art) return;
const days = $$('.day', art); if (!days.length) return;
const start = art.dataset.start ? utc(art.dataset.start) : 0;
const links = $$('.lhead .week a');
links.forEach((a, i) => { if (start && start + i * DAY === today) { a.classList.add('today'); a.nextElementSibling.textContent = 'Nay'; a.setAttribute('aria-label', a.getAttribute('aria-label') + ', hôm nay'); const eb = $('.eyebrow', days[i]); if (eb) eb.textContent += ' · hôm nay'; } });

const banner = $('#banner');
if (banner && st && start) {
  const end = start + 6 * DAY, qStart = utc(art.dataset.qstart), qEnd = utc(art.dataset.qend);
  let msg = '';
  if (today >= start && today <= end) msg = '';
  else if (st.kind === 'in') msg = `Tuần này là ${st.Q.start === art.dataset.qstart ? '' : `của ${st.Q.short}, `}bài ${st.lesson}. <a href="${st.Q.l[st.lesson - 1][2]}">Về hôm nay</a>`;
  else if (today > qEnd) msg = st.kind === 'next' && st.Q.start === art.dataset.qstart ? `Đã sang quý mới, bài chưa có. Đây là ${art.dataset.short.replace('Quý', 'quý')} để ôn lại.` : `Đây là bài của ${art.dataset.short.replace('Quý', 'quý')} để ôn lại.`;
  else if (today < qStart) msg = `${art.dataset.short} bắt đầu ngày ${dstr(qStart)}.`;
  banner.innerHTML = msg; banner.hidden = !msg;
}

const fromHash = () => { const m = location.hash.match(/^#d([0-6])$/); return m ? Math.min(+m[1], days.length - 1) : null; };
const initial = () => { const h = fromHash(); if (h !== null) return h; const d = Math.round((today - start) / DAY); return start && d >= 0 && d < days.length ? d : 0; };
let shown = 0;
function show(d) {
  shown = d;
  days.forEach((s, i) => s.classList.toggle('on', i === d));
  links.forEach((a, i) => i === d ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
}
/* stay where you are, or go back to the start of the new day — never to the top of the page */
function go(d, push) {
  const y = scrollY;
  show(d);
  if (push) history.pushState(null, '', `#d${d}`);
  const top = art.getBoundingClientRect().top + scrollY - $('.top').offsetHeight - 8;
  scrollTo(0, Math.min(y, top));
  const h = $('.dtitle', days[d]); if (h) h.focus({ preventScroll: true });
}
art.classList.add('days-on');
show(initial());
const m = location.hash.match(/^#d([0-6])$/);
if (m) addEventListener('load', () => scrollTo(0, 0));
act.day = (el, e) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault();
  go(+el.dataset.d, true);
};
addEventListener('popstate', () => go(fromHash() === null ? initial() : fromHash(), false));
addEventListener('hashchange', () => { const h = fromHash(); if (h !== null && h !== shown) go(h, false); });
})();
