import { getItem, setItem } from './storage.js';

function key(gameId) {
  return `bq:${gameId}:highscore`;
}

export function getHighScore(gameId) {
  return getItem(key(gameId), 0);
}

export function saveScore(gameId, score) {
  const current = getHighScore(gameId);
  if (score > current) {
    setItem(key(gameId), score);
  }
}

// Ask the page shell for a fresh round at the same level.
export function askReplay(container) {
  container.dispatchEvent(new CustomEvent('game:replay', { bubbles: true }));
}

// A "play another round" button for the end of a game.
export function replayButton(container, label) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn fill replay';
  btn.textContent = label;
  btn.addEventListener('click', () => askReplay(container));
  container.appendChild(btn);
  return btn;
}

// Signal the page shell that the round is over (used to drop the leave-confirm).
export function signalFinished(container) {
  container.dispatchEvent(new CustomEvent('game:finished', { bubbles: true }));
}
