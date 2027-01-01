/* Which round is on screen. DOM-free.
   `mount(isCurrent)` returns, or resolves to, { pause(), destroy() }. A mount
   that finishes after a newer one was asked for is destroyed and never shown. */
export function createRunner({ onError, isHidden = () => false }) {
  let round = 0;
  let current = null;

  const safely = fn => {
    try { fn(); } catch (e) { console.error(e); }
  };

  return {
    async run(mount) {
      const id = ++round;
      const isCurrent = () => id === round;
      const old = current;
      current = null;
      if (old) safely(() => old.destroy());
      try {
        const game = await mount(isCurrent);
        if (!isCurrent()) return safely(() => game.destroy());
        current = game;
        if (isHidden()) safely(() => game.pause());
      } catch (e) {
        console.error(e);
        if (isCurrent()) onError(e);
      }
    },
    pause() {
      if (current) safely(() => current.pause());
    },
  };
}
