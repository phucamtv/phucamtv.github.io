# Trò Chơi — `content/games/`

The small games under `/games/`, and how to add one on the shared kit
(`static/games/js/kit/`). The kit is bundled into each game at build time; there
is no shared script loaded at run time. Kho Báu Kinh Thánh, the section page
itself, has its [own docs](../hidden-scrolls/architecture.md).

## When not to use the kit

The kit's page always offers Dễ/Vừa/Khó, starts a round at Vừa, and restarts by
destroying the game and mounting it again. A game with its own page design,
screens, levels or saved progress (Kho Báu, Xếp Sách, Tạo Thế 2048) has its own
layout and does not use it.

## Files of a game

| Path | What |
| --- | --- |
| `content/games/<name>.md` | the page: front matter only |
| `static/games/js/games/<game>.js` | the game module |
| `layouts/partials/games/<data>.html` | builds the game's data |
| `data/games/` | the source lists |
| `assets/css/games.css` | styles of all these games |
| `tests/games/` | unit tests and `smoke.mjs` |

`layouts/games/single.html` is the page frame; a new game needs no layout.

## Front matter

```yaml
title: "Gõ Lại Câu Gốc"
game: "type-the-verse"   # module name, also the storage prefix: never rename it
data: "verse-list"       # partial layouts/partials/games/verse-list.html
summary: "Gõ một câu Kinh Thánh theo gợi ý hoặc theo trí nhớ."
description: "Gõ một câu Kinh Thánh theo gợi ý hoặc theo trí nhớ."
```

`weight` (optional) orders the list on `/games/`. The footer counts the entries
of the data (with `ranges`, the ones the game can ask) and calls them “mục”; add the `data` name to `$unit` in
`single.html` for another word.

## Data and build-time checks

The `data` partial returns the value the game gets as `pa.data`, usually a list.
It is written into the page as JSON, so return only what the game uses. Check
every entry in the partial and call `errorf` on a bad one (missing, empty, listed
twice, unknown reference): a broken list must fail the build, not a round.

Take Bible text from `data/bible/vi1934.json` by reference, never retype or
translate it. The two languages number some verses differently, so give both
references where they differ (see `data/games/verse-list.yaml`). All interface
text and content is Vietnamese; follow the Content Guidelines in `CLAUDE.md`.

## The module

```js
export const bibleLangs = ['vi', 'en'];          // optional: shows the language switch
export const ranges = { easy: [1, 13], /* … */ }; // optional: verse length per level
export const oldRecord = value => `${value} …`;   // optional: words the “Kỷ lục cũ” line

export async function mount(el, pa) {
  // build the round inside el
  return { pause() {}, destroy() {} };
}
```

- `mount` may throw; the page then shows an error message.
- A new level, Bible language, restart or “play again” is `destroy()`, then
  `mount` into a new element. `destroy` must clear timers and any listener on
  `window` or `document`.
- `pause()` is called when the page is hidden. There is no `resume()`: a game
  with a clock stops it, covers what is being solved and offers its own button.
- Nothing at the top level of the module may touch the DOM, so that tests can
  import it.

## What `pa` offers

| | |
| --- | --- |
| `level` | `'easy'`, `'normal'` or `'hard'` |
| `data` | what the data partial returned |
| `prefs` | `bibleLang` (`'vi'` or `'en'`, language of the Bible text only) and `sound` |
| `store` | `get(name, fallback)`, `set(name, value)`: JSON at `bq:<game>:<name>`, never throws |
| `scores` | `best(query)`, `submit(record)`, `legacy()` |
| `sound` | `play('correct')`, `play('wrong')` |
| `ui` | `end(el, { again })` locks the controls in `el`, adds the “play again” button and returns it |

Also in the kit: `h` and `onEnter` (`dom.js`), `compare`, `sameWord`,
`splitWord`, `pickBlanks` (`grade.js`), `pickVerse`, `inLanguage` (`verses.js`),
`createCountdown` (`clock.js`), `shuffle` (`random.js`), and two ways to keep a
best result: `streakPanel` (`streak.js`) and `recordLine` (`record.js`). Mark with
`data-autofocus` where the focus belongs after “play again”. Put text in the page
as text, never as HTML.

## Records and storage keys

A record is `{ mode, level, lang, value, unit, better: 'high' | 'low', rules }`,
kept in `bq:<game>:records` with one best per `mode`, `level`, `lang` and
`rules`. Raise `rules` when the way a result is counted changes, so old and new
are never compared.

Readers' records live only on their devices. Never rename a key or change the
shape of its value without reading the old one. `bq:<game>:highscore` is the
record from before levels: only read it (`legacy()`, shown as “Kỷ lục cũ”).

## Typing Vietnamese

Telex and VNI change a word while it is typed, phone keyboards send no useful
`keydown`, and desktop tools such as UniKey replace letters with Backspace.

