/* Phúc Âm — shared behaviour: text size and theme, dialogs, search, Bible
   references, reading memory. Pages are complete without it. */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const root = document.documentElement;
const body = document.body;
const get = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } };
const set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const raw = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} return null; };
const fold = s => String(s).normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase();
const clock = x => { x = Math.max(0, Math.floor(x || 0)); const h = Math.floor(x / 3600), m = Math.floor(x / 60) % 60, z = String(x % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${z}` : `${m}:${z}`; };
const dmy = s => { const [y, m, d] = s.split('-').map(Number); return `${d} tháng ${m}, ${y}`; };
const wide = () => matchMedia('(min-width: 900px)').matches;
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const act = {};

/* ---------- books ---------- */
const BOOKS = (window.PA_BOOKS || []).map(([slug, name, en, chapters, testament, url, perChapter]) => ({ slug, name, en, chapters, testament, url, perChapter }));
const bySlug = Object.fromEntries(BOOKS.map((b, i) => [b.slug, i]));
const norm = s => s.normalize('NFC').toLowerCase().replace(/[-–.\u200e]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^iii /, '3 ').replace(/^ii /, '2 ').replace(/^i /, '1 ').replace(/^([123])(\p{L})/u, '$1 $2');
const ALIAS = new Map(Object.entries(window.PA_ALIAS || {}).map(([k, v]) => [k, bySlug[v]]));
const aliasKeys = [...ALIAS.keys()].filter(k => !['sáng', 'xuất', 'khải'].includes(k)).sort((a, b) => b.length - a.length);
const refPattern = aliasKeys.map(k => k.replace(/^1 /, '(?:1|I)\\s?').replace(/^2 /, '(?:2|II)\\s?').replace(/^3 /, '(?:3|III)\\s?').replace(/ /g, '[ \\-]')).join('|');
/* no look-behind: older iPhones cannot parse it */
const refRe = () => new RegExp(`(^|[^\\p{L}\\d])((?:${refPattern})[ ]\\d+(?::\\s?\\d+(?:[–-]\\d+)?(?:,[ ]?\\d+(?:[–-]\\d+)?(?![ ]?\\p{L}))*)?)`, 'giu');
const bookIdx = ref => { const r = norm(ref); const m = r.match(/^(.*?)\s*\d+(?::|$)/); const i = ALIAS.get(m ? m[1].trim() : r); return i === undefined ? -1 : i; };
function parseRef(ref) {
  const i = bookIdx(ref); if (i < 0) return null;
  const b = BOOKS[i], m = ref.match(/(\d+)(?::\s?([\d][\d,\s–-]*))?\s*\.?$/);
  let c = m ? +m[1] : 0, verses = m && m[2] ? m[2] : '';
  if (b.chapters === 1 && c && !verses) { verses = String(c); c = 1; }
  const first = parseInt(verses, 10) || 0;
  const url = !c || c > b.chapters ? b.url : `${b.url}${c}/${first ? `#c${c}-${first}` : ''}`;
  return { i, b, c, verses, url };
}
/* "16,17", "1-5", "3, 7–9" → verse numbers */
const verseList = v => [...new Set(v.split(',').flatMap(x => { const [a, b] = x.split(/[–-]/).map(Number); return a ? Array.from({ length: Math.min(Math.max((b || a) - a + 1, 1), 200) }, (_, k) => a + k) : []; }))];

/* ---------- dialog and toast ---------- */
const sheet = $('#sheet');
function openSheet(title, content) {
  $('#sheetTitle').textContent = title;
  const b = $('#sheetBody');
  if (typeof content === 'string') b.innerHTML = content; else { b.innerHTML = ''; b.append(content); }
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
}
const closeAll = () => $$('dialog[open]').forEach(d => d.close());
$$('dialog').forEach(d => d.addEventListener('click', e => {
  if (e.target === d) d.close();
  else if (e.target.closest('a[href]') && !e.target.closest('[data-act]')) setTimeout(() => d.close());
}));
let tt;
function toast(msg) {
  $$('.toast').forEach(t => t.remove());
  const el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); el.textContent = msg;
  (document.querySelector('dialog[open]') || body).append(el);
  clearTimeout(tt); tt = setTimeout(() => el.remove(), 3800);
}

/* ---------- text size, theme, focus ---------- */
const size = () => +root.dataset.size;
const theme = () => { const t = raw('pa-theme'); return t === 'light' || t === 'dark' ? t : 'auto'; };
function paintSettings() {
  $$('[data-act="size"]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.val === size()));
  $$('[data-act="settheme"]').forEach(b => b.setAttribute('aria-pressed', b.dataset.val === theme()));
  const f = $('#settings [data-act="focus"]'); if (f) f.textContent = body.classList.contains('focus') ? 'Tắt đọc tập trung' : 'Ẩn thanh menu khi đọc';
}
act.settings = () => { paintSettings(); $('#settings').showModal(); };
act.size = el => { root.dataset.size = el.dataset.val; raw('lib-fs', String(+el.dataset.val + 1)); paintSettings(); };
act.settheme = el => { const v = el.dataset.val; if (v === 'auto') { delete root.dataset.theme; raw('pa-theme', null); } else { root.dataset.theme = v; raw('pa-theme', v); } paintSettings(); };
act.focus = () => { closeAll(); if (body.classList.toggle('focus')) toast('Đã ẩn thanh menu. Bấm “Thoát” ở trên để hiện lại.'); };
act.close = () => closeAll();
addEventListener('keydown', e => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) body.classList.remove('focus'); });
/* settings changed in another tab or on a page kept by the back button */
addEventListener('pageshow', () => { const s = +raw('lib-fs'); if (s >= 1 && s <= 4) root.dataset.size = s - 1; const t = theme(); if (t === 'auto') delete root.dataset.theme; else root.dataset.theme = t; });

/* ---------- menu and pickers ---------- */
function openTemplate(id, title) {
  const t = document.getElementById(id); if (!t) return false;
  /* a <template>, or a list already on the page (book and doctrine contents) */
  const copy = (t.content || t).cloneNode(true);
  if (!t.content) { copy.removeAttribute('id'); copy.className = 'picklist'; }
  openSheet(title, copy);
  const cur = $('#sheet [aria-current]');               // open where the reader is
  if (cur) { cur.scrollIntoView({ block: 'center' }); cur.focus({ preventScroll: true }); }
  return true;
}
const markedKeys = () => [...new Set([...get('pa-bm', []), ...get('pa-hl', [])])];
act.menu = (el, e) => {
  e.preventDefault();
  openTemplate('tpl-menu', 'Mục lục');
  const m = $('#sheet [data-marks]'); if (m) m.hidden = !markedKeys().length;
};
act.pick = (el, e) => { if (openTemplate(el.dataset.tpl, el.dataset.title)) e.preventDefault(); };
act.marks = (el, e) => {
  e.preventDefault();
  const list = markedKeys().map(k => k.split('.')).filter(k => bySlug[k[0]] !== undefined)
    .sort((a, b) => bySlug[a[0]] - bySlug[b[0]] || a[1] - b[1] || a[2] - b[2]);
  openSheet('Câu đã tô và đánh dấu', list.length
    ? `<p class="note">Lưu trên máy này.</p><ul class="rows">${list.map(([s, c, v]) => { const b = BOOKS[bySlug[s]]; return `<li>${row(`${b.url}${c}/#c${c}-${v}`, `${b.name} ${c}:${v}`, '', true)}</li>`; }).join('')}</ul>`
    : '<p class="panel">Chưa có câu nào. Mở một chương rồi chạm vào câu muốn giữ lại.</p>');
};

/* ---------- search ---------- */
const row = (href, title, sub, t) => `<a class="row" href="${esc(href)}"><span><b${t ? ' class="t"' : ''}>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span><i class="go" aria-hidden="true"></i></a>`;
const rows = list => `<ul class="rows">${list.map(x => `<li>${x}</li>`).join('')}</ul>`;
const data = {}, jobs = {};
function load(kind) {
  if (data[kind]) return true;
  if (data[kind + 'Failed']) return false;      // wait for "Thử lại"; loading again from here would loop
  if (!jobs[kind]) jobs[kind] = fetch(body.dataset[kind]).then(r => { if (!r.ok) throw 0; return r.json(); })
    .then(j => { data[kind] = j; }, () => { data[kind + 'Failed'] = true; })
    .then(() => { jobs[kind] = null; refreshFinds(); });
  return false;
}
const artRow = a => row(a[3], a[0], [dmy(a[1]), a[2]].filter(Boolean).join(' · '), true);
const BKEY = BOOKS.map(b => ({ name: fold(b.name).replace(/-/g, ' ').replace(/^iii /, '3 ').replace(/^ii /, '2 ').replace(/^i /, '1 ').replace(/ /g, ''), en: fold(b.en).replace(/ /g, '') }));
/* common abbreviations, in the order of the 66 books */
const ABBR = ('st sa,xh xu,lv le,ds dan,dnl phu,gs gios,qx,ru rt,1sm 1sa,2sm 2sa,1v 1vua,2v 2vua,1sb 1su,2sb 2su,er exr,ne neh,et,g gb giop,tv thi,cn cham,gv tr,dc nc,is es,gr gie,ac ca,ed exe,dn da dan,os,ge gioe,am,ov ap,gn gion,mk mi,nk na,hb ha,xp so,kg ag,xr xa,ml mal,' +
  'mt,mc,lc lu,gi ga gn,cv,rm ro,1cr 1co,2cr 2co,gl ga,ep eph,pl phil,cl col,1tx 1te,2tx 2te,1tm 1ti,2tm 2ti,tt,plm,hr dt hb he,gc,1pr 1phi,2pr 2phi,1gi 1ga,2gi 2ga,3gi 3ga,gd,kh').split(',').map(x => x.split(' '));
function parseBible(q) {
  const s = fold(q).replace(/\s+/g, ' ').trim().replace(/^(iii|ii|i) /, x => `${x.trim().length} `);
  const m = s.match(/^([123]?) ?([a-z][a-z .\-]*?) ?\.? ?(?:(\d{1,3})(?: ?[:.,] ?| )?(\d{1,3}(?: ?[-–,] ?\d{1,3})*)?)?$/);
  if (!m) return null;
  return { num: m[1], key: m[1] + m[2].replace(/[ .\-]/g, ''), c: m[3] ? +m[3] : 0, v: m[4] ? m[4].replace(/ /g, '') : '' };
}
function findBible(q) {
  const p = parseBible(q); if (!p) return [];
  const { key, c, v } = p, hits = [], john = bySlug.nt04;
  BKEY.forEach((k, i) => {
    const bare = k.name.replace(/^\d/, '');
    const r = k.name === key ? 0 : ABBR[i] && ABBR[i].includes(key) ? (i === john && key === 'ga' ? .6 : .5) : k.name.startsWith(key) ? 1 : bare.startsWith(key) ? 2 : key.length >= 3 && k.name.includes(key) ? 3 : key.length >= 3 && k.en.startsWith(key) ? 4 : -1;
    if (r >= 0) hits.push({ i, c, v, r });
  });
  let list = c && hits.some(h => h.r < 1) ? hits.filter(h => h.r < 1) : hits;
  if (c && list.some(h => c <= BOOKS[h.i].chapters)) list = list.filter(h => c <= BOOKS[h.i].chapters);
  return list.sort((a, b) => a.r - b.r || a.i - b.i);
}
function bibleRow({ i, c, v }) {
  const b = BOOKS[i];
  if (!c) return row(b.url, b.name, `${b.chapters} chương · chọn chương`, true);
  if (c > b.chapters) return row(b.url, b.name, `Sách này chỉ có ${b.chapters} chương`, true);
  const first = v ? parseInt(v, 10) : 0;
  return row(`${b.url}${c}/${first ? `#c${c}-${first}` : ''}`, `${b.name} ${c}${v ? ':' + v : ''}`, 'Mở chương', true);
}
/* whole words: "heo" must not find "theo", "sabat" still finds "Sa-bát"; typed tones count */
const TONES = /[\u0300\u0301\u0303\u0309\u0323]/g;
const toneKey = w => { const d = w.normalize('NFD'); return d.replace(TONES, '').normalize('NFC') + (d.match(TONES) || []).join(''); };
const keyOf = s => { const w = String(s).normalize('NFC').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean); return { f: w.map(fold), a: w.map(toneKey) }; };
function has(words, q, prefix) {
  for (let i = 0; i < words.length; i++) {
    let x = ''; for (let j = i; j < words.length && x.length < q.length; j++) x += words[j];
    if (x === q || (prefix && x.startsWith(q))) return true;
  }
  return false;
}
function search(items, q) {
  const k = keyOf(q); if (!k.f.join('') || k.f.join('').length < 2) return [];
  const all = (it, prefix) => k.f.every((w, n) => has(it.key.f, w, prefix && n === k.f.length - 1));
  let hits = items.filter(it => all(it, false));
  if (k.a.some((w, n) => w !== k.f[n])) { const exact = hits.filter(it => k.a.every(w => has(it.key.a, w))); if (exact.length) hits = exact; }
  if (!hits.length && k.f[k.f.length - 1].length >= 2) hits = items.filter(it => all(it, true));
  /* readers ask for "phép báp têm" where titles say only "Báp-têm" */
  if (!hits.length) { const short = q.normalize('NFC').replace(/(^|\s)(?:phép|phep|lễ|le)[\s-]+(?=b[aá]p)/giu, '$1'); if (short !== q.normalize('NFC')) return search(items, short); }
  const phrase = ` ${k.f.join(' ')} `;
  return hits.map((it, n) => [` ${it.head.f.join(' ')} `.includes(phrase) ? 0 : k.f.every(w => has(it.head.f, w, true)) ? 1 : 2, n, it]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
}
let AITEMS, PITEMS, TREFS;
/* a Sabbath School quarter entered early waits for its first day, by the reader's date */
const TODAY = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const inWindow = (from, until) => (!from || TODAY >= from) && (!until || TODAY < until);
$$('[data-from],[data-until]').forEach(el => { el.hidden = !inWindow(el.dataset.from, el.dataset.until); });
const findArticles = q => search(AITEMS || (AITEMS = data.articles.map(a => ({ a, head: keyOf(a[0]), key: keyOf(a[0] + ' | ' + a[2]) }))), q).map(x => x.a);
const findPlaces = q => search(PITEMS || (PITEMS = data.places.filter(x => inWindow(x[5], x[6])).map(x => ({ x, head: keyOf(x[0]), key: keyOf(x[0] + ' | ' + x[3]) }))), q).map(p => p.x);
function artsFor(i, c) {
  const re = refRe();
  TREFS = TREFS || data.articles.map(a => [...a[0].matchAll(re)].map(m => parseRef(m[2])).filter(Boolean));
  return data.articles.filter((a, k) => TREFS[k].some(x => x.i === i && (!c || x.c === c)));
}
const HEAD = { places: 'Trong thư viện' };
/* /tags/ searches the topics already on the page, busiest first */
let TOPICS;
function findTopics(q, max) {
  TOPICS = TOPICS || $$('.letter .topiclist a').map(a => { const key = keyOf($('span', a).textContent); return { a, key, head: key, n: +$('small', a).textContent }; })
    .sort((a, b) => b.n - a.n);
  const hits = search(TOPICS, q);
  if (!hits.length) return `<p class="panel">${q.trim().length < 2 ? 'Gõ thêm một chữ nữa.' : 'Không thấy đề tài này. Thử bớt chữ.'}</p>`;
  return `<h3>${hits.length} đề tài</h3>${rows(hits.slice(0, max).map(x => row(x.a.getAttribute('href'), $('span', x.a).textContent, `${x.n} bài`, true)))}`
    + (hits.length > max ? `<button class="btn quiet" data-act="morehits" data-n="${max + 30}">Xem thêm</button>` : '');
}
function results(mode, q, limit) {
  if (!q.trim()) return '';
  if (mode === 'tags') return findTopics(q, limit || 30);
  let h = '';
  const bible = mode === 'art' ? [] : findBible(q), p = parseBible(q);
  if (bible.length) h += `<h3>Kinh Thánh</h3>${rows(bible.slice(0, mode === 'all' ? 4 : 10).map(bibleRow))}`;
  if (mode === 'bible') return h || '<p class="panel">Không thấy sách nào tên như vậy. Thử gõ vài chữ đầu, ví dụ “giang”.</p>';
  const failed = data.placesFailed || data.articlesFailed;
  const ready = [load('places'), load('articles')].every(Boolean);
  if (!ready) return h + (failed ? '<div class="panel" role="alert"><p>Không tải được danh mục bài.</p><p><button class="btn" data-act="retry">Thử lại</button></p></div>' : '<p class="panel" role="status">Đang tải danh mục bài…</p>');
  /* article search still points to Tủ Sách and author pages when the name matches */
  const places = findPlaces(q).filter(x => mode === 'all' || x[4] === 'sach' || x[4] === 'tacgia')
    .sort((a, b) => (b[4] === 'sach') - (a[4] === 'sach'));
  if (places.length) h += `<h3>${mode === 'art' && places[0][4] === 'sach' ? 'Trong Tủ Sách và thư viện' : HEAD.places}</h3>${rows(places.slice(0, mode === 'all' ? 4 : 6).map(([t, s, href]) => row(href, t, s, true)))}`;
  /* a typed passage only lists articles whose title names that passage */
  const exact = p && (p.c || p.num) ? findBible(q).find(x => x.r < 1 && (!p.c || p.c <= BOOKS[x.i].chapters)) : null;
  const arts = exact ? artsFor(exact.i, p.c) : findArticles(q), max = limit || (mode === 'all' ? 5 : 30);
  const label = exact ? `Bài viết về ${BOOKS[exact.i].name}${p.c ? ' ' + p.c : ''}` : 'Bài viết';
  if (arts.length) h += `<h3>${label} · ${arts.length} bài</h3>${rows(arts.slice(0, max).map(artRow))}`;
  if (arts.length > max) h += mode === 'all' ? `<a class="btn quiet" href="${esc(body.dataset.archive)}?tim=${encodeURIComponent(q)}">Xem cả ${arts.length} bài</a>` : `<button class="btn quiet" data-act="morehits" data-n="${max + 30}">Xem thêm</button>`;
  if (!h) h = `<p class="panel">${q.trim().length < 2 ? 'Gõ thêm một chữ nữa.' : 'Không thấy. Thử bớt chữ, hoặc gõ tên tác giả.'}</p>`;
  return h;
}
const paintFind = (box, limit) => { $('.results', box).innerHTML = results(box.dataset.mode, $('input', box).value, limit); };
const refreshFinds = () => $$('.find').forEach(box => { if ($('input', box).value) paintFind(box); });
document.addEventListener('input', e => {
  const box = e.target.closest('.find'); if (!box) return;
  paintFind(box); $('.clear', box).hidden = !e.target.value;
});
document.addEventListener('focusin', e => { const box = e.target.closest('.find'); if (box && box.dataset.mode !== 'bible' && box.dataset.mode !== 'tags') { load('places'); load('articles'); } });
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || e.target.tagName !== 'INPUT' || !e.target.closest('.find')) return;
  e.preventDefault();
  const first = $('.results a.row', e.target.closest('.find'));
  if (first) { e.target.blur(); first.click(); }
});
act.clear = el => { const box = el.closest('.find'), i = $('input', box); i.value = ''; $('.results', box).innerHTML = ''; el.hidden = true; i.focus(); };
act.morehits = el => { const box = el.closest('.find'), n = +el.dataset.n; paintFind(box, n); const next = $$('.results a.row', box)[n - 30]; if (next) next.focus(); };
act.retry = () => { delete data.placesFailed; delete data.articlesFailed; refreshFinds(); };

/* ---------- Bible references ---------- */
function linkRefs(el) {
  if (!BOOKS.length) return;
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
    acceptNode: n => n.parentElement.closest('a,button,h1,h2,h3,h4,code,pre') || !/\d/.test(n.data) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
  });
  const nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
  const re = refRe();
  nodes.forEach(node => {
    const text = node.data.normalize('NFC'), frag = document.createDocumentFragment();
    let last = 0;
    for (const m of text.matchAll(re)) {
      const label = m[2], ref = parseRef(label);
      if (!ref || !/^[\p{Lu}\d]/u.test(label)) continue;
      const at = m.index + m[1].length;
      frag.append(text.slice(last, at));
      const a = document.createElement('a'); a.className = 'ref'; a.href = ref.url; a.dataset.act = 'ref'; a.dataset.ref = label; a.textContent = label;
      frag.append(a); last = at + label.length;
    }
    if (last) { frag.append(text.slice(last)); node.replaceWith(frag); }
  });
}
let refSeq = 0;
act.ref = (el, e) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
  const label = el.dataset.ref, ref = parseRef(label);
  if (!ref) return;
  e.preventDefault();
  const seq = ++refSeq, more = (href, t) => `<a class="btn fill" href="${esc(href)}">${t}</a>`;
  if (!ref.c || ref.c > ref.b.chapters) return openSheet(label, `<p>Mở sách để chọn chương.</p>${more(ref.b.url, `Mở sách ${esc(ref.b.name)}`)}`);
  const full = `${ref.b.url}${ref.c}/`;
  openSheet(label, '<p class="panel" role="status">Đang tải đoạn Kinh Thánh…</p>');
  fetch(full).then(r => { if (!r.ok) throw 0; return r.text(); }).then(t => {
    if (seq !== refSeq || !sheet.open) return;
    const doc = new DOMParser().parseFromString(t, 'text/html');
    const all = new Map($$('.verses li[data-v]', doc).map(li => [+li.dataset.v, $('.vtext', li).textContent]));
    let list = ref.verses ? verseList(ref.verses).filter(n => all.has(n)) : [];
    if (!list.length) list = [...all.keys()];
    openSheet(label, `<div class="prose">${list.map((n, k) => `${k && n > list[k - 1] + 1 ? '<p class="muted">…</p>' : ''}<p><sup>${n}</sup> ${esc(all.get(n))}</p>`).join('')}</div>${more(ref.verses ? ref.url : full, 'Đọc cả chương')}`);
  }).catch(() => { if (seq === refSeq) openSheet(label, `<p>Không tải được đoạn này.</p>${more(ref.url, 'Mở chương')}`); });
};

