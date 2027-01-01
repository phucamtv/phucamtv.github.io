/* The page around a kit game (layouts/games/single.html): difficulty, Bible
   language, restart, sound and the leave-confirmation.

   A game module exports `async mount(el, pa)` → { pause(), destroy() },
   `bibleLangs` if its text comes in more than one language, and `ranges` if it
   picks verses by length (verses.js). `oldRecord(value)` may word the "kỷ lục
   cũ" in the footer. A new level, language or round is destroy,
   then mount into a fresh element.

   pause() is called when the page is hidden. There is no resume(): a game with a
   clock stays paused until the player acts. */
import { createDifficultySelector } from '../shared/difficulty.js';
import { isMuted, setMuted, playSound } from '../shared/sound.js';
import { createStore, createPrefs } from './store.js';
import { createScores } from './scores.js';
import { createRunner } from './runner.js';
import { playable } from './verses.js';
import { h } from './dom.js';

const LANGS = { vi: ['Tiếng Việt'], en: ['English', 'en'] };

export function start(game, name) {
  const root = document.getElementById('game');
  /* looked up on each call: merely reading localStorage can throw */
  const storage = {
    getItem: key => localStorage.getItem(key),
    setItem: (key, value) => localStorage.setItem(key, value),
  };
  const store = createStore(name, storage);
  const prefs = createPrefs(storage, { isMuted, setMuted });
  const scores = createScores(name, store);
  let level = 'normal';
  let started = false;
  let over = false; // the round has ended: nothing left to lose
  let data = null;

  const warnOnExit = e => {
    e.preventDefault();
    e.returnValue = '';
  };
  const markStarted = () => {
    if (started || over) return;
    started = true;
    window.addEventListener('beforeunload', warnOnExit);
  };
  const disarm = () => {
    started = false;
    window.removeEventListener('beforeunload', warnOnExit);
  };
  root.addEventListener('pointerdown', markStarted);
  root.addEventListener('keydown', e => {
    if (!['Tab', 'Shift', 'Control', 'Alt', 'Meta', 'Escape'].includes(e.key)) markStarted();
  });

  const runner = createRunner({
    isHidden: () => document.hidden,
    onError: () => {
      disarm();
      root.replaceChildren(h('p', { class: 'panel', role: 'alert' }, 'Không tải được trò chơi. Bạn hãy tải lại trang để thử lại.'));
    },
  });

  function ui(isCurrent) {
    return {
      /* The round is over: lock it and offer another. Returns that button. */
      end(el, { again } = {}) {
        if (!isCurrent()) return null;
        el.querySelectorAll('button, input, textarea').forEach(c => { c.disabled = true; });
        const button = again ? h('button', { type: 'button', class: 'btn fill replay', onclick: replay }, again) : null;
        if (button) el.append(button);
        over = true;
        disarm();
        return button;
      },
    };
  }

  const langButtons = [];

  function run() {
    /* the setting may have been changed in another tab */
    langButtons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === prefs.bibleLang)));
    over = false;
    disarm();
    return runner.run(isCurrent => {
      if (!data) {
        data = JSON.parse(document.getElementById('game-data').textContent);
        /* the footer counts only the verses this game can ask */
        const bank = document.querySelector('[data-gb-bank]');
        if (bank && game.ranges) bank.textContent = playable(data, game.ranges).length;
      }
      const el = h('div', { class: 'game-round' });
      root.replaceChildren(el);
      return game.mount(el, { level, data, prefs, store, scores, sound: { play: playSound }, ui: ui(isCurrent) });
    });
  }

  /* The button pressed goes away with the round: a game can mark where the
     focus belongs in the next one with data-autofocus. */
  function replay() {
    run().then(() => root.querySelector('[data-autofocus]')?.focus());
  }

  function languageSelector(langs) {
    langButtons.push(...langs.map(id => h('button', {
      type: 'button',
      lang: LANGS[id][1],
      'data-lang': id,
      onclick: () => {
        if (id === prefs.bibleLang) return;
        prefs.bibleLang = id;
        run();
      },
    }, LANGS[id][0])));
    document.getElementById('bible-lang').append(h('div', { class: 'seg lang', role: 'group', 'aria-label': 'Ngôn ngữ Kinh Thánh' }, ...langButtons));
  }
  if (game.bibleLangs?.length > 1) languageSelector(game.bibleLangs);

  const old = scores.legacy();
  const oldLine = document.querySelector('[data-gb-old]');
  if (old !== null && oldLine) {
    oldLine.querySelector('b').textContent = game.oldRecord ? game.oldRecord(old) : old;
    oldLine.hidden = false;
  }

  document.getElementById('gh-restart').addEventListener('click', run);

  const soundBtn = document.getElementById('gh-sound');
  const renderSound = () => {
    soundBtn.textContent = prefs.sound ? 'Âm thanh: bật' : 'Âm thanh: tắt';
    soundBtn.setAttribute('aria-pressed', String(prefs.sound));
  };
  soundBtn.addEventListener('click', () => { prefs.sound = !prefs.sound; renderSound(); });
  renderSound();

  document.addEventListener('visibilitychange', () => { if (document.hidden) runner.pause(); });

  /* calls back at once with "normal", which starts the first round */
  createDifficultySelector(document.getElementById('level'), id => { level = id; run(); });
}
