/*
 * Hidden Scrolls screens: welcome, question, discovery, results, review and the
 * Treasury. Rules live in state.js and match.js; this file only draws.
 */
import { utcDate, isDate, scheduleDate, challengeNumber, msToNext } from './challenge.js';
import { match, buildIndex, vocabulary, MAX_INPUT } from './match.js';
import { TIERS, tierInfo } from './rarity.js';
import {
  QUESTION_MS, createStore, newRun, phase, isDone, remaining, startQuestion, record, advance,
  scoreOf, rarestOf, bestScore, streak, activeDate, discover, addReport, expired,
} from './state.js';
import { shareText, formatNumber } from './share.js';
import { STRINGS, CATEGORY_NAMES } from './i18n.js';
import { emblem, gem } from './art.js';
import { createIntro } from './intro.js';

const root = document.getElementById('hs');
const BASE = root.dataset.base;
const CONTACT = 'contact@phucamtv.com';

const params = new URLSearchParams(location.search);
/* never today's: that would show the answers before the real attempt */
const preview = isDate(params.get('preview')) && params.get('preview') !== utcDate() ? params.get('preview') : null;
const storage = (() => { try { return window.localStorage; } catch { return null; } })();
const KEY = preview ? 'hs-preview-v1' : 'hs-v1';
const store = createStore(KEY, storage);
const intro = createIntro(root.querySelector('.hs-intro'), storage);
/* parsing a year of history for every label is slow: read once per screen */
let cached = null;
const state = () => cached || (cached = store.read());
const update = change => (cached = store.update(change));

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* ---------- data, loaded only when a screen needs it ---------- */
const files = new Map();
function getJSON(path) {
  if (!files.has(path)) {
    files.set(path, fetch(BASE + path).then(r => { if (!r.ok) throw new Error(`${r.status} ${path}`); return r.json(); })
      .catch(e => { files.delete(path); throw e; }));
  }
  return files.get(path);
}

let date, day, qids, words, collection;
const questions = [];            // by position in today's challenge
const indexes = [];

async function loadDay() {
  const today = preview || utcDate();
  date = activeDate(state(), today, Date.now());
  const { first, last } = await getJSON('index.json');
  const at = scheduleDate(date, first, last);
  day = (await getJSON(`schedule/${at.slice(0, 7)}.json`))[at];
  const run = state().runs[date];
  /* a run kept from a schedule that has since been redone cannot be resumed */
  if (run && !isDone(run) && run.q.join() !== day.map(d => d[0]).join()) update(d => { delete d.runs[date]; });
  qids = state().runs[date]?.q || day.map(d => d[0]);
}

const tiersFor = i => day.find(d => d[0] === qids[i])?.[1];

async function loadQuestion(i) {
  if (i >= qids.length || questions[i]) return;
  const [q, names] = await Promise.all([getJSON(`q/${qids[i]}.json`), words || getJSON('vocabulary.json').then(vocabulary)]);
  words = names;
  const tiers = tiersFor(i);
  questions[i] = q;
  /* only the answers this day was published with can score */
  if (tiers) indexes[i] = buildIndex(q.entities.filter(e => tiers[e.id]));
}

/* ---------- small pieces ---------- */
let view = null;                 // {name: 'collection'} or {name: 'review', i}
const lang = () => state().lang || 'vi';
const t = () => STRINGS[lang()];
const num = n => formatNumber(n, lang());
const name = e => e[lang()];
const refName = e => lang() === 'en' ? e.refEn : e.refVi;
const prettyDate = d => {
  if (lang() === 'en') return new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
  const [y, m, day_] = d.split('-').map(Number);
  return `${day_} tháng ${m} năm ${y}`;
};
const currentRun = () => state().runs[date];
/* an answer can be gone from a day that was later redone: keep what was typed */
const entityOf = (i, id) => questions[i]?.entities.find(e => e.id === id);
const answerName = (i, a) => { const e = entityOf(i, a.id); return e ? name(e) : a.text; };

const button = (act, label, cls = '', extra = '') => `<button type="button" class="hs-btn ${cls}" data-hs="${act}"${extra}>${label}</button>`;

const badge = tier => {
  const info = tierInfo(tier);
  return `<span class="hs-badge hs-tier-${tier}">${gem(tier)}<span>${info[lang()]}</span></span>`;
};