/* ---------- reading memory ---------- */
/* audio positions are kept by the player under audio-resume:<book>:<source> */
const AUDIO_DAYS = 30;
function lastAudio() {
  let best = null;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || k.indexOf('audio-resume:') !== 0) continue;
      const d = get(k, null), slug = k.split(':')[1];
      if (!d || bySlug[slug] === undefined || !(d.position > 5 || d.next) || Date.now() - d.timestamp > AUDIO_DAYS * 864e5) continue;
      if (!best || d.timestamp > best.timestamp) best = { slug, source: +k.split(':')[2], ...d };
    }
  } catch (e) {}
  return best;
}
function resumeCards() {
  const out = [], l = get('pa-last', null), pos = get('pa-pos', {});
  if (l && bySlug[l.s] !== undefined && pos[`${l.s}.${l.c}`]) {
    const b = BOOKS[bySlug[l.s]], v = pos[`${l.s}.${l.c}`];
    out.push({ at: l.at, h: row(`${b.url}${l.c}/#c${l.c}-${v}`, `Đọc tiếp ${b.name} ${l.c}`, `Đến câu ${v}`, true) });
  }
  const au = lastAudio();
  if (au) {
    /* positions saved by the previous site have no scope: ask which of the book's recordings go chapter by chapter */
    const b = BOOKS[bySlug[au.slug]], per = au.scope ? au.scope === 'chapter' : (b.perChapter || []).includes(au.source) && au.chapter > 0;
    out.push({ at: au.timestamp, h: row(per ? `${b.url}${au.chapter}/` : b.url, per ? `Nghe tiếp ${b.name} ${au.chapter}` : `Nghe tiếp sách ${b.name}`, au.position > 5 ? `Từ ${clock(au.position)}` : 'Từ đầu chương', true) });
  }
  return out.sort((a, b) => b.at - a.at);
}
/* Tủ Sách: one entry per book, the chapter and paragraph reached */
function bookCards(only) {
  return Object.entries(get('pa-books', {})).filter(([u, b]) => b && b.url && (!only || u === only))
    .map(([, b]) => ({ at: b.at, h: row(b.p ? `${b.url}#p${b.p}` : b.url, only ? `Đọc tiếp chương ${b.n}` : `Đọc tiếp ${b.name}`,
      [only ? '' : `Chương ${b.n}`, b.p ? `đã đọc khoảng ${b.pct}%` : ''].filter(Boolean).join(' · '), true) }))
    .sort((a, b) => b.at - a.at);
}
function paintMemory() {
  const bible = resumeCards(), books = bookCards(), saved = markedKeys().length;
  const cards = [...bible, ...books.slice(0, 1)].sort((a, b) => b.at - a.at);
  $$('[data-resume]').forEach(box => {
    const kind = box.dataset.resume;
    const list = (kind === 'bible' ? bible : kind === 'books' ? books : kind === 'book' ? bookCards(box.closest('[data-book]').dataset.book) : cards).map(x => x.h);
    if (kind === 'bible' && saved) list.push('<a class="row" href="#" data-act="marks"><span><b>Câu đã tô và đánh dấu</b></span><i class="go" aria-hidden="true"></i></a>');
    box.hidden = !list.length;
    $('.rows', box).innerHTML = list.map(x => `<li>${x}</li>`).join('');
  });
  const fresh = $('#newcomer'); if (fresh) fresh.hidden = !!cards.length || !!get('pa-seen', false);
}
/* /tags/: the breeze over the grapes, remembered on this device */
const wind = on => { const a = $('.arbor'), b = $('[data-act="wind"]', a); a.classList.toggle('wind', on); b.textContent = on ? 'Dừng chuyển động' : 'Cho gió thổi'; };
act.wind = () => { const on = !$('.arbor').classList.contains('wind'); wind(on); raw('pa-wind', on ? null : 'off'); };
act.dismiss = el => { set('pa-seen', true); el.closest('#newcomer').hidden = true; };

