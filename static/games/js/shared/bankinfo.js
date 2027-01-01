// How many items this round drew, in the footer of layouts/games/single.html.
export function setDrawn(n) {
  const el = document.querySelector('[data-gb-drawn]');
  if (!el) return;
  el.querySelector('[data-gb-drawn-n]').textContent = n;
  el.hidden = false;
}
