/* Tạo Thế 2048: draws the game and wires input, sound and storage. */
import { LEVELS, MAIN_COUNT, TEXT, level, dayLabel } from './data.js';
import { DEFS, icon } from './icons.js';
import { MAX_UNDOS, REST_EVERY, WIN_VALUE, canMove, maxValue, newGame, parseSave, step, undo } from './logic.js';
import { createSound } from './audio.js';

const KEY = { save: 'taothe:save', best: 'taothe:best', settings: 'taothe:settings' };
const SLIDE_MS = 130;

const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

const root = document.getElementById('tt');
const $ = s => root.querySelector(s);
const board = $('.tt-board'), layer = $('.tt-tiles'), overlay = $('.tt-overlay'), flash = $('.tt-flash');

const settings = { lang: 'vi', sound: true, music: true, numbers: true, ...(read(KEY.settings) || {}) };
if (!TEXT[settings.lang]) settings.lang = 'vi';
const best = Number(read(KEY.best)) || 0;
let state = parseSave(read(KEY.save)) || newGame(best);
state.best = Math.max(best, state.best);
let shown = level(Math.max(2, state.found)).tier - 1; // verse on the card
let fresh = true;                                     // card shows the newest tile
let confirming = false;
const sound = createSound();
sound.set(settings);

root.insertAdjacentHTML('afterbegin', DEFS);

const t = () => TEXT[settings.lang];
const other = () => (settings.lang === 'vi' ? 'en' : 'vi');
const num = n => n.toLocaleString(settings.lang === 'vi' ? 'vi-VN' : 'en-US');
let sayLater = 0;
const say = msg => { clearTimeout(sayLater); $('.tt-live').textContent = msg; };
/* the same words twice in a row are read only if the region is emptied first */
const sayAgain = msg => { say(''); sayLater = setTimeout(() => say(msg), 100); };

/* ---------- tiles ---------- */
const nodes = new Map();

function tileNode(tile) {
  const l = level(tile.value);
  const el = document.createElement('div');
  el.className = 'tt-tile';
  el.setAttribute('role', 'img');
  el.style.setProperty('--c', l.color);
  el.innerHTML = `<div class="tt-face">${icon(l.key, 'tt-icon')}<span class="tt-num">${tile.value}</span><span class="tt-name"></span></div>`;
  if (tile.state === 'merged') {
    const count = l.tier >= 6 ? 10 : 6;
    el.insertAdjacentHTML('beforeend', '<span class="tt-burst"></span>' +
      Array.from({ length: count }, (_, i) => `<i class="tt-spark" style="--a:${Math.round((i / count) * 360)}deg;--d:${i % 2 ? 16 : 23}cqw"></i>`).join(''));
  }
  return el;
}

function drawTiles() {
  const seen = new Set();
  for (const tile of [...state.tiles].sort((a, b) => a.id - b.id)) {
    seen.add(tile.id);
    let el = nodes.get(tile.id);
    const added = !el || el.dataset.value !== String(tile.value);
    if (added) {
      el?.remove();
      el = tileNode(tile);
      el.dataset.value = tile.value;
      nodes.set(tile.id, el);
    }
    el.style.transform = `translate(calc(${tile.col} * (100% + var(--gap))), calc(${tile.row} * (100% + var(--gap))))`;
    el.dataset.state = tile.state;
    const l = level(tile.value);
    el.querySelector('.tt-name').textContent = l.short[settings.lang];
    el.querySelector('.tt-name').lang = settings.lang;
    el.setAttribute('aria-label', `${l.name[settings.lang]} (${tile.value}), ${t().row} ${tile.row + 1} ${t().col} ${tile.col + 1}`);
    el.setAttribute('aria-hidden', tile.state === 'dying');
    if (added) layer.append(el);
  }
  for (const [id, el] of nodes) if (!seen.has(id)) { el.remove(); nodes.delete(id); }
}

/* ---------- panels ---------- */
function drawHud() {
  $('[data-v="score"]').textContent = num(state.score);
  $('[data-v="best"]').textContent = num(state.best);
  const done = state.moves % REST_EVERY;
  const rested = state.moves > 0 && done === 0;
  $('.tt-dots').innerHTML = Array.from({ length: REST_EVERY }, (_, i) =>
    `<i class="${i === REST_EVERY - 1 ? 'seventh ' : ''}${i < done || rested ? 'on' : ''}"></i>`).join('');
  $('[data-v="rest"]').textContent = rested ? t().restNow : t().restLeft(REST_EVERY - done);
  $('.tt-undos').textContent = state.undos;
  $('[data-do="undo"]').setAttribute('aria-disabled', !(state.undos > 0 && state.history.length && state.status !== 'won'));
}