/* ---------- page parts ---------- */
act.testament = el => {
  const t = el.dataset.t;
  $$('.testament').forEach(s => s.classList.toggle('on', s.dataset.t === t));
  $$('.seg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === t));
  raw('pa-testament', t);
};
act.video = (el, e) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault();
  const f = document.createElement('iframe');
  f.src = `${el.dataset.src}${el.dataset.src.includes('?') ? '&' : '?'}autoplay=1`;
  f.title = el.getAttribute('aria-label'); f.allow = 'autoplay; encrypted-media; picture-in-picture'; f.allowFullscreen = true;
  el.replaceWith(f); f.focus();
};
/* in-page anchors inside a collapsible table of contents */
act.sec = el => { if (!wide()) { const d = el.closest('details'); if (d) d.open = false; } };

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (el && act[el.dataset.act]) act[el.dataset.act](el, e);
});

window.PA = { $, $$, esc, get, set, raw, clock, dmy, act, openSheet, closeAll, toast, openTemplate, row, BOOKS, bySlug, wide, reduce, paintMemory };

/* ---------- on load ---------- */
$$('a.video').forEach(a => {
  const p = document.createElement('p'); p.className = 'video-link';
  p.innerHTML = `<a href="${esc(a.href)}" target="_blank" rel="noopener">Mở trên YouTube</a>`;
  a.after(p);
});
$$('[data-refs]').forEach(linkRefs);
const page = body.dataset.page;
if (!['home', 'kt', 'archive', 'year', 'month', '404'].includes(page)) set('pa-seen', true);
paintMemory();
addEventListener('pageshow', e => { if (e.persisted) paintMemory(); });
if (page === 'kt') {
  const t = raw('pa-testament') || (() => { const l = get('pa-last', null); return l && bySlug[l.s] !== undefined ? BOOKS[bySlug[l.s]].testament : 'old'; })();
  const b = $(`.seg button[data-t="${t}"]`); if (b) act.testament(b);
  const l = get('pa-last', null); if (l && bySlug[l.s] !== undefined) { const a = $(`.testament a[href="${BOOKS[bySlug[l.s]].url}"]`); if (a) a.setAttribute('aria-current', 'true'); }
}
if (page === 'book') {
  const wrap = $('[data-book]'), l = get('pa-last', null);
  if (wrap && l && l.s === wrap.dataset.book) $$('.nums a', wrap).filter(a => a.getAttribute('href').endsWith(`/${l.c}/`)).forEach(a => a.classList.add('now'));
}
$$('.doc > aside details').forEach(d => { d.open = wide(); });
const toc = $('.doc > aside');
if (toc && wide()) { const cur = $('[aria-current]', toc); if (cur) toc.scrollTop = cur.offsetTop - toc.clientHeight / 2; }
if (page === 'tags') {
  wind(raw('pa-wind') !== 'off');
  const mark = () => $$('.letters a').forEach(a => { if (a.hash === location.hash) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
  addEventListener('hashchange', mark); mark();
}
const bar = $('#progress');
if (['article', 'reading', 'doctrine', 'episode'].includes(page)) {
  const paint = () => { const max = root.scrollHeight - innerHeight; bar.style.width = max > 0 ? Math.min(100, scrollY / max * 100) + '%' : '0'; };
  addEventListener('scroll', paint, { passive: true }); paint();
}
const q = new URLSearchParams(location.search).get('tim');
const art = $('.find[data-mode="art"]');
if (q && art) { const i = $('input', art); i.value = q; $('.clear', art).hidden = false; paintFind(art); }
})();