- Read the input's value on `input` and `compositionend`, not key presses.
- Never `preventDefault` a printable key, and never rewrite the value while
  composing (`isComposing`).
- Enter must not submit while composing: use `onEnter`.
- Do not judge a word letter by letter; judge it when it is finished.
- Compare with `kit/grade.js`: case, punctuation, NFC/NFD and old or new tone
  placement (“hoà”, “hòa”) do not count; diacritics do.
- Set `autocomplete`, `autocorrect`, `autocapitalize` and `spellcheck` off, and
  keep the input's font at least 16px.

`games/speed-typer.js` is the example for typing against a clock.

## Page rules

Follow [Design Principles](../../CLAUDE.DESIGN-PRINCIPLES.md): tap and keyboard
both work, controls at least `--hit`, right and wrong shown by more than colour,
no sideways scrolling at 320px with the largest text, `lang="en"` on English.
In `games.css`, `.game button`, `.game .correct` and `.game .wrong` already style
borders.

## Tests

Both are required.

- `tests/games/<game>.test.mjs`: the logic without a DOM (choosing, grading,
  scoring, records).
- An entry in `CHECKS` of `tests/games/smoke.mjs`: a real move that must change
  something. The run fails for a game in `content/games/` without one. A game
  with `draft: true` is not tested, so a broken one can be taken down that way.

Both run before every deploy, so a mistake in `data/games/` stops it too. In Xáo
Trộn Câu Gốc a name with no hyphen ("Giăng") reads in lower case on its chip: look
at a new verse there, and if it has one add the name to `DIVINE` in
`scripture-scramble.js`.

```sh
node --test tests/hidden-scrolls/*.test.mjs tests/games/*.test.mjs
node tests/games/smoke.mjs      # needs Playwright; SITE=public reuses a build
```

## Rules in WebAssembly

Ghép Ý Nghĩa keeps its rules in [Blood](https://github.com/anomalyco/blood), compiled to
WebAssembly, and Tạo Thế 2048 the search behind its Gợi ý button. JavaScript is enough for
a word game; this is the pattern for a game that needs more (physics, a search, a chess
player), or that already exists in such a language.

- `tools/blood/<game>/`: the rules and their tests (`*_tests.blood`). Numbers only:
  words, the screen, sounds and records stay in `games/<game>.js`.
- `node tools/blood/build.mjs <game>` tests and compiles them into
  `static/games/js/wasm/<game>.js`. Commit that file too: the site builds without
  Blood. A unit test fails if it is older than its source.
- `loadWasm` (`kit/wasm.js`) starts a new instance. Make one per round: its memory
  goes with the round, and an instance that has trapped must not be used again.

Blood is pre-alpha and changes without notice: this was made with 0.0.30
(`install.sh --version 0.0.30`). The bytes sit inside the game's bundle as text,
which suits a few dozen KB. A module of several MB, such as a Godot or Unity game,
wants its own file, its own page and a button that starts the download. Threads
need COOP/COEP headers, which the site does not send.

### A part fetched only when asked for

Gợi ý adds nothing to the download of Tạo Thế 2048 but its button. The layout asks
`ui/game-js.html` for a second bundle (`"name" "tao-the-hint" "src" "tao-the/hint.js"`) and
puts its URL on the button; `main.js` calls `import()` on that attribute. Copy it for
anything large that many readers never use.

- The URL must reach `import()` as a value. esbuild copies an `import('./x.js')` written out
  in full into the one bundle.
- The build puts the content's hash in the URL, and the bytes of the WebAssembly are inside
  that file, so neither can be of another version than the page. Under `hugo server` the URL
  is the source file.
- A browser remembers a failed `import()`: a retry adds `?again=1`.
- Show the button only where `new WebAssembly.Module` works, and let the game play on
  elsewhere.
- The search runs on the page's own thread, so it must stay short: see the limits in
  `hint.js`.
- Before choosing WebAssembly, write the same algorithm in JavaScript and time both on the
  same inputs, the first call as well as later ones. For Gợi ý the first tap on a processor
  slowed six times took, at the 95th percentile, 98 ms in JavaScript and 43 ms in
  WebAssembly looking four moves ahead, 305 ms and 120 ms looking five ahead.

`tools/blood/tao-the/` must follow the rules of `static/games/js/tao-the/logic.js` (the
resting seventh move, the odds of a 4, one merge a tile). `tests/games/tao-the.test.mjs`
fails when the two differ: change both, then run `node tools/blood/build.mjs tao-the`.

## `hugo server` and builds

A build bundles the module and the kit into `/games/build/<game>.<hash>.js`, so a
new page never runs an old cached script. `hugo server` loads the source files
from `/games/js/` instead: use relative imports with the `.js` extension, and
reload by hand after editing them. Test the built site before pushing.