function drawWeek() {
  const top = maxValue(state.tiles);
  const reached = level(Math.max(2, top)).day;
  $('.tt-days').innerHTML = Array.from({ length: 7 }, (_, i) => {
    const day = i + 1;
    const first = LEVELS.findIndex(l => l.day === day);
    const on = reached >= day;
    return `<li><button type="button" data-do="day" data-i="${first}" class="${on ? 'on' : ''}" ${on ? '' : 'aria-disabled="true"'} aria-label="${esc(dayLabel(day, settings.lang))}: ${esc(on ? LEVELS[first].name[settings.lang] : t().unknown)}">${day}</button></li>`;
  }).join('');
  root.dataset.day = reached;
  sound.setDepth(level(Math.max(2, top)).tier);
}

function drawCard() {
  const l = LEVELS[shown], a = settings.lang, b = other();
  const newest = level(Math.max(2, state.found)).tier - 1;
  $('.tt-card').style.setProperty('--c', l.color);
  $('.tt-card-body').innerHTML = `
    <div class="tt-card-head">
      <span class="tt-medal">${icon(l.key)}</span>
      <div>
        <p class="eyebrow">${fresh && shown === newest ? t().newest : t().reading} · ${esc(dayLabel(l.day, a))}</p>
        <h2><span lang="${a}">${esc(l.name[a])}</span> <span class="tt-alt" lang="${b}">${esc(l.name[b])}</span></h2>
      </div>
    </div>
    <blockquote lang="${a}"><p>${esc(l.verse[a])}</p><footer>${esc(l.ref[a])}</footer></blockquote>
    <blockquote class="tt-alt" lang="${b}"><p>${esc(l.verse[b])}</p><footer>${esc(l.ref[b])}</footer></blockquote>
    <p class="tt-card-foot"><button type="button" class="btn quiet" data-do="listen">♪ <span>${a === 'vi' ? 'Nghe lại' : 'Hear it'}</span></button> <a href="${l.ref.url}">${t().readVerse}</a></p>`;
}

function drawJournal() {
  const found = level(Math.max(2, state.found)).tier;
  const all = state.endless || found > MAIN_COUNT ? LEVELS : LEVELS.slice(0, MAIN_COUNT);
  const a = settings.lang, b = other();
  $('.tt-journal').innerHTML = all.map((l, i) => {
    const open = l.tier <= found;
    return `<li><button type="button" data-do="page" data-i="${i}" ${open ? '' : 'aria-disabled="true"'} ${i === shown ? 'aria-current="true"' : ''} style="--c:${l.color}">
      <span class="tt-medal">${open ? icon(l.key) : '<b>?</b>'}</span>
      <span class="tt-entry"><small>${esc(dayLabel(l.day, a))} · ${l.value}</small>
      <b lang="${a}">${open ? esc(l.name[a]) : t().unknown}</b>${open ? `<span lang="${b}">${esc(l.name[b])}</span>` : ''}</span></button></li>`;
  }).join('');
}

function drawText() {
  root.querySelectorAll('[data-t]').forEach(el => { el.textContent = t()[el.dataset.t]; });
  root.querySelectorAll('[data-t-label]').forEach(el => { el.setAttribute('aria-label', t()[el.dataset.tLabel]); });
  root.querySelectorAll('[data-do="lang"]').forEach(el => el.setAttribute('aria-pressed', el.dataset.lang === settings.lang));
  for (const k of ['sound', 'music', 'numbers']) {
    const el = $(`[data-do="${k}"]`);
    el.setAttribute('aria-pressed', settings[k]);
    el.querySelector('b').textContent = settings[k] ? t().on : t().off;
  }
  $('.tt-how').lang = settings.lang;
  root.classList.toggle('tt-nonum', !settings.numbers);
}

/* ---------- the hint ---------- */
const hintButton = $('[data-do="hint"]'), hintMark = $('.tt-hint');
let hinter = null;  // promise of the function that answers, once asked for
let failures = 0;
let asking = null;  // the game a hint is being worked out for
let hint = null;    // { state, dir }: dir is null when the hint could not be had
const canHint = () => !confirming && state.status === 'playing';

/* a browser without WebAssembly, or one that blocks it, gets no button */
try {
  new WebAssembly.Module(Uint8Array.of(0, 97, 115, 109, 1, 0, 0, 0));
  hintButton.hidden = false;
} catch { /* the game plays on without it */ }

/* The code is fetched at the first tap: a script of its own, its hash in its address, which the
   page gives. A browser keeps a failed import(), so a retry asks under a new address. */
