/* A countdown on real time that can be stopped. DOM-free; times in milliseconds.
   It runs from the moment it is made. */
export function createCountdown(ms, now = Date.now) {
  let stored = ms;
  let since = now(); // null while stopped
  const left = () => Math.max(0, since === null ? stored : stored - (now() - since));
  return {
    left,
    pause() {
      stored = left();
      since = null;
    },
    resume() {
      since ??= now();
    },
  };
}
