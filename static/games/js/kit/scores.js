/* Personal records, on the device only.
   A record is { mode, level, lang, value, unit, better: 'high' | 'low', rules }.
   `rules` is a version number: results under different rules are never compared. */

/* These games used to save 1 for "has solved a verse": not a record. */
const MEANINGLESS = { 'type-the-verse': 1, 'scripture-scramble': 1 };

const slot = r => [r.mode, r.level, r.lang, r.rules].join('|');
const valid = r => Number.isFinite(r?.value);

export function createScores(game, store) {
  const all = () => {
    const saved = store.get('records', {});
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  };
  return {
    best(query) {
      const record = all()[slot(query)];
      return valid(record) ? record : null;
    },
    submit(record) {
      const records = all();
      const old = records[slot(record)];
      const isNew = !valid(old) || (record.better === 'low' ? record.value < old.value : record.value > old.value);
      if (isNew) {
        records[slot(record)] = record;
        store.set('records', records);
      }
      return { best: isNew ? record : old, isNew };
    },
    /* the record from before records had a level ("kỷ lục cũ"); read only */
    legacy() {
      const value = store.get('highscore');
      return Number.isFinite(value) && value > 0 && value !== MEANINGLESS[game] ? value : null;
    },
  };
}

/* Rounds in a row solved cleanly, per level and language. Make one per round:
   miss() on a wrong answer or a reveal, solve() when the round is won. */
export function createStreak({ store, scores }, { level, lang, unit }) {
  const name = `streak:${level}:${lang}`;
  const record = value => ({ mode: 'streak', level, lang, value, unit, better: 'high', rules: 1 });
  const current = () => {
    const n = store.get(name, 0);
    return Number.isInteger(n) && n > 0 ? n : 0;
  };
  let clean = true;
  return {
    current,
    best: () => scores.best(record(0))?.value ?? 0,
    miss() {
      clean = false;
      store.set(name, 0);
    },
    solve() {
      if (!clean) return;
      clean = false; // one round counts once
      const value = current() + 1;
      store.set(name, value);
      scores.submit(record(value));
    },
  };
}
