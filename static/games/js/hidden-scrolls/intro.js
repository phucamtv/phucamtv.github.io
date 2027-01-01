/*
 * The welcome picture: a short silent film (scripts/hidden-scrolls/intro/) that
 * plays once a day and rests on its last frame, which is also the still picture.
 * One element, made from the server's markup; app.js moves it into each welcome
 * screen, so a redraw does not start it again.
 */
import { utcDate } from './challenge.js';

const SEEN = 'hs-intro';         // the day it last played

export function createIntro(el, storage) {
  const button = el.querySelector('button');
  let video = null;
  let late = 0;
  const seen = () => { try { return storage.getItem(SEEN) === utcDate(); } catch { return false; } };
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  function rest() {
    clearTimeout(late);
    video?.remove();
    video = null;
    el.dataset.state = 'still';
  }

  function play(asked = false) {
    if (video) {
      if (asked) video.currentTime = 0;
      return;
    }
    /* it starts by itself once for a page: a redraw leaves the still alone */
    if (!asked && el.dataset.state) return;
    button.hidden = calm();
    if (calm() || (!asked && (seen() || navigator.connection?.saveData))) return rest();
    const v = video = document.createElement('video');
    v.muted = v.playsInline = v.disableRemotePlayback = v.disablePictureInPicture = true;
    v.tabIndex = -1;
    v.setAttribute('aria-hidden', 'true');
    v.addEventListener('playing', () => {
      clearTimeout(late);
      try { storage.setItem(SEEN, utcDate()); } catch { /* plays again next time */ }
    });
    v.addEventListener('ended', rest);
    v.addEventListener('error', rest);
    v.src = el.dataset.film;
    /* asked for by a tap, the button stays: hiding it would drop the focus */
    el.dataset.state = asked ? 'replaying' : 'playing';
    button.before(v);            /* over the still, under the button */
    /* a slow connection or a blocked autoplay gets the still */
    late = setTimeout(rest, 3000);
    v.play().catch(() => { if (v === video) rest(); });
  }

  return {
    el,
    play,
    stop: () => { if (video) rest(); },
    label: text => button.setAttribute('aria-label', text),
  };
}
