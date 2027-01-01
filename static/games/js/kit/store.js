/* What a game keeps on the device. Keys are the site's: bq:<game>:<name>. */

/* JSON in storage that never throws. What cannot be written stays in memory, so
   a page without storage still behaves until it is closed. */
export function json(storage) {
  const memory = new Map();
  return {
    get(key, fallback = null) {
      if (memory.has(key)) return memory.get(key);
      try {
        const raw = storage.getItem(key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch {
        return fallback;
      }
    },
    set(key, value) {
      try {
        storage.setItem(key, JSON.stringify(value));
        memory.delete(key);
      } catch {
        memory.set(key, value);
      }
    },
  };
}

export function createStore(game, storage) {
  const raw = json(storage);
  return {
    get: (name, fallback) => raw.get(`bq:${game}:${name}`, fallback),
    set: (name, value) => raw.set(`bq:${game}:${name}`, value),
  };
}

/* The reader's choices, shared by every game. The language of the interface and
   the language of the Bible text are two settings. `sound` is { isMuted, setMuted }
   (shared/sound.js, which owns bq:muted). */
export function createPrefs(storage, sound) {
  const raw = json(storage);
  const pick = (key, allowed) => {
    const value = raw.get(key);
    return allowed.includes(value) ? value : allowed[0];
  };
  return {
    get uiLang() { return pick('bq:lang', ['vi', 'en']); },
    set uiLang(v) { raw.set('bq:lang', v); },
    get bibleLang() { return pick('bq:bible-lang', ['vi', 'en']); },
    set bibleLang(v) { raw.set('bq:bible-lang', v); },
    get sound() { return !sound.isMuted(); },
    set sound(on) { sound.setMuted(!on); },
    get music() { return pick('bq:music', [false, true]); },
    set music(on) { raw.set('bq:music', !!on); },
  };
}
