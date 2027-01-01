/* Gõ Lại Câu Gốc. Easy: word by word. Normal: fill the blanks. Hard: the whole
   verse from memory. pa.data is built by layouts/partials/games/verse-list.html. */
import { compare, sameWord, splitWord, pickBlanks } from '../kit/grade.js';
import { createStreak } from '../kit/scores.js';
import { h, onEnter } from '../kit/dom.js';

export const bibleLangs = ['vi', 'en'];

export function pickVerse(verses, level, random = Math.random) {
  const pool = verses.filter(v => v.level === level);
  if (!pool.length) throw new Error(`No verse for difficulty: ${level}`);
  return pool[Math.floor(random() * pool.length)];
}

export const inLanguage = (verse, lang) => (lang === 'en'
  ? { reference: verse.enRef, text: verse.en }
  : { reference: verse.ref, text: verse.text });

export async function mount(el, pa) {
  const lang = pa.prefs.bibleLang;
  const verse = inLanguage(pickVerse(pa.data, pa.level), lang);
  const en = lang === 'en' ? 'en' : undefined;
  const streak = createStreak(pa, { level: pa.level, lang, unit: 'câu' });

  const body = h('div', { class: 'game-round' });
  const tally = h('p', { class: 'ttv-streak' });
  const renderTally = () => { tally.textContent = `Chuỗi đang có: ${streak.current()} câu · Dài nhất: ${streak.best()} câu`; };
  renderTally();
  el.append(body, tally, h('p', { class: 'note' },
    'Chuỗi tăng khi bạn giải một câu mà không sai lần nào và không xem đáp án. Tính riêng cho mỗi độ khó và ngôn ngữ.'));

  const status = h('p', { class: 'ttv-status', role: 'status' });

  const miss = () => {
    streak.miss();
    renderTally();
    pa.sound.play('wrong');
  };
  const win = message => {
    streak.solve();
    renderTally();
    pa.sound.play('correct');
    status.textContent = message;
    pa.ui.end(body, { again: 'Câu khác' });
  };

  const field = (tag, props) => h(tag, {
    lang: en, autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false', ...props,
  });

  /* A tap on a button may leave the input method mid-word: end it before reading. */
  let composing = null;
  body.addEventListener('compositionstart', e => { composing = e.target; });
  body.addEventListener('compositionend', () => { composing = null; });
  const commit = () => composing?.blur();

  const reference = h('p', { class: 'ttv-reference', lang: en }, verse.reference);
  const verseText = () => h('p', { class: 'ttv-verse', lang: en }, verse.text);
  const tokens = verse.text.split(' ');

  function wordByWord() {
    const wanted = tokens.map((t, i) => ({ word: splitWord(t)[1], upTo: i + 1 })).filter(t => t.word);
    let index = 0;
    const word = h('strong', { lang: en });
    const soFar = h('p', { class: 'ttv-so-far', lang: en });
    const input = field('input', { type: 'text', class: 'ttv-input', 'aria-label': 'Gõ từ', enterkeyhint: 'next' });

    const show = () => {
      word.textContent = wanted[index].word;
      status.textContent = `Từ ${index + 1} / ${wanted.length}`;
    };
    const submit = () => {
      commit();
      if (!input.value.trim()) return input.focus();
      const target = wanted[index];
      const ok = sameWord(input.value, target.word);
      input.value = '';
      input.focus();
      if (!ok) {
        miss();
        status.textContent = `Chưa đúng, từ cần gõ là “${target.word}”. Thử lại.`;
        return;
      }
      index++;
      if (index === wanted.length) {
        body.replaceChildren(reference, verseText(), status);
        return win('Bạn đã gõ trọn câu!');
      }
      pa.sound.play('correct');
      soFar.textContent = tokens.slice(0, target.upTo).join(' ');
      show();
    };

    onEnter(input, submit);
    body.append(reference, h('p', { class: 'ttv-prompt' }, 'Gõ từ này: ', word), soFar,
      h('div', { class: 'ttv-line' }, input, h('button', { type: 'button', class: 'btn fill ttv-next', onclick: submit }, 'Tiếp')),
      status);
    show();
    input.focus();
  }

  function fillBlanks() {
    const blanks = pickBlanks(tokens);
    const answers = blanks.map(i => splitWord(tokens[i])[1]);
    const line = h('p', { class: 'ttv-verse', lang: en });
    tokens.forEach((token, i) => {
      const n = blanks.indexOf(i);
      if (i) line.append(' ');
      if (n < 0) return line.append(token);
      const [lead, , trail] = splitWord(token);
      line.append(lead, h('span', { class: 'ttv-gap' }, `(${n + 1}) ____`), trail);
    });

    const inputs = blanks.map(() => field('input', { type: 'text', class: 'ttv-blank-input', enterkeyhint: 'next' }));
    const hints = blanks.map(() => h('span', { class: 'ttv-hint', lang: en }));

    const check = () => {
      commit();
      if (inputs.every(i => !i.value.trim())) {
        status.textContent = 'Bạn hãy điền vào chỗ trống trước.';
        return;
      }
      let right = 0;
      inputs.forEach((input, n) => {
        const ok = sameWord(input.value, answers[n]);
        if (ok) right++;
        input.classList.toggle('correct', ok);
        input.classList.toggle('wrong', !ok);
        hints[n].textContent = ok ? '' : `→ ${answers[n]}`;
      });
      if (right === inputs.length) return win(`Đúng cả ${right} chỗ trống!`);
      miss();
      status.textContent = `Đúng ${right} / ${inputs.length} chỗ. Xem gợi ý dưới mỗi ô, sửa rồi bấm Kiểm tra.`;
    };

    inputs.forEach((input, n) => onEnter(input, () => (inputs[n + 1] ? inputs[n + 1].focus() : check())));
    body.append(reference, line,
      h('div', { class: 'ttv-blanks' }, ...inputs.map((input, n) =>
        h('label', { class: 'ttv-blank' }, `Chỗ trống ${n + 1}`, input, hints[n]))),
      h('button', { type: 'button', class: 'btn fill ttv-check', onclick: check }, 'Kiểm tra'),
      status);
  }

  function fromMemory() {
    const area = field('textarea', { class: 'ttv-memory', rows: '5', 'aria-label': 'Gõ cả câu', enterkeyhint: 'done' });
    const check = () => {
      commit();
      if (!area.value.trim()) {
        status.textContent = 'Bạn hãy gõ câu Kinh Thánh trước.';
        return;
      }
      const result = compare(area.value, verse.text);
      if (result.correct) return win('Đúng từng chữ!');
      miss();
      status.textContent = `Chưa khớp: đúng ${result.matched} / ${result.total} từ tính từ đầu câu. Sửa rồi bấm Kiểm tra, hoặc xem đáp án.`;
    };
    const reveal = () => {
      commit();
      miss();
      status.textContent = 'Đã hiện đáp án, lần này không tính điểm.';
      status.before(verseText());
      pa.ui.end(body, { again: 'Câu khác' });
    };
    onEnter(area, check);
    body.append(h('p', { class: 'ttv-reference' }, 'Gõ theo trí nhớ: ', h('span', { lang: en }, verse.reference)), area,
      h('div', { class: 'btns' },
        h('button', { type: 'button', class: 'btn fill ttv-check', onclick: check }, 'Kiểm tra'),
        h('button', { type: 'button', class: 'btn quiet ttv-reveal', onclick: reveal }, 'Hiện đáp án')),
      status);
  }

  ({ easy: wordByWord, normal: fillBlanks, hard: fromMemory })[pa.level]();

  return {
    pause() {}, // no clock to stop
    destroy() { el.replaceChildren(); },
  };
}