function loadHinter() {
  hinter ||= import(hintButton.dataset.src + (failures ? `?again=${failures}` : ''))
    .then(m => m.createHinter())
    .catch(e => { failures++; hinter = null; throw e; });
  return hinter;
}

function drawHint() {
  hintButton.setAttribute('aria-disabled', !canHint());
  /* any move, undo or new game makes a new state, and the hint goes with the old one */
  const on = hint?.state === state && canHint();
  hintMark.hidden = !on;
  if (!on) return;
  hintMark.lang = settings.lang;
  hintMark.dataset.dir = hint.dir || 'none';
  hintMark.querySelector('b').textContent = hint.dir ? t().dir[hint.dir] : t().hintFailed;
}

async function askHint() {
  if (!canHint()) return sound.blocked();
  const asked = state;
  sound.click();
  if (asking === asked) return;
  asking = asked;
  hint = null;
  drawHint();
  hintButton.setAttribute('aria-busy', 'true');
  let dir = null;
  try {
    dir = (await loadHinter())(asked);
  } catch (e) {
    hinter = null; // an engine that has trapped is not used again
    console.warn('hint:', e);
  }
  if (asking === asked) { asking = null; hintButton.removeAttribute('aria-busy'); }
  if (state !== asked || !canHint()) return; // the player has moved on
  hint = { state, dir };
  drawHint();
  sayAgain(dir ? t().hintSay(t().dir[dir]) : t().hintFailed);
}

/* ---------- dialog over the board ---------- */
function drawOverlay(delay = 0) {
  let eyebrow, title, body, actions, l = null;
  drawHint();
  const top = maxValue(state.tiles);
  if (confirming) {
    [eyebrow, title, body] = [t().restart, t().newGameQ, t().newGameBody];
    actions = [['cancel', t().cancel], ['new', t().newGame, true]];
  } else if (state.status === 'won') {
    l = level(WIN_VALUE);
    [eyebrow, title, body] = [t().wonEyebrow, t().wonTitle, t().wonBody];
    actions = [['keep', t().keep, true], ['new', t().newGame]];
  } else if (state.status === 'over') {
    l = level(top);
    [eyebrow, title, body] = [t().overEyebrow, t().overTitle, t().overBody(l.name[settings.lang], num(state.score))];
    actions = [...(state.undos && state.history.length ? [['undo', t().undo]] : []), ['new', t().newGame, true]];
  } else {
    overlay.hidden = true;
    overlay.innerHTML = '';
    return;
  }
  overlay.lang = settings.lang;
  overlay.style.setProperty('--delay', `${delay}ms`);
  overlay.innerHTML = `<div>${l ? `<span class="tt-medal big" style="--c:${l.color}">${icon(l.key)}</span>` : ''}
    <p class="tt-eyebrow">${esc(eyebrow)}</p><h2 id="tt-dialog-title">${esc(title)}</h2><p>${esc(body)}</p>
    <p class="tt-actions">${actions.map(([act, label, main]) => `<button type="button" class="${main ? 'main' : ''}" data-do="${act}">${esc(label)}</button>`).join('')}</p></div>`;
  overlay.hidden = false;
  overlay.querySelector('.main').focus({ preventScroll: true });
}

function render(delay = 0) {
  drawTiles();
  drawHud();
  drawWeek();
  drawCard();
  drawJournal();
  drawText();
  drawOverlay(delay);
  write(KEY.best, state.best);
  write(KEY.save, { ...state, tiles: state.tiles.filter(x => x.state !== 'dying') });
}

/* ---------- actions ---------- */
function effects(values) {
  const top = Math.max(...values);
  if (calm()) return;
  navigator.vibrate?.(top >= 128 ? [0, SLIDE_MS, 35] : [0, SLIDE_MS, 10]);
  const l = level(top);
  flash.style.background = `radial-gradient(circle, ${l.color}, transparent 72%)`;
  flash.animate([{ opacity: 0 }, { opacity: Math.min(0.55, 0.1 + l.tier * 0.045), offset: 0.2 }, { opacity: 0 }], { duration: 380 + l.tier * 40, delay: SLIDE_MS });
  if (l.tier >= 7) {
    const px = 2 + (l.tier - 7) * 1.6;
    board.animate([0, -px, px, -px * 0.6, px * 0.4, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: 340, delay: SLIDE_MS });
  }
}

function nudge(dir) {
  if (calm()) return;
  const to = { left: '-6px, 0', right: '6px, 0', up: '0, -6px', down: '0, 6px' }[dir];
  board.animate([{ transform: 'translate(0,0)' }, { transform: `translate(${to})` }, { transform: 'translate(0,0)' }], 150);
}

