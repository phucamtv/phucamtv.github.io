// The page around a game (layouts/games/single.html): difficulty, restart,
// sound and the leave-confirmation. boot(init) is called by each game's entry.
import { createDifficultySelector } from './difficulty.js';
import { isMuted, setMuted } from './sound.js';

export function boot(init) {
  const mount = document.getElementById('game');
  let cleanup = null;
  let currentLevel = 'normal';
  let started = false;

  function warnOnExit(e) {
    e.preventDefault();
    e.returnValue = '';
  }

  // Arm the leave-confirmation on the first real interaction with the game.
  function markStarted() {
    if (started) return;
    started = true;
    window.addEventListener('beforeunload', warnOnExit);
  }
  mount.addEventListener('pointerdown', markStarted);
  mount.addEventListener('keydown', markStarted);

  // Games emit this when the round ends; nothing to lose, so drop the guard.
  function disarm() {
    started = false;
    window.removeEventListener('beforeunload', warnOnExit);
  }
  mount.addEventListener('game:finished', disarm);

  function run(level) {
    currentLevel = level;
    if (cleanup) cleanup();
    // A new round reboots the game, so reset the unsaved-progress guard.
    disarm();
    try {
      cleanup = init(mount, level);
    } catch (e) {
      cleanup = null;
      mount.textContent = 'Không tải được trò chơi.';
      console.error(e);
    }
  }

  // "Play again" inside a game comes back here, so the old round is cleaned up.
  mount.addEventListener('game:replay', () => run(currentLevel));

  // createDifficultySelector calls onChange('normal') immediately,
  // so the game boots at Normal on load.
  createDifficultySelector(document.getElementById('level'), run);

  document.getElementById('gh-restart').addEventListener('click', () => run(currentLevel));

  const soundBtn = document.getElementById('gh-sound');
  function renderSound() {
    const muted = isMuted();
    soundBtn.textContent = muted ? 'Âm thanh: tắt' : 'Âm thanh: bật';
    soundBtn.setAttribute('aria-pressed', String(!muted));
  }
  soundBtn.addEventListener('click', () => { setMuted(!isMuted()); renderSound(); });
  renderSound();
}