const outcomeName = a => ({ correct: t().correct, wrong: t().wrong, skip: t().skipped, timeout: t().timeout })[a.outcome];

const notices = () => [
  preview ? `<p class="hs-note" role="note">${esc(t().preview(prettyDate(preview)))}</p>` : '',
  store.persistent ? '' : `<p class="hs-note" role="note">${esc(t().noStorage)}</p>`,
].join('');

const pips = run => `<ol class="hs-pips" aria-hidden="true">${qids.map((_, i) => {
  const a = run.answers[i];
  return `<li class="${a ? (a.outcome === 'correct' ? `hs-tier-${a.tier} hs-got` : 'hs-missed') : ''}${i === run.i ? ' hs-now' : ''}"></li>`;
}).join('')}</ol>`;

const stats = data => `<dl class="hs-stats">
  <div><dt>${t().streak}</dt><dd>${num(streak(data, preview || utcDate()))}</dd></div>
  <div><dt>${t().best}</dt><dd>${num(bestScore(data))}</dd></div></dl>`;

const languageSwitch = () => `<div class="hs-lang" role="group" aria-label="${t().language}">${[['vi', 'Tiếng Việt'], ['en', 'English']]
  .map(([v, label]) => `<button type="button" data-hs="lang" data-val="${v}" lang="${v}" aria-pressed="${lang() === v}">${label}</button>`).join('')}</div>`;

/* ---------- welcome ---------- */
function welcome() {
  const data = state();
  const run = data.runs[date];
  const found = Object.keys(data.found).length;
  return `<div class="hs-screen hs-welcome">
    <p class="hs-eyebrow">${t().daily} · ${esc(t().challenge(challengeNumber(date)))} · ${prettyDate(date)}</p>
    <h1 class="hs-title" tabindex="-1">${t().name}</h1>
    <p class="hs-sub" lang="${lang() === 'vi' ? 'en' : 'vi'}">${t().otherName}</p>
    <p class="hs-pitch">${t().pitch}</p>
    ${notices()}
    <p class="hs-rule">${t().rule}</p>
    ${button('start', run?.answers.length ? t().resume : t().start, 'hs-primary hs-big')}
    <div class="hs-row">${button('how', t().how)}${button('collection', `${t().collection}${found ? ` (${found})` : ''}`)}</div>
    ${stats(data)}
    ${languageSwitch()}
  </div>`;
}

/* ---------- question ---------- */
const RING = 2 * Math.PI * 26;
function question(run) {
  const q = questions[run.i];
  const left = Math.ceil(remaining(run, Date.now()) / 1000);
  return `<div class="hs-screen hs-question">
    <div class="hs-bar">
      <p class="hs-count">${t().question(run.i + 1, qids.length)}</p>
      <div class="hs-timer" role="timer" aria-label="${esc(t().timeLeft(left))}">
        <svg viewBox="0 0 60 60" aria-hidden="true"><circle class="hs-track" cx="30" cy="30" r="26"/><circle class="hs-left" cx="30" cy="30" r="26" stroke-dasharray="${RING.toFixed(1)}"/></svg>
        <span aria-hidden="true">${left}</span>
      </div>
      <p class="hs-score">${t().score}<b>${num(scoreOf(run))}</b></p>
    </div>
    ${pips(run)}
    <div class="hs-card">
      ${emblem(q.cat)}
      <p class="hs-eyebrow">${CATEGORY_NAMES[lang()][q.cat]}</p>
      <h1 id="hs-prompt" tabindex="-1">${esc(q[lang()])}</h1>
    </div>
    <form class="hs-form" novalidate>
      <label class="sr" for="hs-input">${t().yourAnswer}</label>
      <input id="hs-input" type="text" maxlength="${MAX_INPUT}" placeholder="${t().placeholder}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="send" aria-describedby="hs-prompt hs-msg">
      <p class="hs-msg" id="hs-msg" role="alert"></p>
      <button type="submit" class="hs-btn hs-primary hs-big">${t().submit}</button>
      ${button('skip', t().skip, 'hs-skip')}
    </form>
    <p class="sr" id="hs-announce" aria-live="polite"></p>
  </div>`;
}

/* ---------- discovery ---------- */
/* the words in the verse that are the answer, picked out so a long verse is
   quick to read */