function move(dir) {
  if (confirming || state.status !== 'playing') return;
  const next = step(state, dir);
  if (!next) { sound.blocked(); nudge(dir); return; }
  if (next.state.found > state.found) { shown = level(next.state.found).tier - 1; fresh = true; }
  state = next.state;
  const { merges, gained, rested, won, over } = next.event;
  sound.slide(dir);
  if (merges.length) {
    sound.merge(merges.map(level));
    effects(merges);
    say(t().made(level(Math.max(...merges)).name[settings.lang], gained));
  }
  if (rested) { sound.rest(); say(t().restNow); }
  if (over) sound.over();
  if (gained) {
    const float = $('.tt-gain');
    float.textContent = `+${num(gained)}`;
    float.classList.remove('go');
    void float.offsetWidth;
    float.classList.add('go');
  }
  render(SLIDE_MS + (won ? 900 : 500));
}

const actions = {
  undo() {
    const prev = undo(state);
    if (!prev) return sound.blocked();
    state = prev;
    sound.undo();
    say(t().undone);
    render();
  },
  restart() {
    if (state.status === 'playing' && state.score > 0) { confirming = true; sound.click(); drawOverlay(); }
    else actions.new();
  },
  cancel() { confirming = false; sound.click(); drawOverlay(); $('[data-do="restart"]').focus({ preventScroll: true }); },
  new() {
    confirming = false;
    state = newGame(state.best, state.nextId);
    shown = level(state.found).tier - 1;
    fresh = true;
    sound.restart();
    say(t().restarted);
    render();
  },
  keep() {
    state = { ...state, endless: true, status: canMove(state.tiles) ? 'playing' : 'over' };
    sound.restart();
    render();
  },
  lang(el) { settings.lang = el.dataset.lang; saveSettings(); sound.click(); render(); },
  sound() { toggle('sound'); },
  music() { toggle('music'); },
  numbers() { toggle('numbers'); },
  day(el) { openPage(el, true); },
  page(el) { openPage(el); },
  listen() { sound.voice(LEVELS[shown].key); },
  hint() { askHint(); },
};

function saveSettings() { write(KEY.settings, settings); sound.set(settings); }
function toggle(k) { settings[k] = !settings[k]; saveSettings(); sound.click(); drawText(); }

function openPage(el, scroll) {
  if (el.getAttribute('aria-disabled') === 'true') return sound.blocked();
  shown = +el.dataset.i;
  fresh = false;
  sound.voice(LEVELS[shown].key);
  const { do: kind, i } = el.dataset;
  drawCard();
  drawJournal();
  root.querySelector(`[data-do="${kind}"][data-i="${i}"]`)?.focus({ preventScroll: true });
  if (scroll || el.closest('.tt-journal')) $('.tt-card').scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' });
}

root.addEventListener('click', e => {
  const el = e.target.closest('[data-do]');
  if (el) actions[el.dataset.do](el);
});

/* e.code, so that W A S D still work with a Vietnamese keyboard input method */
const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right' };
document.addEventListener('keydown', e => {
  sound.unlock();
  if (e.altKey || document.querySelector('dialog[open]') || e.target.closest?.('input,textarea,select,[contenteditable]')) return;
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); actions.undo(); return; }
  if (e.ctrlKey || e.metaKey) return;
  if (e.code === 'Escape' && confirming) return actions.cancel();
  if (KEYS[e.code]) { e.preventDefault(); move(KEYS[e.code]); return; }
  if (e.repeat) return;
  if (e.code === 'KeyZ' || e.code === 'KeyU') actions.undo();
  else if (e.code === 'KeyR') actions.restart();
  else if (e.code === 'KeyM') actions.sound();
});

/* swipe: act as soon as the finger has travelled far enough */
let start = null;
board.addEventListener('pointerdown', e => {
  if (e.button > 0 || e.target.closest('button')) return;
  start = { id: e.pointerId, x: e.clientX, y: e.clientY };
});
addEventListener('pointermove', e => {
  if (!start || e.pointerId !== start.id) return;
  const dx = e.clientX - start.x, dy = e.clientY - start.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return;
  start = null;
  move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
});
addEventListener('pointerup', () => { start = null; });
addEventListener('pointercancel', () => { start = null; });
['pointerup', 'click'].forEach(name => root.addEventListener(name, () => sound.unlock(), true));

document.addEventListener('visibilitychange', () => { if (document.hidden) sound.pause(); else sound.unlock(); });
addEventListener('pagehide', () => sound.pause());

render();
root.classList.add('ready');