function marked(e) {
  const en = lang() === 'en';
  const verse = (en ? e.verseEn : e.verse).normalize('NFC');
  /* only the first of its names the verse uses: a second spelling may belong to
     someone else in the same sentence */
  for (const name_ of en ? [e.en, ...(e.een || []), ...(e.alt || [])] : [e.vi, ...(e.alt || []), ...(e.ev || [])]) {
    const bare = en ? name_.replace(/^(the|a|an) /i, '') : name_.normalize('NFC');
    let pattern = bare.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    /* English spellings differ in their joins: "Beth-shemesh" is "Beth Shemesh",
       "Lot's" has a curly apostrophe, and a list may add a comma */
    if (en) pattern = pattern.replace(/['’]/g, "['’]").replace(/[-\s]+/g, ',?[-\\s]+') + '(?:es|s)?';
    const parts = verse.split(new RegExp(`(^|[^\\p{L}\\p{M}])(${pattern})(?![\\p{L}\\p{M}-])`, 'giu'));
    /* split with two groups gives: text, before, name, text, … */
    if (parts.length > 1) return parts.map((p, i) => i % 3 === 2 ? `<mark>${esc(p)}</mark>` : esc(p || '')).join('');
  }
  return esc(verse);
}

const passage = e => `<blockquote lang="${lang()}"><p>${marked(e)}</p></blockquote>
    <p class="hs-ref">${esc(refName(e))}${t().translation ? `<small> · ${t().translation}</small>` : ''}</p>
    ${e.differs && t().differs ? `<p class="hs-small">${t().differs}</p>` : ''}
    <p>${esc(lang() === 'en' ? e.den : e.dvi)}</p>
    <a class="hs-btn hs-read" href="${esc(e.url)}">${t().read}</a>`;

function answerList(i, mine) {
  const tiers = tiersFor(i);
  const list = questions[i].entities.filter(e => tiers[e.id]).sort((a, b) => tiers[b.id] - tiers[a.id] || name(a).localeCompare(name(b), lang()));
  return `<details class="hs-others"><summary>${t().others(list.length)}</summary><ul>${list.map(e => `<li><details class="hs-answer">
    <summary><span class="hs-name">${esc(name(e))}${e.id === mine ? ` <em>· ${t().mine}</em>` : ''}</span>${badge(tiers[e.id])}</summary>
    <div>${passage(e)}</div></details></li>`).join('')}</ul></details>`;
}

function discovery(run, i, reviewing) {
  const a = run.answers[i];
  const q = questions[i];
  const tiers = tiersFor(i);
  const found = a.outcome === 'correct' ? entityOf(i, a.id) : null;
  const ok = !!found;
  /* on a miss, a familiar answer to learn, with the rarest one named below it */
  const all = q.entities.filter(e => tiers[e.id]).sort((x, y) => tiers[x.id] - tiers[y.id]);
  const show = found || all[0];
  const rarest = all.at(-1);
  const verdict = outcomeName(a);
  const tier = tiers[show.id];
  const last = i === qids.length - 1;
  return `<div class="hs-screen hs-discovery">
    <div class="hs-bar">
      <p class="hs-count">${t().question(i + 1, qids.length)}</p>
      <p class="hs-score">${t().score}<b data-count-from="${reviewing || !ok ? '' : scoreOf(run) - a.points}" data-count-to="${scoreOf(run)}">${num(scoreOf(run))}</b></p>
    </div>
    ${pips({ ...run, i })}
    <p class="hs-asked">${esc(q[lang()])}</p>
    ${ok ? '' : `<div class="hs-miss"><h1 tabindex="-1">${verdict}</h1>
      ${a.text ? `<p>${esc(t().youTyped(a.text))}</p>` : ''}
    </div>`}
    ${a.shared ? `<p class="hs-note">${esc(t().shared(a.text))}</p>` : ''}
    <article class="hs-card hs-found hs-t${tier}${reviewing ? '' : ' hs-reveal'}">
      ${ok ? `<p class="hs-verdict" aria-hidden="true">✓ ${verdict}</p>` : `<p class="hs-eyebrow">${t().missed}</p>`}
      <div class="hs-art">${emblem(q.cat)}${gem(tier)}<i></i><i></i><i></i><i></i><i></i><i></i></div>
      ${ok ? `<h1 tabindex="-1"><span class="sr">${verdict} </span><span class="hs-name">${esc(name(show))}</span><span class="sr">, ${tierInfo(tier)[lang()]}, ${t().points(num(a.points))}</span></h1>` : `<h2>${esc(name(show))}</h2>`}
      <p class="hs-worth"${ok ? ' aria-hidden="true"' : ''}>${badge(tier)}${ok ? `<b>${t().points(num(a.points))}</b>` : ''}</p>
      ${passage(show)}
    </article>
    ${!ok && rarest.id !== show.id ? `<p class="hs-rarer">${t().rarer} <a href="${esc(rarest.url)}"><b>${esc(name(rarest))}</b> · ${esc(refName(rarest))}</a></p>` : ''}
    <div class="hs-go">${reviewing
      ? button('back', t().back, 'hs-primary hs-big')
      : button('next', last ? t().toResults : t().next, 'hs-primary hs-big')}</div>
    ${answerList(i, a.id)}
    ${a.outcome === 'wrong' ? `<div class="hs-appeal" id="hs-appeal">${button('appeal', t().appeal, 'hs-link', ` data-i="${i}"`)}</div>` : ''}
  </div>`;
}

/* ---------- results ---------- */
function results(run) {
  const data = state();
  const best = rarestOf(run);
  const bestAt = best ? run.answers.indexOf(best) : -1;
  return `<div class="hs-screen hs-results">
    <p class="hs-eyebrow">${esc(t().challenge(challengeNumber(date)))} · ${prettyDate(date)}</p>
    <h1 tabindex="-1">${t().results}</h1>
    ${notices()}
    <p class="hs-total"><b data-count-from="0" data-count-to="${scoreOf(run)}">${num(scoreOf(run))}</b><span>${t().of} ${num(qids.length * TIERS.at(-1).points)} ${t().pointsWord}</span></p>
    ${best ? `<div class="hs-rarest hs-t${best.tier}">${gem(best.tier)}<div><p class="hs-eyebrow">${t().rarest}</p><p class="hs-name">${esc(answerName(bestAt, best))}</p>${badge(best.tier)}</div></div>` : `<p>${t().none}</p>`}
    ${button('share', t().share, 'hs-primary hs-big')}
    <p class="hs-msg" id="hs-shared" role="status"></p>
    <h2>${t().review}</h2>
    <ol class="hs-list">${run.answers.map((a, i) => {
      const found = a.outcome === 'correct' ? answerName(i, a) : '';
      return `<li><button type="button" data-hs="review" data-i="${i}"><span class="sr">${esc(t().reviewItem(i + 1))} </span>
        ${found ? badge(a.tier) : `<span class="hs-badge hs-tier-0">${gem(0)}<span>${outcomeName(a)}</span></span>`}
        <span class="hs-name">${esc(found)}<small>${esc(questions[i][lang()])}</small></span><b>${num(a.points)}</b></button></li>`;
    }).join('')}</ol>
    ${stats(data)}
    ${preview ? '' : `<p class="hs-next" id="hs-next"></p>`}
    <div class="hs-row">${button('collection', t().collection)}${button('how', t().how)}</div>
    ${languageSwitch()}
  </div>`;
}

/* ---------- Kho Tàng ---------- */
function treasury() {
  const data = state();
  const found = Object.entries(data.found).filter(([id]) => collection[id]);
  const types = [...new Set(Object.values(collection).map(e => e.type))];
  /* the best tier each was ever found at */
  const gems = {};
  for (const run of Object.values(data.runs)) for (const a of run.answers) if (a.id) gems[a.id] = Math.max(gems[a.id] || 0, a.tier);
  const total = type => Object.values(collection).filter(e => e.type === type).length;
  const mine = type => found.filter(([id]) => collection[id].type === type);
  const card = type => ([id, when]) => {
    const e = collection[id];
    return `<li class="hs-card hs-tier-${gems[id] || 1}">${emblem(type)}<div><h3>${esc(name(e))}</h3>${gems[id] ? badge(gems[id]) : ''}
      <p>${esc(lang() === 'en' ? e.den : e.dvi)}</p>
      <a href="${esc(e.url)}">${esc(refName(e))}</a><p class="hs-small">${esc(t().foundOn(prettyDate(when)))}</p></div></li>`;
  };
  const empty = types.filter(type => !mine(type).length);
  return `<div class="hs-screen hs-treasury">
    ${button('back', `‹ ${t().back}`)}
    <h1 tabindex="-1">${t().collection}</h1>
    <p>${esc(t().collected(num(found.length), num(Object.keys(collection).length)))}</p>
    ${found.length ? '' : `<p class="hs-note">${t().emptyCollection}</p>`}
    ${types.filter(type => mine(type).length).map(type => `<section><h2>${CATEGORY_NAMES[lang()][type]} <span>${mine(type).length} / ${total(type)}</span></h2>
      <progress max="${total(type)}" value="${mine(type).length}" aria-label="${CATEGORY_NAMES[lang()][type]}"></progress>
      <ul>${mine(type).map(card(type)).join('')}</ul></section>`).join('')}
    ${empty.length ? `<details class="hs-unopened"><summary>${t().unopened} (${empty.length})</summary>
      <ul>${empty.map(type => `<li>${CATEGORY_NAMES[lang()][type]} <span>0 / ${total(type)}</span></li>`).join('')}</ul></details>` : ''}
  </div>`;
}

/* ---------- drawing ---------- */
let ticker = null;
let shown = '';

/* Draws whatever the stored state says. Everything it needs must be loaded. */
let drawn = -1;                  // the question the answer box belongs to
function draw({ focus = false } = {}) {
  clearInterval(ticker);
  cached = null;
  const run = currentRun();
  const at = phase(run);
  const screen = view?.name === 'collection' ? 'treasury' : view?.name === 'review' ? 'review' : at;
  const html = {
    treasury: () => treasury(),
    review: () => discovery(run, view.i, true),
    ready: () => welcome(),
    asking: () => question(run),
    revealed: () => discovery(run, run.i, false),
    results: () => results(run),
  }[screen]();
  const signature = `${screen}:${run?.i}:${view?.i ?? ''}`;
  const changed = signature !== shown;
  shown = signature;

  root.lang = lang();
  root.innerHTML = html;
  root.dataset.screen = screen;
  document.body.classList.toggle('hs-playing', screen === 'asking' || screen === 'revealed');
  document.body.classList.toggle('hs-busy', screen !== 'ready' && screen !== 'results');
  if (screen !== 'asking') document.body.classList.remove('hs-kbd');
  if (screen === 'ready') {
    intro.label(t().replay);
    root.querySelector('.hs-welcome').prepend(intro.el);
    intro.play();
  } else intro.stop();

  if (screen === 'asking') {
    drawn = run.i;
    const input = root.querySelector('#hs-input');
    input.focus({ preventScroll: true });
    reveal(root.querySelector('.hs-bar'));
    tick();
    ticker = setInterval(tick, 200);
  } else {
    if (changed && focus) {
      root.querySelector('h1')?.focus({ preventScroll: true });
      reveal(root.querySelector('.hs-screen'));
    }
    countUp();
    if (screen === 'results') { countdown(); ticker = setInterval(countdown, 1000); }
  }
}

/* scroll only if the top of what matters is off screen */
function reveal(el) {
  if (!el) return;
  const top = el.getBoundingClientRect().top;
  const header = document.querySelector('.top')?.getBoundingClientRect().bottom || 0;
  if (top < header || top > header + 120) window.scrollTo({ top: window.scrollY + top - header - 8 });
}

/* the run, if the question on screen is still the one that is open */
function open() {
  cached = null;
  const run = currentRun();
  return phase(run) === 'asking' && run.i === drawn ? run : null;
}

function tick() {
  const run = open();
  if (!run) return show({ focus: true });
  const ms = remaining(run, Date.now());
  if (ms <= 0) return finish({ outcome: 'timeout', text: root.querySelector('#hs-input')?.value.trim() || '' });
  const timer = root.querySelector('.hs-timer');
  const left = Math.ceil(ms / 1000);
  const label = timer.querySelector('span');
  timer.querySelector('.hs-left').style.strokeDashoffset = (RING * (1 - ms / QUESTION_MS)).toFixed(1);
  if (label.textContent !== String(left) || !timer.dataset.ready) {
    timer.dataset.ready = '1';
    label.textContent = left;
    timer.setAttribute('aria-label', t().timeLeft(left));
    timer.classList.toggle('hs-urgent', left <= 5);
    if (left === 10 || left === 5) root.querySelector('#hs-announce').textContent = t().timeLeft(left);
  }
}

function countUp() {
  const el = root.querySelector('[data-count-from]:not([data-count-from=""])');
  if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const from = +el.dataset.countFrom, to = +el.dataset.countTo;
  const start = performance.now();
  const step = now => {
    const p = Math.min(1, (now - start) / 700);
    el.textContent = num(Math.round(from + (to - from) * (1 - (1 - p) ** 3)));
    if (p < 1 && el.isConnected) requestAnimationFrame(step);
  };
  el.textContent = num(from);
  requestAnimationFrame(step);
}

function countdown() {
  const el = root.querySelector('#hs-next');
  if (!el) return;
  if (utcDate() !== date) {
    el.innerHTML = `${t().newReady} <a class="hs-btn hs-primary" href="${location.pathname}">${t().play}</a>`;
    clearInterval(ticker);
    return;
  }
  const s = Math.floor(msToNext() / 1000);
  el.innerHTML = `${t().nextIn} <b>${[s / 3600, (s / 60) % 60, s % 60].map(x => String(Math.floor(x)).padStart(2, '0')).join(':')}</b>`;
}

/* ---------- moving on ---------- */
function failed(error) {
  console.error(error);
  clearInterval(ticker);
  document.body.classList.remove('hs-playing', 'hs-busy', 'hs-kbd');
  root.innerHTML = `<div class="hs-screen"><p class="hs-note" role="alert">${t().loadError}</p>${button('retry', t().retry, 'hs-primary hs-big')}</div>`;
  shown = '';
}

/* what the current screen will show or needs next */
async function prepare() {
  const run = currentRun();
  if (phase(run) === 'results') await Promise.all(qids.map((_, i) => loadQuestion(i)));
  else await loadQuestion(run?.i || 0);
  /* fetched ahead so that "next" opens at once */
  if (phase(run) === 'revealed') loadQuestion(run.i + 1).catch(() => {});
}

async function show(options) {
  try {
    await prepare();
    draw(options);
  } catch (e) { failed(e); }
}

/* Starts question `i`. When its data is already here this runs inside the tap,
   which is what lets phones open the keyboard. */
function begin() {
  /* a tab left open since another day starts over on today's challenge */
  cached = null;
  if (!preview && activeDate(state(), utcDate(), Date.now()) !== date) return location.reload();
  const go = () => {
    update(data => {
      data.runs[date] ||= newRun(date, qids, Date.now());
      startQuestion(data.runs[date], Date.now());
    });
    view = null;
    draw({ focus: true });
  };
  const i = currentRun()?.i || 0;
  if (questions[i]) go();
  else loadQuestion(i).then(go, failed);
}

function finish(result) {
  clearInterval(ticker);
  const now = Date.now();
  const i = currentRun().i;
  update(data => {
    const answer = record(data.runs[date], i, result, now);
    if (answer?.outcome === 'correct') discover(data, answer.id, preview || utcDate(now));
  });
  document.activeElement?.blur();
  draw({ focus: true });
  if (!isDone(currentRun())) loadQuestion(i + 1).catch(() => {});
}

function submit() {
  const input = root.querySelector('#hs-input');
  const run = open();
  if (!run) return show({ focus: true });
  const text = input.value.trim();
  const msg = root.querySelector('#hs-msg');
  if (expired(run, Date.now())) return finish({ outcome: 'timeout', text });
  const r = match(text, indexes[run.i], words);
  const tiers = tiersFor(run.i);
  /* two who share the name typed: count the more familiar one, and say so,
     rather than spend the clock asking */
  if (r.status === 'ambiguous' && r.namesakes) {
    const id = [...r.ids].sort((a, b) => tiers[a] - tiers[b])[0];
    return finish({ outcome: 'correct', id, tier: tiers[id], text, shared: true });
  }
  if (r.status === 'empty' || r.status === 'ambiguous') {
    /* neither uses up the one answer */
    msg.textContent = '';
    msg.textContent = r.status === 'empty' ? t().empty : t().ambiguous;
    input.focus();
    return;
  }
  finish(r.status === 'match' ? { outcome: 'correct', id: r.id, tier: tiers[r.id], text } : { outcome: 'wrong', text });
}

async function share() {
  const data = state();
  const result = shareText({ run: data.runs[date], number: challengeNumber(date), streak: preview ? 0 : streak(data, utcDate()), lang: lang() });
  const text = preview ? `${t().previewMark}\n${result}` : result;
  const out = root.querySelector('#hs-shared');
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  try {
    await navigator.clipboard.writeText(text);
    out.textContent = t().copied;
  } catch {
    out.innerHTML = `${t().copyManual}<textarea readonly rows="6">${esc(text)}</textarea>`;
    out.querySelector('textarea').select();
  }
}

function appeal(i) {
  const a = currentRun().answers[i];
  const report = { date, question: a.q, text: a.text };
  update(data => addReport(data, report));
  const subject = `[Hidden Scrolls] ${t().appeal} #${challengeNumber(date)}`;
  const body = `${questions[i][lang()]}\n\n${t().yourAnswer}: ${a.text}\n\n(${a.q}, ${date})`;
  root.querySelector('#hs-appeal').innerHTML = `<p role="status">${t().appealThanks}</p>
    <a class="hs-btn" href="mailto:${CONTACT}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}">${t().appealSend}</a>
    <p class="hs-small">${t().contact} <span class="hs-address">${CONTACT}</span></p>`;
}

function howToPlay() {
  const d = document.createElement('dialog');
  d.className = 'hs hs-dialog';
  d.lang = lang();
  d.setAttribute('aria-labelledby', 'hs-how');
  d.innerHTML = `<h2 id="hs-how" tabindex="-1" autofocus>${t().how}</h2><ul>${t().howList.map(x => `<li>${x}</li>`).join('')}</ul>
    <ul class="hs-tiers">${TIERS.map(x => `<li>${badge(x.tier)}<b>${x.points}</b></li>`).join('')}</ul>
    <p class="hs-small">${t().ranking}</p>
    <form method="dialog"><button class="hs-btn hs-primary hs-big">${t().close}</button></form>`;
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
}

/* Back on the phone closes the Treasury or a review instead of leaving */
function openView(next) {
  history.pushState({ hs: true }, '');
  view = next;
  draw({ focus: true });
}
addEventListener('popstate', () => { if (view) { view = null; show({ focus: true }); } });

const actions = {
  start: begin,
  replay: () => intro.play(true),
  retry: () => boot(),
  how: howToPlay,
  lang: el => { update(d => { d.lang = el.dataset.val; }); draw(); root.querySelector(`[data-hs="lang"][data-val="${el.dataset.val}"]`)?.focus(); },
  skip: () => open() ? finish({ outcome: 'skip', text: '' }) : show({ focus: true }),
  appeal: el => appeal(+el.dataset.i),
  next: () => {
    update(data => { advance(data.runs[date], Date.now()); });
    if (phase(currentRun()) === 'results') show({ focus: true });
    else begin();
  },
  share,
  review: el => openView({ name: 'review', i: +el.dataset.i }),
  back: () => history.back(),
  collection: async () => {
    try {
      collection = await getJSON('entities.json');
      openView({ name: 'collection' });
    } catch (e) { failed(e); }
  },
};

root.addEventListener('click', e => {
  const el = e.target.closest('[data-hs]');
  if (el) actions[el.dataset.hs](el);
});
root.addEventListener('submit', e => {
  e.preventDefault();
  submit();
});

/* another tab answered or moved on */
addEventListener('storage', e => {
  if (e.key !== KEY || !day) return;
  cached = null;
  const run = currentRun();
  if (view || `${phase(run)}:${run?.i}:` !== shown) show();
});
/* timers sleep in the background */
function wake() {
  if (document.hidden || !day) return;
  cached = null;
  if (root.dataset.screen === 'asking') return tick();
  /* a new day began while the tab was away */
  if (!preview && root.dataset.screen === 'ready' && activeDate(state(), utcDate(), Date.now()) !== date) location.reload();
}
document.addEventListener('visibilitychange', wake);
/* a page brought back by the back button */
addEventListener('pageshow', e => { if (e.persisted && day) { cached = null; show(); } });

/* keep the answer box above the phone keyboard */
window.visualViewport?.addEventListener('resize', () => {
  if (root.dataset.screen !== 'asking') return;
  const open = window.visualViewport.height < window.innerHeight * 0.75;
  document.body.classList.toggle('hs-kbd', open);
  if (open) requestAnimationFrame(() => reveal(root.querySelector('.hs-bar')));
});

async function boot() {
  try {
    await loadDay();
    await show();
  } catch (e) { failed(e); }
}

boot();
